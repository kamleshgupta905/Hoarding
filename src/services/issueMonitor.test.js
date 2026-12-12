import fs from 'node:fs';
import vm from 'node:vm';
import { afterEach, expect, it, vi } from 'vitest';
import { postDirect } from './secureApi';
import { issueLabels, installIssueMonitor, localIssues, recordIssue } from './issueMonitor';

vi.mock('./secureApi', () => ({
    getAdminSession: () => '',
    getStaffTokenFromLocation: () => 'test',
    postDirect: vi.fn(async () => ({ success: true })),
}));

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it('queues only fixed categories offline, coalesces errors and sends on reconnect', async () => {
    vi.useFakeTimers();
    const storage = new Map();
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('navigator', { onLine: false });
    vi.stubGlobal('localStorage', { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v) });
    installIssueMonitor(true);
    const error = new Event('error');
    error.message = 'private data';
    window.dispatchEvent(error);
    window.dispatchEvent(error);
    recordIssue('private data');
    expect(localIssues()).toHaveLength(1);
    expect(storage.get('adh_issues_v1')).not.toContain('private');
    await vi.advanceTimersByTimeAsync(4000);
    expect(postDirect).not.toHaveBeenCalled();
    navigator.onLine = true;
    window.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(postDirect).toHaveBeenCalledWith({ action: 'reportAppIssues', source: 'staff', staffToken: 'test', codes: ['runtime'] }, 10000);
    expect(localIssues()[0].pending).toBe(false);
});

const code = fs.readFileSync(new URL('../../google_apps_script/Code.gs', import.meta.url), 'utf8');
function server() {
    const values = new Map([['ADH_STAFF_TOKEN', 'test']]);
    const context = vm.createContext({
        PropertiesService: { getScriptProperties: () => ({
            getProperty: key => values.get(key), setProperty: (key, value) => values.set(key, value),
        }) },
        LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: vi.fn() }) },
        CacheService: { getScriptCache: () => ({ get: key => key === 'session:admin-test' ? 'ok' : null }) },
    });
    vm.runInContext(code, context);
    context.res = value => value;
    return { values, post: payload => context.doPost({ postData: { contents: JSON.stringify(payload) } }) };
}

it('gates cloud reports by source and makes the summary admin-only', () => {
    const { post, values } = server();
    const staff = { action: 'reportAppIssues', source: 'staff', codes: ['camera'], staffToken: 'test', details: 'private' };
    const read = { action: 'appIssueSummary', sessionToken: 'admin-test' };
    expect(post({ ...read, sessionToken: '' }).success).toBe(false);
    expect(post({ ...staff, staffToken: '' }).success).toBe(false);
    expect(post({ ...staff, source: 'desktop' }).success).toBe(false);
    expect(post({ ...staff, codes: ['private'] }).success).toBe(false);
    expect(post(staff).success).toBe(true);
    expect(post(staff).success).toBe(true);
    expect(post(read).issues).toMatchObject([{ source: 'staff', code: 'camera', count: 1 }]);
    expect(values.get('ADH_ISSUES_V1')).not.toMatch(/private|test/);
    expect(post({ ...staff, source: 'desktop', sessionToken: 'admin-test', codes: Object.keys(issueLabels) }).success).toBe(true);
    expect(post(read).issues).toHaveLength(Object.keys(issueLabels).length + 1);
    values.set('ADH_ISSUES_V1', JSON.stringify([{ source: 'staff', code: 'camera', last: Date.now() - 8 * 86400000 }]));
    expect(post(read).issues).toHaveLength(0);
});
