import { describe, expect, it, vi } from 'vitest';
import { formatCaptureTime, getMapTiles, getPlusCode, getStaffCaptureLocation, getStaffSiteAddress, hasGpsFix } from './staffGpsStamp';

describe('staff GPS stamps', () => {
    it('uses the actual coordinates, including zero, and formats capture time in IST', () => {
        expect(hasGpsFix({ latitude: 0, longitude: 0 })).toBe(true);
        expect(hasGpsFix({ latitude: null, longitude: 77 })).toBe(false);
        expect(getPlusCode(47.365562, 8.524813)).toBe('8FVC9G8F+6W');
        expect(getPlusCode(28.9843299, 77.7057121)).toBe('7JWVXPM4+P7');
        expect(formatCaptureTime('2026-09-28T09:44:24Z')).toBe('Mon, 28 Sept 2026, 15:14:24 IST (+05:30)');
    });

    it('uses only registered site coordinates for the street address lookup', async () => {
        const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [{
            geometry: { coordinates: [77.7001, 28.9801] },
            properties: { housenumber: '12', street: 'Main Road', city: 'Meerut', state: 'Uttar Pradesh', country: 'India', postcode: '250001' },
        }] }) });
        const result = await getStaffSiteAddress({ Latitude: 28.98, Longitude: 77.70 }, undefined, fetcher);
        expect(fetcher.mock.calls[0][0].searchParams.get('lat')).toBe('28.98000');
        expect(result).toMatchObject({ title: 'Meerut, Uttar Pradesh, India', address: '12 Main Road, 250001' });
    });

    it('falls back to the registered site address when offline or given a distant result', async () => {
        const site = { Latitude: 28.99, Longitude: 77.71, Address: 'Registered Road', City: 'Meerut' };
        const offline = vi.fn().mockRejectedValue(new Error('offline'));
        expect(await getStaffSiteAddress(site, undefined, offline)).toEqual({ title: 'Meerut', address: 'Registered Road' });
        const distant = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [{
            geometry: { coordinates: [77.8, 29.1] }, properties: { street: 'Wrong Road' },
        }] }) });
        expect((await getStaffSiteAddress(site, undefined, distant)).address).toBe('Registered Road');
    });

    it('wraps longitude when the map crosses the date line', () => {
        const paths = getMapTiles({ latitude: 0, longitude: 180 }).map(tile => tile.path);
        expect(paths.some(path => path.startsWith('16/0/'))).toBe(true);
        expect(paths.some(path => path.startsWith('16/65535/'))).toBe(true);
    });

    it('looks up a new Photo Mode location from capture GPS without an inventory site', async () => {
        const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({
            success: true, provider: 'google', title: 'Balrampur, Uttar Pradesh, India',
            address: 'Captured road, Balrampur, Uttar Pradesh, India', mapDataUrl: 'data:image/png;base64,abc',
        }) });
        const gps = { latitude: 27.2737717, longitude: 82.7326517 };
        const result = await getStaffCaptureLocation(gps, undefined, fetcher);
        const url = fetcher.mock.calls[0][0];
        expect(url.searchParams.get('latitude')).toBe('27.2737717');
        expect(url.searchParams.get('longitude')).toBe('82.7326517');
        expect(result.title).toContain('Balrampur');
        await getStaffCaptureLocation(gps, undefined, fetcher);
        expect(fetcher).toHaveBeenCalledTimes(1);
    });

    it('uses capture GPS for the fallback lookup when the inventory site has different coordinates', async () => {
        const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ features: [] }) });
        await getStaffSiteAddress({ Latitude: 29, Longitude: 78 }, undefined, fetcher,
            { latitude: 27.27377, longitude: 82.73265 });
        expect(fetcher.mock.calls[0][0].searchParams.get('lat')).toBe('27.27377');
    });
});
