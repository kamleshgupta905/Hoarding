import fs from 'node:fs';
import vm from 'node:vm';
import { expect, it, vi } from 'vitest';

const source = fs.readFileSync(new URL('../../google_apps_script/Code.gs', import.meta.url), 'utf8');

function fakeSheet(rows) {
    return {
        appendRow: vi.fn(row => rows.push([...row])),
        getDataRange: () => ({
            getValues: () => rows.map(row => [...row]),
            getFormulas: () => rows.map(row => row.map(() => '')),
        }),
        getLastColumn: () => rows[0].length,
        getLastRow: () => rows.length,
        getMaxColumns: () => 40,
        getRange: (row, column, height, width) => ({
            getValues: () => Array.from({ length: height }, (_, i) =>
                Array.from({ length: width }, (_, j) => rows[row - 1 + i]?.[column - 1 + j] ?? '')),
            getFormulas: () => Array.from({ length: height }, () => Array(width).fill('')),
            getValue: () => rows[row - 1]?.[column - 1] ?? '',
            setValue: value => { rows[row - 1][column - 1] = value; },
            setValues: values => values.forEach((line, i) => line.forEach((value, j) => {
                rows[row - 1 + i][column - 1 + j] = value;
            })),
        }),
    };
}

function fixture(rows, bookings = []) {
    const values = new Map();
    const sites = rows.map(row => [...row]);
    const staff = [];
    const masterSheet = fakeSheet(sites);
    const releaseLock = vi.fn();
    const trash = vi.fn();
    const upload = vi.fn(({ fileName }) => fileName ? driveUrl(fileName.slice(14, -4)) : 'https://example.com/staff.jpg');
    const context = vm.createContext({
        console,
        PropertiesService: { getScriptProperties: () => ({
            getProperty: key => values.get(key),
            setProperty: (key, value) => values.set(key, value),
            setProperties: properties => Object.entries(properties).forEach(([key, value]) => values.set(key, value)),
        }) },
        CacheService: { getScriptCache: () => ({ get: key => key === 'session:valid-test-admin' ? 'test-admin' : null }) },
        LockService: { getScriptLock: () => ({ waitLock: vi.fn(), tryLock: () => true, releaseLock }) },
        DriveApp: { getFileById: id => ({ setTrashed: value => trash(id, value) }) },
        SpreadsheetApp: {
            flush: vi.fn(),
            getActiveSpreadsheet: () => ({ getSheetByName: () => masterSheet, getSheets: () => bookings }),
        },
    });
    vm.runInContext(source, context);
    context.res = value => value;
    context.parseTextOutput_ = value => value;
    context.logDebug = vi.fn();
    context.uploadImageToDrive = upload;
    staff.push([...context.STAFF_UPLOAD_HEADERS]);
    const staffSheet = fakeSheet(staff);
    context.getStaffUploadsSheet = () => staffSheet;
    const post = payload => context.doPost({ postData: { contents: JSON.stringify(payload) } });
    return {
        read: () => context.doGet({ parameter: { action: 'staffCameraRange' } }),
        set: (limitEnabled, sessionToken) => context.doPost({
            postData: { contents: JSON.stringify({ action: 'setStaffCameraRange', limitEnabled, sessionToken }) },
        }),
        capture: (latitude, extra = {}) => context.staffUploadPhoto({
            clientUploadId: 'fixture', latitude, longitude: 0, accuracy: 8, status: 'REVIEW_REQUIRED', ...extra,
        }),
        settings: (setting, enabled, sessionToken = 'valid-test-admin') =>
            post({ action: 'setStaffCameraSettings', setting, enabled, sessionToken }),
        book: (details, sessionToken = 'valid-test-admin') =>
            post({ action: 'bookStaffPhoto', uploadId: 'fixture', ...details, sessionToken }),
        remove: (uploadIds, sessionToken = 'valid-test-admin') =>
            post({ action: 'removePhotoModeUploads', uploadIds, sessionToken }),
        reject: uploadId => context.reviewStaffUpload({ reviewAction: 'reject', uploadId }),
        approve: (uploadId, siteId) => context.reviewStaffUpload({ reviewAction: 'approve', uploadId, siteId, siteName: 'Test hoarding' }),
        deleteHistory: (siteId, imageUrl) => context.deleteHistoryItem({ siteId, imageUrl }),
        photoFeed: (sessionToken = 'valid-test-admin') => context.doGet({ parameter: { action: 'photoModeUploads', sessionToken } }),
        reviewFeed: () => context.doGet({ parameter: { action: 'staffUploads', sessionToken: 'valid-test-admin' } }),
        sites, masterSheet, upload, trash, appendRow: staffSheet.appendRow,
    };
}

const inventory = [['Location', 'Lat-Long', '_DeletedAt'], ['Test hoarding', '0,0', '']];
const northOfSite = meters => meters / 6371000 * 180 / Math.PI;
const driveId = name => ('drive-file-' + name).padEnd(34, 'x');
const driveUrl = name => `https://lh3.googleusercontent.com/d/${driveId(name)}`;
const dailyInventory = () => [
    ['Location', 'Lat-Long', '_DeletedAt', '_SiteID', 'ImageURL', 'ExecutionHistory', '_UpdatedAt', '_RowVersion', '_LastOperationID'],
    ['Test hoarding', '0,0', '', 'site-a', driveUrl('original'), '', '', 1, ''],
];
const dailyCapture = (id, extra = {}) => ({
    clientUploadId: id, capturedAt: new Date(Date.now() - 5000).toISOString(), captureMode: 'review', dailyAutoMatch: true,
    dailyMatch: { siteId: 'site-a', comparedSiteIds: ['site-a'] }, ...extra,
});

it('auto updates an exact match, archives the old image, and retains the newer main photo if an older capture syncs late', () => {
    const app = fixture(dailyInventory());
    expect(app.capture(0, dailyCapture('newest'))).toMatchObject({ success: true, status: 'AUTO_APPROVED' });
    expect(app.sites[1][4]).toBe(driveUrl('newest'));
    expect(app.sites[1][5]).toContain(driveUrl('original') + '|');
    expect(app.sites[1][7]).toBe(2);
    expect(app.capture(0, dailyCapture('late', { capturedAt: new Date(Date.now() - 10000).toISOString() })))
        .toMatchObject({ success: true, status: 'HISTORY_ONLY' });
    expect(app.sites[1][4]).toBe(driveUrl('newest'));
    expect(app.sites[1][5]).toContain(driveUrl('late') + '|');
    expect(app.reviewFeed().uploads).toMatchObject([
        { Decision: 'STAFF_DAILY_HISTORY', MatchedSiteId: 'site-a' },
        { Decision: 'STAFF_DAILY_AUTO', MatchedSiteId: 'site-a', ApprovedSite: 'Test hoarding' },
    ]);
});

it('reuses a committed photo after a receipt write failure without archiving the previous photo twice', () => {
    const app = fixture(dailyInventory());
    const photo = dailyCapture('retried');
    app.appendRow.mockImplementationOnce(() => { throw new Error('Sheet temporarily unavailable'); });
    expect(() => app.capture(0, photo)).toThrow('Sheet temporarily unavailable');
    expect(app.capture(0, photo)).toMatchObject({ success: true, status: 'AUTO_APPROVED' });
    expect(app.upload.mock.calls.map(([payload]) => payload.fileName)).toEqual(['Staff_Capture_retried.jpg', 'Staff_Capture_retried.jpg']);
    expect(app.sites[1][5].split(',')).toHaveLength(1);
    expect(app.reviewFeed().uploads).toHaveLength(1);
});

it('keeps a newer main photo when the admin confirms an older Daily Updates match', () => {
    const app = fixture(dailyInventory());
    app.capture(0, dailyCapture('latest'));
    app.capture(0, dailyCapture('manual-late', { dailyMatch: null, capturedAt: new Date(Date.now() - 10000).toISOString() }));
    expect(app.approve('manual-late', 'site-a')).toMatchObject({ success: true, historyOnly: true });
    expect(app.sites[1][4]).toBe(driveUrl('latest'));
    expect(app.sites[1][5]).toContain(driveUrl('manual-late'));
    expect(app.reviewFeed().uploads[0]).toMatchObject({ Status: 'HISTORY_ONLY', Decision: 'STAFF_DAILY_HISTORY', MatchedSiteId: 'site-a' });
});

it('requires a verified reference for nearby faces and validates the full set of live candidate sites', () => {
    const app = fixture([...dailyInventory(), ['Other face', '0,0', '', 'site-b', driveUrl('other'), '', '', 1, '']]);
    expect(app.capture(0, dailyCapture('ambiguous')).status).toBe('REVIEW_REQUIRED');
    expect(app.capture(0, dailyCapture('stale-sites', { dailyMatch: { siteId: 'site-a', referenceVerified: true, comparedSiteIds: ['site-a'] } })).status)
        .toBe('REVIEW_REQUIRED');
    expect(app.capture(0, dailyCapture('weak-gps', { accuracy: 80 })).status).toBe('REVIEW_REQUIRED');
    expect(app.sites[1][4]).toBe(driveUrl('original'));
    expect(app.capture(0, dailyCapture('verified', { dailyMatch: { siteId: 'site-b', referenceVerified: true, comparedSiteIds: ['site-a', 'site-b'] } })).status)
        .toBe('AUTO_APPROVED');
    expect(app.sites[1][4]).toBe(driveUrl('original'));
    expect(app.sites[2][4]).toBe(driveUrl('verified'));
});

it('keeps a photo exactly within the range eligible and never auto-updates outside 300 m', () => {
    const app = fixture(dailyInventory());
    const reference = { dailyMatch: { siteId: 'site-a', referenceVerified: true, comparedSiteIds: ['site-a'] } };
    expect(app.capture(northOfSite(299.9), dailyCapture('inside', reference)).status).toBe('AUTO_APPROVED');
    expect(app.capture(northOfSite(300.1), dailyCapture('outside', reference)).success).toBe(false);
    app.set(false, 'valid-test-admin');
    expect(app.capture(northOfSite(300.1), dailyCapture('unlimited', reference)).status).toBe('REVIEW_REQUIRED');
    expect(app.sites[1][4]).toBe(driveUrl('inside'));
});

it('trashes only an unused photo after removal and keeps inventory and booking references safe', () => {
    const bookings = [{ getName: () => 'Bookings', ...fakeSheet([['Photo'], [driveUrl('booked')]]) }];
    const app = fixture(dailyInventory(), bookings);
    app.capture(0, dailyCapture('main'));
    expect(app.reject('main')).toMatchObject({ success: true, driveTrashed: 0 });
    expect(app.sites[1][4]).toBe(driveUrl('main'));
    app.capture(0, dailyCapture('booked', { dailyMatch: null }));
    expect(app.reject('booked')).toMatchObject({ success: true, driveTrashed: 0 });
    app.capture(0, dailyCapture('unused', { dailyMatch: null }));
    expect(app.reject('unused')).toMatchObject({ success: true, driveTrashed: 1 });
    expect(app.deleteHistory('site-a', driveUrl('original'))).toMatchObject({ success: true, driveTrashed: 1 });
    expect(app.trash.mock.calls).toEqual([[driveId('unused'), true], [driveId('original'), true]]);
});

it('deletes Photo Mode photos with admin auth and keeps removals idempotent', () => {
    const app = fixture(inventory);
    app.settings('photoMode', true);
    app.capture(0, { captureMode: 'photo' });
    expect(app.remove(['fixture'], '').success).toBe(false);
    expect(app.photoFeed().uploads).toHaveLength(1);
    expect(app.remove(['fixture'])).toMatchObject({ success: true, removedIds: ['fixture'] });
    expect(app.remove(['fixture']).success).toBe(true);
    expect(app.photoFeed().uploads).toEqual([]);
    expect(app.reviewFeed().uploads).toEqual([]);
    expect(app.book({ siteName: 'Deleted photo', city: 'Meerut', client: 'Test', start: '2026-12-10', end: '2026-12-31' }).success).toBe(false);
});

it('clears only the confirmed photos while preserving later uploads and regular review photos', () => {
    const app = fixture(inventory);
    app.settings('photoMode', true);
    app.capture(0, { captureMode: 'photo' });
    app.capture(0, { captureMode: 'photo', clientUploadId: 'legacy_photo_2' });
    app.capture(0, { captureMode: 'photo', clientUploadId: 'arrived-later' });
    app.capture(0, { captureMode: 'review', clientUploadId: 'review' });
    expect(app.remove(['fixture', 'review']).success).toBe(false);
    expect(app.photoFeed().uploads).toHaveLength(3);
    expect(app.remove(['fixture', 'legacy_photo_2']).success).toBe(true);
    expect(app.photoFeed().uploads).toMatchObject([{ UploadId: 'arrived-later' }]);
    expect(app.reviewFeed().uploads).toMatchObject([{ UploadId: 'review' }]);
    expect(app.remove([]).success).toBe(false);
    expect(app.remove(['unknown']).success).toBe(false);
});

it('removes a booked photo from Photo Mode while keeping its saved site and booking', () => {
    const app = fixture(inventory);
    app.settings('photoMode', true);
    app.capture(0, { captureMode: 'photo' });
    expect(app.book({ siteName: 'Booked site', city: 'Meerut', client: 'Client', start: '2026-12-10', end: '2026-12-31' }).success).toBe(true);
    const saved = app.sites.map(row => [...row]);
    expect(app.remove(['fixture']).success).toBe(true);
    expect(app.photoFeed().uploads).toEqual([]);
    expect(app.sites).toEqual(saved);
});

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

it('saves the independent camera switches and rejects photos while inactive', () => {
    const app = fixture(inventory);
    expect(app.read()).toMatchObject({ active: true, limitEnabled: true, photoMode: false });
    expect(app.settings('active', false, '')).toMatchObject({ success: false });
    expect(app.settings('active', 'false')).toMatchObject({ success: false });
    expect(app.settings('active', false)).toMatchObject({ active: false, limitEnabled: true, photoMode: false });
    expect(app.capture(0)).toMatchObject({ success: false, error: expect.stringContaining('disabled') });
    expect(app.upload).not.toHaveBeenCalled();
    expect(app.settings('active', true)).toMatchObject({ active: true, limitEnabled: true, photoMode: false });
    expect(app.capture(0).success).toBe(true);
});

it('routes distant GPS photos to Photo Mode without disabling the regular range', () => {
    const app = fixture(inventory);
    const far = northOfSite(900);
    expect(app.capture(far, { captureMode: 'photo' }).success).toBe(false);
    app.settings('photoMode', true);
    expect(app.capture(null, { captureMode: 'photo' }).success).toBe(false);
    expect(app.capture(far, { captureMode: 'review' }).success).toBe(false);
    expect(app.capture(far, { captureMode: 'photo' })).toMatchObject({ success: true, status: 'PHOTO_MODE' });
    expect(app.photoFeed('').success).toBe(false);
    expect(app.photoFeed().uploads).toMatchObject([{ Status: 'PHOTO_MODE', Latitude: far }]);
    expect(app.reviewFeed().uploads).toEqual([]);
    expect(app.read().limitEnabled).toBe(true);
    app.settings('active', false);
    expect(app.capture(far, { captureMode: 'photo' }).success).toBe(false);
    expect(app.upload).toHaveBeenCalledTimes(1);
});

it('books a new inventory site from the stored GPS photo exactly once', () => {
    const originalSite = [...inventory[1], 307];
    const app = fixture([[...inventory[0], 'SL'], originalSite]);
    app.settings('photoMode', true);
    const far = northOfSite(900);
    app.capture(far, { captureMode: 'photo' });
    const details = {
        siteName: 'New East Junction', city: 'Meerut', locality: 'East', width: '20', height: '10',
        media: 'Unipole', lighting: 'Front Lit', facing: 'North', trafficFrom: 'Delhi', trafficTo: 'Meerut', rent: '12000.50', client: 'Test Client',
        start: '2026-12-08', end: '2026-12-31',
    };
    expect(app.book(details, '').success).toBe(false);
    expect(app.book({ ...details, end: '2026-12-07' }).success).toBe(false);
    expect(app.book({ ...details, end: '2026-12-32' }).success).toBe(false);
    expect(app.book({ ...details, width: '-20' }).success).toBe(false);
    expect(app.masterSheet.appendRow).not.toHaveBeenCalled();
    const saved = app.book(details);
    expect(saved).toMatchObject({ success: true, siteId: 'PHOTO-fixture', site: {
        Location: details.siteName, _SiteID: 'PHOTO-fixture', SL: 308, STATUS: 'Booked', BookedBy: details.client,
        ImageURL: 'https://example.com/staff.jpg', Latitude: String(far), Longitude: '0',
        'Lat-Long': far + ', 0', BookingStart: details.start, BookingEnd: details.end,
        Width: 20, Height: 10, 'Total SQ.ft': 200, Media: 'Unipole', Type: 'Front Lit',
        'Traffic From': 'Delhi', 'Traffic To': 'Meerut',
    } });
    expect(JSON.parse(saved.site.BookingSchedule)[0]).toMatchObject({ client: details.client, start: details.start, end: details.end });
    expect(app.book({ ...details, siteName: 'Retry from another desktop' })).toMatchObject({
        success: true, siteName: details.siteName,
    });
    expect(app.masterSheet.appendRow).toHaveBeenCalledTimes(1);
    expect(app.sites[1]).toEqual(originalSite);
    expect(app.photoFeed().uploads).toMatchObject([{ Status: 'PHOTO_MODE_BOOKED', ApprovedSite: details.siteName }]);
});
