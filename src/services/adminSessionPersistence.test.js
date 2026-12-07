import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import { afterEach, expect, it, vi } from 'vitest';

const source = fs.readFileSync(new URL('../../google_apps_script/Code.gs', import.meta.url), 'utf8');
const day = 24 * 60 * 60 * 1000;

function fixture() {
    const saved = new Map();
    const cached = new Map();
    const properties = {
        getProperty: key => saved.get(key),
        setProperty: (key, value) => saved.set(key, value),
        setProperties: values => Object.entries(values).forEach(([key, value]) => saved.set(key, value)),
        getProperties: () => Object.fromEntries(saved),
        deleteProperty: key => saved.delete(key),
    };
    const script = vm.createContext({
        Date,
        PropertiesService: { getScriptProperties: () => properties },
        CacheService: { getScriptCache: () => ({
            get: key => cached.get(key),
            put: (key, value) => cached.set(key, value),
            remove: key => cached.delete(key),
        }) },
        LockService: { getScriptLock: () => ({ waitLock: vi.fn(), releaseLock: vi.fn() }) },
        Utilities: {
            getUuid: randomUUID,
            DigestAlgorithm: { SHA_256: 'sha256' },
            Charset: { UTF_8: 'utf8' },
            computeDigest: (type, value) => [...createHash(type).update(value).digest()],
        },
    });
    vm.runInContext(source, script);
    script.res = value => value;
    script.ensureSiteMetadata_ = vi.fn();
    const post = payload => script.doPost({ postData: { contents: JSON.stringify(payload) } });
    const credentials = password => script.setAdminCredentials('fixture-admin', password);
    const login = password => {
        const requestId = randomUUID();
        post({ action: 'login', requestId, adminId: 'fixture-admin', password });
        return script.doGet({ parameter: { action: 'loginStatus', requestId } });
    };
    return {
        credentials, login, saved, cached,
        valid: token => script.isValidAdminSession_(token),
        refresh: sessionToken => post({ action: 'refreshSession', sessionToken }),
        logout: sessionToken => post({ action: 'logoutSession', sessionToken }),
    };
}

afterEach(() => vi.useRealTimers());

it('retains the server session across cache eviction and renews it near expiry', () => {
    vi.useFakeTimers();
    const issued = Date.now();
    const app = fixture();
    app.credentials('fixture-password');
    const login = app.login('fixture-password');
    expect(login.status).toBe('AUTHENTICATED');
    const token = login.sessionToken;
    expect(JSON.stringify([...app.saved])).not.toContain(token);
    app.cached.clear();
    vi.setSystemTime(issued + 26 * day);
    expect(app.valid(token)).toBe(true);
    expect(app.refresh(token)).toMatchObject({ success: true, expiresIn: 30 * 86400 });
    vi.setSystemTime(issued + 31 * day);
    expect(app.valid(token)).toBe(true);
});

it('migrates an unexpired legacy session, and logout or a password change revokes sessions', () => {
    const app = fixture();
    app.credentials('fixture-password');
    const token = randomUUID().replaceAll('-', '') + randomUUID().replaceAll('-', '');
    app.cached.set('session:' + token, JSON.stringify({ createdAt: new Date().toISOString() }));
    expect(app.refresh(token).success).toBe(true);
    app.cached.clear();
    expect(app.valid(token)).toBe(true);
    expect(app.logout(token).success).toBe(true);
    expect(app.refresh(token)).toMatchObject({ success: false, code: 'SESSION_EXPIRED' });
    const latest = app.login('fixture-password').sessionToken;
    expect(app.valid(latest)).toBe(true);
    app.credentials('changed-password');
    expect(app.valid(latest)).toBe(false);
    expect(app.login('fixture-password').status).toBe('FAILED');
});
