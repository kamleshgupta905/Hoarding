import { beforeEach, expect, it, vi } from 'vitest';
import { getStaffLocationProvider } from './staffLocationProvider';
import { requestStaffFix, STAFF_GPS_WATCH_OPTIONS } from './staffLocation';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';

vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: vi.fn(), isPluginAvailable: vi.fn() } }));
vi.mock('@capacitor/geolocation', () => ({ Geolocation: {
    checkPermissions: vi.fn(), requestPermissions: vi.fn(), getCurrentPosition: vi.fn(),
    watchPosition: vi.fn(), clearWatch: vi.fn(),
} }));

beforeEach(() => {
    vi.resetAllMocks();
    Capacitor.isNativePlatform.mockReturnValue(true);
    Capacitor.isPluginAvailable.mockReturnValue(true);
    Geolocation.checkPermissions.mockResolvedValue({ location: 'granted', coarseLocation: 'granted' });
    Geolocation.clearWatch.mockResolvedValue();
});

it('obtains a fresh fix from native GPS even when browser GPS is unavailable', async () => {
    const position = { timestamp: Date.now(), coords: { latitude: 28.98, longitude: 77.7, accuracy: 8 } };
    Geolocation.getCurrentPosition.mockResolvedValue(position);
    const result = await requestStaffFix(getStaffLocationProvider());
    expect(result.fix.latitude).toBe(28.98);
    expect(Geolocation.getCurrentPosition.mock.calls[0][0].timeout).toBeGreaterThan(0);
});

it('shares a native permission prompt between startup GPS and its watcher', async () => {
    Geolocation.checkPermissions.mockResolvedValue({ location: 'prompt', coarseLocation: 'prompt' });
    Geolocation.requestPermissions.mockResolvedValue({ location: 'denied', coarseLocation: 'denied' });
    const error = vi.fn();
    const provider = getStaffLocationProvider();
    const watch = provider.watchPosition(vi.fn(), error, STAFF_GPS_WATCH_OPTIONS);
    await expect(requestStaffFix(provider)).resolves.toEqual({ issue: 'permission' });
    expect(Geolocation.requestPermissions).toHaveBeenCalledTimes(1);
    provider.clearWatch(watch);
    expect(Geolocation.getCurrentPosition).not.toHaveBeenCalled();
});

it('cleans up a native watch that finishes starting after the camera has closed', async () => {
    let startWatch;
    Geolocation.watchPosition.mockImplementation(() => new Promise(resolve => { startWatch = resolve; }));
    const provider = getStaffLocationProvider();
    const watch = provider.watchPosition(vi.fn(), vi.fn(), STAFF_GPS_WATCH_OPTIONS);
    await vi.waitFor(() => expect(startWatch).toBeTypeOf('function'));
    provider.clearWatch(watch);
    startWatch('native-watch');
    await vi.waitFor(() => expect(Geolocation.clearWatch).toHaveBeenCalledWith({ id: 'native-watch' }));
});

it('keeps using browser GPS in older APKs without the native plugin', () => {
    vi.stubGlobal('navigator', { geolocation: { getCurrentPosition: vi.fn() } });
    Capacitor.isPluginAvailable.mockReturnValue(false);
    expect(getStaffLocationProvider()).toBe(navigator.geolocation);
    vi.unstubAllGlobals();
});

it.each([
    ['OS-PLUG-GLOC-0007', 'disabled'],
    ['OS-PLUG-GLOC-0015', 'playServices'],
])('reports native GPS service failures without treating them as weak signal (%s)', async (code, issue) => {
    Geolocation.checkPermissions.mockRejectedValue({ code });
    await expect(requestStaffFix(getStaffLocationProvider())).resolves.toEqual({ issue });
    expect(Geolocation.checkPermissions).toHaveBeenCalledTimes(1);
});
