import { APPS_SCRIPT_URL, getAdminSession, postDirect } from './secureApi';

export const STAFF_CAPTURE_RADIUS_METERS = 300;
const CACHE_KEY = 'adh_staff_camera_limit_300m';

export function getCachedStaffCameraRange() {
    try {
        return localStorage.getItem(CACHE_KEY) !== 'false';
    } catch {
        return true;
    }
}

function cacheRange(limitEnabled) {
    try { localStorage.setItem(CACHE_KEY, String(limitEnabled)); } catch { /* The server setting still applies. */ }
}

export async function getStaffCameraRange() {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    try {
        const url = new URL(APPS_SCRIPT_URL);
        url.search = new URLSearchParams({ action: 'staffCameraRange', _t: String(Date.now()) });
        const response = await fetch(url, { signal: controller.signal, credentials: 'omit', cache: 'no-store' });
        if (!response.ok) throw new Error('Could not load the staff camera setting.');
        const result = await response.json();
        if (!result.success || typeof result.limitEnabled !== 'boolean') throw new Error('Could not load the staff camera setting.');
        cacheRange(result.limitEnabled);
        return result.limitEnabled;
    } finally {
        clearTimeout(timeout);
    }
}

export async function saveStaffCameraRange(limitEnabled) {
    const sessionToken = getAdminSession();
    if (!sessionToken) throw new Error('Sign in as admin to change the staff camera setting.');
    const response = await postDirect({ action: 'setStaffCameraRange', limitEnabled, sessionToken }, 12000);
    if (!response?.success || response.limitEnabled !== limitEnabled) {
        throw new Error(response?.error || 'Could not save the staff camera setting.');
    }
    cacheRange(limitEnabled);
    return limitEnabled;
}
