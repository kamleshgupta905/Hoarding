import { offlinePhotoTarget, stampStaffGpsPhoto } from './staffGpsStamp';
import { recordIssue } from '../services/issueMonitor';

// Keep dimensions unchanged so coordinates, facing and address stay readable.
export function photoQuality(connection = globalThis.navigator?.connection) {
    const speed = connection?.downlink;
    if (connection?.saveData || ['slow-2g', '2g'].includes(connection?.effectiveType)
        || (speed > 0 && speed < 0.7)) return 0.68;
    if (connection?.effectiveType === '3g' || (speed > 0 && speed < 2)
        || connection?.rtt >= 600) return 0.76;
    return 0.86;
}

let worker, idleTimer, nextId = 0;
const jobs = new Map();

function finish(id, image) {
    const job = jobs.get(id);
    if (!job) return;
    jobs.delete(id);
    clearTimeout(job.timeout);
    job.resolve(image);
    if (!jobs.size && worker) idleTimer = setTimeout(stopWorker, 30000);
}

function stopWorker() {
    worker?.terminate();
    worker = null;
    for (const id of jobs.keys()) finish(id, null);
}

function backgroundJob(payload) {
    clearTimeout(idleTimer);
    if (!worker) {
        worker = new Worker(new URL('./staffPhoto.worker.js', import.meta.url), { type: 'module' });
        worker.onmessage = ({ data }) => finish(data.id, data.result ?? data.image);
        worker.onerror = event => {
            event.preventDefault();
            stopWorker();
        };
        worker.onmessageerror = stopWorker;
    }
    return new Promise(resolve => {
        const id = ++nextId;
        jobs.set(id, { resolve, timeout: setTimeout(stopWorker, 25000) });
        try { worker.postMessage({ id, ...payload }); }
        catch { stopWorker(); }
    });
}

function canUseWorker() {
    return typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined'
        && typeof createImageBitmap === 'function';
}

export async function locateOfflineBoard(blob) {
    if (canUseWorker()) {
        try {
            const result = await backgroundJob({ blob, detectOnly: true });
            if (result) return result.target;
        } catch { /* The worker bundle might not be cached offline. */ }
    }
    return offlinePhotoTarget(blob);
}

export async function prepareStaffPhoto(item, quality) {
    const { blob, stamp, latitude, longitude, accuracy, capturedAt } = item;
    const gps = { latitude, longitude, accuracy, capturedAt };
    if (canUseWorker()) {
        try {
            const image = await backgroundJob({ blob, gps, stamp, quality });
            if (image?.size && image.type === 'image/jpeg') return image;
        } catch { /* Some WebViews block module workers. */ }
        recordIssue('worker');
    }
    return stampStaffGpsPhoto(blob, gps, stamp.siteInfo, stamp.site, quality, stamp.target);
}
