import Papa from 'papaparse';
import { postStaffPhoto } from './secureApi';
import { GOOGLE_SHEET_URL, SHEET_ID, SHEET_NAME } from './inventorySource';
import { hasGpsFix } from '../core/staffGpsStamp';

const CACHE = 'adh_staff_sites_v1';

// Only the location, stamp and reference fields are needed on staff phones.
// Never write this subset over the desktop's full inventory cache.
export function staffSites(rows) {
    const sites = [];
    for (const row of rows) {
        if (!row || row._DeletedAt || /^(grand )?total$/i.test(row.City?.trim())) continue;
        const coords = String(row['Lat-Long'] || row['Lat Long (Concatenated)'] || row.Coordinates || '').trim().split(/[,/\s|]+/);
        const lat = parseFloat(row.Latitude === 0 ? 0 : row.Latitude || row['Lat.'] || row.Lat || row.lat || coords[0]);
        const lng = parseFloat(row.Longitude === 0 ? 0 : row.Longitude || row['Long.'] || row.Long || row.lng || coords[1]);
        if (!hasGpsFix({ latitude: lat, longitude: lng })) continue;
        const location = String(row.Location || row['Location '] || row['Locality Site Location'] || row['Site Name'] || '').trim();
        if (!location && !row.Locality && !row.Area) continue;
        sites.push({
            _SiteID: row._SiteID || row.UniqueID || row['Unique ID'] || row.ID || '',
            SL: row.SL || row['S. No.'] || row['SL NO'] || row['S.No'] || row['S.No.'] || row.sl,
            Latitude: lat, Longitude: lng, 'Lat-Long': lat + ', ' + lng,
            City: row.City || row.city, State: row.State, Country: row.Country,
            Location: location, 'Locality Site Location': location, 'Location ': location,
            Locality: row.Locality || row.Area, Address: row['Site Address'] || row.Address || row.address,
            PostalCode: row.PostalCode || row.Pincode, Facing: row.Facing || row['Traffic View'] || row.facing,
            'Traffic From': row['Traffic From'], 'Traffic To': row['Traffic To'],
            Media: row.Media || row['Type of Site (Unipole/Billboard)'] || row['Type of Site (Unipole/ Billboard)'] || row.Type,
            Visual_Landmarks: row.Visual_Landmarks || row['Visual Landmarks'] || row.Structure_Notes || row['Structure Notes'],
            ImageURL: row.ImageURL || row['Image URL'] || row['Site Photo'] || row['IMAGE 1'] || row.Picture,
            ReferenceImages: row.ReferenceImages,
        });
    }
    return sites;
}

export function cachedStaffSites() {
    try {
        const rows = JSON.parse(localStorage.getItem(CACHE) ?? localStorage.getItem('hoardings_cache') ?? 'null');
        return Array.isArray(rows) ? staffSites(rows) : null;
    } catch { return null; }
}

export async function fetchStaffSites(signal) {
    const fallback = 'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/export?format=csv&sheet=' + SHEET_NAME;
    for (const url of [GOOGLE_SHEET_URL, fallback]) {
        if (signal.aborted) break;
        const controller = new AbortController();
        const abort = () => controller.abort();
        signal.addEventListener('abort', abort);
        const timeout = setTimeout(abort, 12000);
        try {
            const response = await fetch(url + '&_t=' + Date.now(), { credentials: 'omit', signal: controller.signal });
            if (!response.ok) continue;
            const { data, meta, errors } = Papa.parse(await response.text(), { header: true, skipEmptyLines: true });
            if (signal.aborted || !meta.fields?.some(h => /location/i.test(h))
                || errors.some(e => e.type === 'Quotes')) continue;
            const sites = staffSites(data);
            try { localStorage.setItem(CACHE, JSON.stringify(sites)); } catch { /* Memory still works. */ }
            return sites;
        } catch { /* Try the export endpoint or keep the last offline list. */ }
        finally {
            clearTimeout(timeout);
            signal.removeEventListener('abort', abort);
        }
    }
    return null;
}

export const uploadStaffPhoto = async (payload) => {
    const result = await postStaffPhoto(payload);
    if (!result?.success) {
        throw Object.assign(new Error(result?.error || 'Photo upload was not confirmed.'), { retryable: result?.retryable !== false });
    }
    return result;
};
