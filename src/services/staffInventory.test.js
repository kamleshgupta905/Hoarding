import { afterEach, expect, it, vi } from 'vitest';
import { isStaffLaunch } from '../core/staffLaunch';
import { cachedStaffSites, fetchStaffSites, staffSites } from './staffInventory';

afterEach(() => vi.unstubAllGlobals());

it('keeps the APK and camera deep links separate from desktop and web sessions', () => {
    const launch = (path, extras) => isStaffLaunch({ location: new URL(path, 'https://example.org'), ...extras });
    for (const path of ['/?mode=staff', '/?app=staff', '/staff', '/staff/upload/?token=test']) {
        expect(launch(path)).toBe(true);
    }
    expect(launch('/', { Capacitor: { isNativePlatform: () => true } })).toBe(true);
    expect(launch('/?app=staff#/admin', { electronAPI: { isElectron: true } })).toBe(false);
    for (const path of ['/', '/admin', '/staffing', '/?search=mode=staff']) expect(launch(path)).toBe(false);
});

it('keeps GPS, facing and references while omitting bookings, history, deleted and invalid sites', () => {
    const row = {
        'Location ': 'Market', 'Lat-Long': '28.9, 77.7', 'Traffic View': 'East', _SiteID: 'a',
        SL: '1', ReferenceImages: 'ref', ImageURL: 'main', ExecutionHistory: 'history', BookedBy: 'client',
    };
    const result = staffSites([row, { ...row, _DeletedAt: 'removed' }, { ...row, Latitude: '91' },
        { ...row, 'Lat-Long': '' }, { ...row, _SiteID: 'b', Facing: 'West', Latitude: '0', Longitude: '0' }]);
    expect(result).toMatchObject([
        { Location: 'Market', Latitude: 28.9, Longitude: 77.7, Facing: 'East', ReferenceImages: 'ref', _SiteID: 'a', ImageURL: 'main' },
        { _SiteID: 'b', Latitude: 0, Longitude: 0, Facing: 'West' },
    ]);
    expect(result[0]).not.toHaveProperty('ExecutionHistory');
    expect(result[0]).not.toHaveProperty('BookedBy');
    expect(staffSites(result)).toEqual(result);
});

it('supports legacy caches, export fallback and an empty live inventory without overwriting admin data', async () => {
    const old = JSON.stringify([{ Location: 'Old', Coordinates: '29 | 77' }]);
    const cache = new Map([['hoardings_cache', old]]);
    vi.stubGlobal('localStorage', { getItem: key => cache.get(key), setItem: (key, value) => cache.set(key, value) });
    expect(cachedStaffSites()[0].Location).toBe('Old');
    const csv = 'Location,Latitude,Longitude,_SiteID\n';
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response('<html>login</html>'))
        .mockResolvedValueOnce(new Response(csv + 'New,29,77,id1'))
        .mockResolvedValueOnce(new Response(csv)));
    const { signal } = new AbortController();
    expect(await fetchStaffSites(signal)).toMatchObject([{ _SiteID: 'id1' }]);
    expect(cachedStaffSites()[0].Location).toBe('New');
    expect(await fetchStaffSites(signal)).toEqual([]);
    expect(cachedStaffSites()).toEqual([]);
    expect(cache.get('hoardings_cache')).toBe(old);
});
