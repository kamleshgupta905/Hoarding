import { hasGpsFix } from './staffGpsStamp';

const GPS_MAX_AGE_MS = 30000;
const REQUEST_OPTIONS = [
    { enableHighAccuracy: false, maximumAge: 15000, timeout: 0 },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 12000 },
    { enableHighAccuracy: false, maximumAge: 10000, timeout: 8000 },
];

export const STAFF_GPS_WATCH_OPTIONS = { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 };

export function staffPositionFix(position) {
    const { coords, timestamp } = position || {};
    return { latitude: coords?.latitude, longitude: coords?.longitude, accuracy: coords?.accuracy, fixedAt: timestamp };
}

export function isRecentStaffFix(fix, now = Date.now()) {
    return hasGpsFix(fix) && Number.isFinite(fix.fixedAt)
        && fix.fixedAt <= now && now - fix.fixedAt <= GPS_MAX_AGE_MS;
}

export function staffLocationIssue(error) {
    if (error?.code === 1) return 'permission';
    if (error?.code === 3) return 'timeout';
    return 'unavailable';
}

function readPosition(provider, options) {
    return new Promise(resolve => {
        try {
            provider.getCurrentPosition(
                position => {
                    const fix = staffPositionFix(position);
                    resolve(isRecentStaffFix(fix) ? { fix } : { issue: 'stale' });
                },
                error => resolve({ issue: staffLocationIssue(error) }),
                options,
            );
        } catch {
            resolve({ issue: 'unavailable' });
        }
    });
}

export async function requestStaffFix(provider) {
    if (!provider?.getCurrentPosition) return { issue: 'unsupported' };
    let result;
    for (const options of REQUEST_OPTIONS) {
        result = await readPosition(provider, options);
        if (result.fix || result.issue === 'permission') return result;
    }
    return result;
}
