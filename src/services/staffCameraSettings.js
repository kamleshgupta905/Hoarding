import { getAdminSession, getJson, postDirect, postOpaque } from './secureApi';

export const STAFF_CAPTURE_RADIUS_METERS = 300;
export const STAFF_CAMERA_REFRESH_MS = 5000;
const RANGE_CACHE_KEY = 'adh_staff_camera_limit_300m';
const SETTINGS_CACHE_KEY = 'adh_staff_camera_settings';

export function getCachedStaffCameraSettings() {
    const defaults = { active: true, limitEnabled: true, photoMode: false };
    try {
        const stored = JSON.parse(localStorage.getItem(SETTINGS_CACHE_KEY) || 'null');
        return stored || { ...defaults, limitEnabled: localStorage.getItem(RANGE_CACHE_KEY) !== 'false' };
    } catch {
        return defaults;
    }
}

function readSettings(result) {
    if (!result?.success || typeof result.limitEnabled !== 'boolean') {
        throw new Error(result?.error || 'Could not load the staff camera settings.');
    }
    const settings = {
        active: result.active !== false,
        limitEnabled: result.limitEnabled,
        photoMode: result.photoMode === true,
    };
    try { localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(settings)); } catch { /* Server settings still apply. */ }
    return settings;
}

function readCameraData(action, sessionToken) {
    return window.electronAPI?.getStaffCameraData
        ? window.electronAPI.getStaffCameraData({ action, sessionToken })
        : getJson({ action, sessionToken }, 8000);
}

export async function getStaffCameraSettings() {
    return readSettings(await readCameraData('staffCameraRange'));
}

function adminSession() {
    const sessionToken = getAdminSession();
    if (!sessionToken) throw new Error('Sign in as admin to change staff camera settings.');
    return sessionToken;
}

export async function saveStaffCameraSetting(setting, enabled) {
    const payload = { action: 'setStaffCameraSettings', setting, enabled, sessionToken: adminSession() };
    let result;
    try {
        result = await postDirect(payload, 12000);
    } catch {
        // Some browsers cannot read the POST redirect. Verify against a fresh GET.
        await postOpaque(payload);
        for (let attempt = 0; attempt < 4; attempt += 1) {
            const settings = await getStaffCameraSettings().catch(() => null);
            if (settings?.[setting] === enabled) return settings;
            await new Promise(resolve => setTimeout(resolve, 500));
        }
        throw new Error('Save could not be confirmed. Sign in again if your session expired, then retry.');
    }
    if (result?.[setting] !== enabled) {
        throw new Error(result?.error || 'The server did not save this setting. Please retry.');
    }
    return readSettings(result);
}

export async function fetchPhotoModeUploads() {
    const result = await readCameraData('photoModeUploads', adminSession());
    if (!result?.success || !Array.isArray(result.uploads)) {
        throw new Error(result?.error || 'Could not refresh Photo Mode.');
    }
    return result.uploads;
}

export async function bookPhotoModeSite(uploadId, details) {
    const result = await postDirect({ action: 'bookStaffPhoto', uploadId, ...details, sessionToken: adminSession() }, 30000);
    if (!result?.success || !result.site?._SiteID) {
        throw new Error(result?.error || 'Booking could not be confirmed. Refresh and retry safely.');
    }
    return result;
}

export async function removePhotoModeUploads(uploadIds) {
    const ids = [...new Set(uploadIds.map(String))];
    let result;
    try {
        result = await postDirect({ action: 'removePhotoModeUploads', uploadIds: ids, sessionToken: adminSession() }, 30000);
    } catch (error) {
        // A response can be lost after the server commits the removal.
        const remaining = await fetchPhotoModeUploads();
        if (ids.some(id => remaining.some(photo => String(photo.UploadId) === id))) throw error;
        return ids;
    }
    if (!result?.success || !Array.isArray(result.removedIds) || ids.some(id => !result.removedIds.includes(id))) {
        throw new Error(result?.error || 'Photo removal could not be confirmed. Refresh and retry.');
    }
    return result.removedIds;
}
