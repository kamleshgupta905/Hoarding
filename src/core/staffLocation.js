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
    if ([1, 'OS-PLUG-GLOC-0003', 'OS-PLUG-GLOC-0008'].includes(error?.code)) return 'permission';
    if ([3, 'OS-PLUG-GLOC-0010'].includes(error?.code)) return 'timeout';
    if (['OS-PLUG-GLOC-0007', 'OS-PLUG-GLOC-0009', 'OS-PLUG-GLOC-0016'].includes(error?.code)) return 'disabled';
    if (['OS-PLUG-GLOC-0014', 'OS-PLUG-GLOC-0015'].includes(error?.code)) return 'playServices';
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
        if (result.fix || ['permission', 'disabled', 'playServices'].includes(result.issue)) return result;
    }
    return result;
}
