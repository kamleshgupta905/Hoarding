import fs from 'node:fs';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';

const source = fs.readFileSync(new URL('../../google_apps_script/Code.gs', import.meta.url), 'utf8');

it('resolves a new capture location and Google map without requiring an inventory site', () => {
    const cache = new Map();
    const reverseGeocode = vi.fn(() => ({ status: 'OK', results: [{
        formatted_address: 'Capture Road, Uttar Pradesh, India',
        address_components: [
            { types: ['locality'], long_name: 'Capture Town' },
            { types: ['administrative_area_level_1'], long_name: 'Uttar Pradesh' },
            { types: ['country'], long_name: 'India' },
        ],
    }] }));
    const geocoder = { setLanguage: () => geocoder, reverseGeocode };
    const map = {
        setSize: () => map, setZoom: () => map, setCenter: vi.fn(() => map), setMapType: () => map,
        getBlob: () => ({ getContentType: () => 'image/png', getBytes: () => [1, 2] }),
    };
    const ctx = vm.createContext({ console, Maps: {
        newGeocoder: () => geocoder, newStaticMap: () => map, StaticMap: { Type: { ROADMAP: 'roadmap' } },
    }, CacheService: { getScriptCache: () => ({ get: key => cache.get(key), put: (key, value) => cache.set(key, value) }) },
    Utilities: { base64Encode: () => 'AQI=' } });
    vm.runInContext(source, ctx);
    const params = { latitude: '27.2737717', longitude: '82.7326517' };
    const result = ctx.staffCaptureLocation_(params);
    expect(result).toMatchObject({ success: true, title: 'Capture Town, Uttar Pradesh, India',
        address: 'Capture Road, Uttar Pradesh, India', mapDataUrl: 'data:image/png;base64,AQI=' });
    expect(reverseGeocode).toHaveBeenCalledWith(27.2737717, 82.7326517);
    expect(map.setCenter).toHaveBeenCalledWith(27.2737717, 82.7326517);
    ctx.staffCaptureLocation_(params);
    expect(reverseGeocode).toHaveBeenCalledTimes(1);
    expect(ctx.staffCaptureLocation_({ latitude: '', longitude: '1' }).success).toBe(false);
    expect(ctx.staffCaptureLocation_({ latitude: '91', longitude: '1' }).success).toBe(false);
});
