import fs from 'node:fs';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';

const source = fs.readFileSync(new URL('../../google_apps_script/Code.gs', import.meta.url), 'utf8');

function fixture(rows) {
    const values = new Map();
    const appendRow = vi.fn();
    const upload = vi.fn(() => 'https://example.com/staff.jpg');
    const context = vm.createContext({
        console,
        PropertiesService: { getScriptProperties: () => ({
            getProperty: key => values.get(key),
            setProperty: (key, value) => values.set(key, value),
        }) },
        CacheService: { getScriptCache: () => ({ get: key => key === 'session:valid-test-admin' ? 'test-admin' : null }) },
        SpreadsheetApp: { getActiveSpreadsheet: () => ({
            getSheetByName: () => ({ getDataRange: () => ({ getValues: () => rows }) }),
        }) },
    });
    vm.runInContext(source, context);
    context.res = value => value;
    context.uploadImageToDrive = upload;
    context.getStaffUploadsSheet = () => ({ appendRow });
    return {
        read: () => context.doGet({ parameter: { action: 'staffCameraRange' } }),
        set: (limitEnabled, sessionToken) => context.doPost({
            postData: { contents: JSON.stringify({ action: 'setStaffCameraRange', limitEnabled, sessionToken }) },
        }),
        capture: (latitude, extra = {}) => context.staffUploadPhoto({
            clientUploadId: 'fixture', latitude, longitude: 0, accuracy: 8, status: 'REVIEW_REQUIRED', ...extra,
        }),
        upload, appendRow,
    };
}

const inventory = [['Location', 'Lat-Long', '_DeletedAt'], ['Test hoarding', '0,0', '']];
const northOfSite = meters => meters / 6371000 * 180 / Math.PI;

it('defaults to ON and only allows an authenticated admin to save a boolean', () => {
    const app = fixture(inventory);
    expect(app.read()).toMatchObject({ success: true, limitEnabled: true });
    expect(app.set(false)).toMatchObject({ success: false, error: 'Authentication required.' });
    expect(app.set('false', 'valid-test-admin').success).toBe(false);
    expect(app.read().limitEnabled).toBe(true);
    expect(app.set(false, 'valid-test-admin')).toMatchObject({ success: true, limitEnabled: false });
    expect(app.read().limitEnabled).toBe(false);
});

it('enforces the actual 300 m boundary against live inventory before writing files', () => {
    const app = fixture(inventory);
    expect(app.capture(northOfSite(299.9)).success).toBe(true);
    expect(app.capture(northOfSite(300.1), { distance: 1 })).toMatchObject({ success: false, error: expect.stringContaining('300 m') });
    expect(app.upload).toHaveBeenCalledTimes(1);
    expect(app.appendRow).toHaveBeenCalledTimes(1);
});

it('queues far photos for review when OFF and still requires GPS', () => {
    const app = fixture(inventory);
    app.set(false, 'valid-test-admin');
    expect(app.capture(northOfSite(900), { status: 'AUTO_APPROVED', matchedSite: 'Test hoarding', distance: 1 }))
        .toMatchObject({ success: true, status: 'REVIEW_REQUIRED' });
    expect(app.capture(null)).toMatchObject({ success: false, error: expect.stringContaining('GPS') });
    expect(app.capture(91).success).toBe(false);
    expect(app.upload).toHaveBeenCalledTimes(1);
    app.set(true, 'valid-test-admin');
    expect(app.capture(northOfSite(900)).success).toBe(false);
});

it('ignores deleted sites while looking for a registered hoarding in range', () => {
    const app = fixture([inventory[0], ['Deleted site', '0,0', '2026-12-07'], ['Live site', '0.01,0', '']]);
    expect(app.capture(0).success).toBe(false);
    expect(app.upload).not.toHaveBeenCalled();
});
