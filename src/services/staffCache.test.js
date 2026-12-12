import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';

const source = readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8');

it('reuses only built assets, refreshes the staff entry and bypasses stale API data', async () => {
    const origin = 'https://test.example';
    const listeners = {};
    const cache = { match: vi.fn().mockResolvedValue(new Response('local')), put: vi.fn().mockResolvedValue(undefined) };
    const fetch = vi.fn().mockImplementation(async () => new Response('fresh'));
    vm.runInNewContext(source, {
        self: { location: { origin }, addEventListener: (name, callback) => { listeners[name] = callback; } },
        caches: { open: async () => cache }, fetch, URL, Response,
    });
    function get(url) {
        let result;
        listeners.fetch({ request: new Request(new URL(url, origin)), respondWith: promise => { result = promise; }, waitUntil: vi.fn() });
        return result;
    }
    for (const url of ['/api/realtime/state', '/version.json', 'https://docs.google.com/spreadsheets/d/id/gviz/tq']) {
        expect(get(url)).toBeUndefined();
    }
    expect(await (await get('/assets/StaffUpload-aBC123_z.js')).text()).toBe('local');
    expect(fetch).not.toHaveBeenCalled();
    cache.match.mockResolvedValueOnce(undefined);
    expect(await (await get('/assets/StaffUpload-bBC123_z.css')).text()).toBe('fresh');
    expect(cache.put).toHaveBeenCalledOnce();
    expect(await (await get('/?mode=staff')).text()).toBe('fresh');
    expect(fetch).toHaveBeenCalledTimes(2);
});
