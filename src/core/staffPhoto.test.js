import { afterEach, expect, it, vi } from 'vitest';
import { photoQuality, prepareStaffPhoto } from './staffPhoto';
import { stampStaffGpsPhoto } from './staffGpsStamp';
import { drivePreview } from './drivePreview';
import { needsOrientation } from '../components/dashboard/usePhotoPreviews';

vi.mock('./staffGpsStamp', () => ({ stampStaffGpsPhoto: vi.fn(async blob => blob) }));
vi.mock('../services/dataService', () => ({ detectStaffPhotoOrientation: vi.fn() }));
afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

it('compresses once according to network hints without shrinking the stamp', () => {
    expect(photoQuality({})).toBe(0.86);
    expect(photoQuality({ effectiveType: '4g', downlink: 8 })).toBe(0.86);
    expect(photoQuality({ effectiveType: '3g' })).toBe(0.76);
    expect(photoQuality({ downlink: 1.5 })).toBe(0.76);
    expect(photoQuality({ rtt: 800 })).toBe(0.76);
    expect(photoQuality({ effectiveType: '2g' })).toBe(0.68);
    expect(photoQuality({ downlink: 0.3 })).toBe(0.68);
    expect(photoQuality({ saveData: true })).toBe(0.68);
});

const photo = (label) => new Blob([label], { type: 'image/jpeg' });
function setupWorker() {
    vi.useFakeTimers();
    const messages = [];
    let instance;
    const terminate = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn());
    vi.stubGlobal('OffscreenCanvas', class {});
    vi.stubGlobal('Worker', class {
        constructor() { instance = this; }
        postMessage(job) { messages.push(job); }
        terminate = terminate;
    });
    return { messages, terminate, send: data => instance.onmessage({ data }) };
}

it('routes concurrent results by ID and frees the worker when idle', async () => {
    const worker = setupWorker();
    const a = prepareStaffPhoto({ blob: photo('A'), stamp: {} }, 0.86);
    const b = prepareStaffPhoto({ blob: photo('B'), stamp: {} }, 0.86);
    expect(worker.messages).toHaveLength(2);
    for (const message of worker.messages.reverse()) worker.send({ id: message.id, image: message.blob });
    expect(await (await a).text()).toBe('A');
    expect(await (await b).text()).toBe('B');
    expect(stampStaffGpsPhoto).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30000);
    expect(worker.terminate).toHaveBeenCalledOnce();
});

it('recovers a stalled worker from the original queued photo', async () => {
    const worker = setupWorker();
    const item = { blob: photo('C'), stamp: { siteInfo: { city: 'test' } } };
    const result = prepareStaffPhoto(item, 0.76);
    await vi.advanceTimersByTimeAsync(26000);
    expect(await result).toBe(item.blob);
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(stampStaffGpsPhoto).toHaveBeenCalledOnce();
});

it('derives small thumbnails only from Drive links, preserving original URLs elsewhere', () => {
    const file = 'https://lh3.googleusercontent.com/d/test_id-1';
    for (const url of [file, file + '=w900', 'https://drive.google.com/file/d/test_id-1/view', 'https://drive.google.com/open?id=test_id-1']) {
        expect(drivePreview(url, 160)).toBe('https://drive.google.com/thumbnail?id=test_id-1&sz=w160');
        expect(drivePreview(url)).toBe(url);
    }
    for (const other of ['https://example.com/?id=private', 'blob:preview', 'data:image/png;base64,AA']) {
        expect(drivePreview(other, 160)).toBe(other);
    }
});

it('skips full orientation processing on already-normalized staff photos', () => {
    const review = { Status: 'REVIEW_REQUIRED', ImageURL: 'image' };
    expect(needsOrientation(review)).toBe(true);
    for (const value of [true, 'TRUE', 'true']) expect(needsOrientation({ ...review, OrientationNormalized: value })).toBe(false);
    expect(needsOrientation({ ...review, Status: 'AUTO_APPROVED' })).toBe(false);
});
