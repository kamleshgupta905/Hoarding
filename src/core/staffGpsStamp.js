import { APPS_SCRIPT_URL } from '../services/secureApi';

const TILE_SIZE = 256;
const MAP_ZOOM = 16;
const MAP_SOURCE_SIZE = 224;
const DETAIL_TIMEOUT_MS = 10000;
const addressCache = new Map();
const captureDetailsCache = new Map();

export async function getStaffCaptureLocation(gps, signal, fetcher = fetch) {
    if (!hasGpsFix(gps)) return null;
    const key = `${gps.latitude.toFixed(4)},${gps.longitude.toFixed(4)}`;
    if (captureDetailsCache.has(key)) return captureDetailsCache.get(key);
    try {
        const url = new URL(APPS_SCRIPT_URL);
        url.search = new URLSearchParams({ action: 'staffCaptureLocation', latitude: gps.latitude, longitude: gps.longitude });
        const response = await fetcher(url, { signal, credentials: 'omit' });
        if (!response.ok) return null;
        const details = await response.json();
        if (!details.success || details.provider !== 'google') return null;
        if (details.address && details.mapDataUrl) {
            if (captureDetailsCache.size >= 64) captureDetailsCache.delete(captureDetailsCache.keys().next().value);
            captureDetailsCache.set(key, details);
        }
        return details;
    } catch {
        return null;
    }
}

export function hasGpsFix(gps) {
    return Number.isFinite(gps?.latitude) && Math.abs(gps.latitude) <= 90
        && Number.isFinite(gps?.longitude) && Math.abs(gps.longitude) <= 180;
}

export function getPlusCode(latitude, longitude) {
    const alphabet = '23456789CFGHJMPQRVWX';
    // Five base-20 pairs, at a precision of 1/8000 of a degree.
    let lat = Math.min(180 * 8000 - 1, Math.floor((latitude + 90) * 8000));
    let lon = Math.floor((((longitude + 180) % 360 + 360) % 360) * 8000);
    let pairs = '';
    for (let index = 0; index < 5; index++) {
        pairs = alphabet[lat % 20] + alphabet[lon % 20] + pairs;
        lat = Math.floor(lat / 20);
        lon = Math.floor(lon / 20);
    }
    return `${pairs.slice(0, 8)}+${pairs.slice(8)}`;
}

export function formatCaptureTime(capturedAt) {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata', weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(new Date(capturedAt));
    const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${date.weekday}, ${date.day} ${date.month} ${date.year}, ${date.hour}:${date.minute}:${date.second} IST (+05:30)`;
}

const uniqueParts = parts => [...new Set(parts.map(part => String(part || '').trim()).filter(Boolean))];

function getSiteCoordinates(site = {}) {
    const [latitude, longitude] = String(site['Lat-Long'] || '').split(',');
    return {
        latitude: Number.parseFloat(site.Latitude || site.Lat || site['Lat.'] || latitude),
        longitude: Number.parseFloat(site.Longitude || site.Long || site['Long.'] || longitude),
    };
}

export async function getStaffSiteAddress(site, signal, fetcher = fetch, gps) {
    const fallback = {
        title: uniqueParts([site?.City || site?.city, site?.State, site?.Country]).join(', '),
        address: uniqueParts([site?.['Site Address'] || site?.Address || site?.address,
            site?.['Location '] || site?.Location, site?.Locality || site?.Area,
            site?.PostalCode || site?.Pincode]).join(', '),
    };
    const position = hasGpsFix(gps) ? gps : getSiteCoordinates(site || {});
    if (!hasGpsFix(position)) return fallback;
    const latitude = position.latitude.toFixed(5);
    const longitude = position.longitude.toFixed(5);
    const key = `${latitude},${longitude}`;
    try {
        let details = addressCache.get(key);
        if (!details) {
            const url = new URL(import.meta.env?.VITE_STAFF_REVERSE_GEOCODE_URL || 'https://photon.komoot.io/reverse');
            url.search = new URLSearchParams({ lat: latitude, lon: longitude, limit: 1, lang: 'en' });
            const response = await fetcher(url, { signal, credentials: 'omit' });
            if (!response.ok) return fallback;
            const feature = (await response.json()).features?.[0];
            const [foundLon, foundLat] = feature?.geometry?.coordinates || [];
            // Photon may return a distant record where coverage is sparse.
            const approxMeters = 111320 * Math.hypot(foundLat - position.latitude,
                (foundLon - position.longitude) * Math.cos(position.latitude * Math.PI / 180));
            if (!(approxMeters <= 250)) return fallback;
            details = feature?.properties;
            if (!details) return fallback;
            if (addressCache.size >= 128) addressCache.delete(addressCache.keys().next().value);
            addressCache.set(key, details);
        }
        const street = details.street || (details.osm_key === 'highway' ? details.name : '');
        const address = uniqueParts([[details.housenumber, street].filter(Boolean).join(' '),
            details.locality, details.district, details.postcode]).join(', ');
        return {
            title: uniqueParts([details.city || site?.City || site?.city || details.county,
                details.state || site?.State, details.country || site?.Country]).join(', ') || fallback.title,
            address: address || fallback.address,
            sourced: true,
        };
    } catch {
        return fallback;
    }
}

export function getMapTiles(gps) {
    const bound = 2 ** MAP_ZOOM;
    const lat = Math.max(-85, Math.min(85, gps.latitude)) * Math.PI / 180;
    const left = (gps.longitude + 180) / 360 * bound * TILE_SIZE - MAP_SOURCE_SIZE / 2;
    const top = (1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * bound * TILE_SIZE - MAP_SOURCE_SIZE / 2;
    const tiles = [];
    for (let y = Math.floor(top / TILE_SIZE); y <= Math.floor((top + MAP_SOURCE_SIZE - 1) / TILE_SIZE); y++) {
        for (let x = Math.floor(left / TILE_SIZE); x <= Math.floor((left + MAP_SOURCE_SIZE - 1) / TILE_SIZE); x++) {
            const wrappedX = (x + bound) % bound;
            tiles.push({
                path: `${MAP_ZOOM}/${wrappedX}/${y}.png`,
                x: x * TILE_SIZE - left,
                y: y * TILE_SIZE - top,
            });
        }
    }
    return tiles;
}

function makeCanvas(width, height) {
    if (typeof document === 'undefined') return new OffscreenCanvas(width, height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
}

async function loadMap(gps, signal) {
    const map = makeCanvas(MAP_SOURCE_SIZE, MAP_SOURCE_SIZE);
    const ctx = map.getContext('2d');
    try {
        await Promise.all(getMapTiles(gps).map(async tile => {
            const response = await fetch(`https://tile.openstreetmap.org/${tile.path}`, {
                signal, credentials: 'omit', referrerPolicy: 'strict-origin-when-cross-origin',
            });
            // The service also returns HTTP 200 for its uncached access-denied graphic.
            if (!response.ok || !response.headers.get('cache-control')?.includes('max-age=')) throw new Error('Map tile unavailable');
            const bitmap = await createImageBitmap(await response.blob());
            try {
                ctx.drawImage(bitmap, tile.x, tile.y);
            } finally {
                bitmap.close();
            }
        }));
        return map;
    } catch {
        return null;
    }
}

function fitLine(ctx, text, width) {
    if (ctx.measureText(text).width <= width) return text;
    let end = text.length;
    while (end > 0 && ctx.measureText(`${text.slice(0, end)}…`).width > width) end--;
    return `${text.slice(0, end).trimEnd()}…`;
}

function wrapAddress(ctx, text, width) {
    const words = text.split(/\s+/);
    const lines = [];
    let line = '';
    for (const word of words) {
        const next = line ? `${line} ${word}` : word;
        if (line && ctx.measureText(next).width > width) {
            lines.push(line);
            line = word;
        } else line = next;
    }
    lines.push(line);
    return [lines[0], lines.slice(1).join(' ')].filter(Boolean).map(value => fitLine(ctx, value, width));
}

function drawMap(ctx, map, googleMap) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(12, 12, 146, 146, 9);
    ctx.clip();
    ctx.fillStyle = '#d9e7eb';
    ctx.fillRect(12, 12, 146, 146);
    if (map) ctx.drawImage(map, 12, 12, 146, 146);
    // The tip marks the exact center of the map, i.e. the camera coordinates.
    ctx.beginPath();
    ctx.moveTo(85, 85);
    ctx.bezierCurveTo(48, 50, 75, 37, 85, 37);
    ctx.bezierCurveTo(95, 37, 122, 50, 85, 85);
    ctx.closePath();
    ctx.fillStyle = '#d82e45';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(85, 54, 6, 0, 2 * Math.PI);
    ctx.fillStyle = '#fff';
    ctx.fill();
    if (googleMap) {
        ctx.restore();
        return;
    }
    ctx.fillStyle = '#f4f8fb';
    ctx.fillRect(12, 139, 146, 19);
    ctx.fillStyle = '#182b36';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(map ? '© OpenStreetMap contributors' : 'Map unavailable • GPS saved', 85, 152, 139);
    ctx.restore();
}

function drawGpsCard(ctx, width, height, gps, siteInfo, place, map, googleMap) {
    const scale = Math.min(width * (width > height ? 0.64 : 0.95) / 720, height * 0.42 / 174);
    ctx.save();
    ctx.translate(width - 733 * scale, height - 187 * scale);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(13, 29, 40, 0.94)';
    ctx.beginPath();
    ctx.roundRect(0, 0, 720, 174, 12);
    ctx.fill();
    drawMap(ctx, map, googleMap);
    const textX = 174;
    const textWidth = 532;
    ctx.fillStyle = '#65dfcf';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('HEERA ADVERTISING  /  STAFF GPS PHOTO', textX, 23);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 23px sans-serif';
    ctx.fillText(fitLine(ctx, place.title || siteInfo.city || siteInfo.location || 'Capture location', textWidth), textX, 50);
    ctx.font = '16px sans-serif';
    const address = place.address || uniqueParts([siteInfo.location, siteInfo.locality]).join(', ');
    const addressLines = wrapAddress(ctx, address ? address : `Plus Code ${getPlusCode(gps.latitude, gps.longitude)}`, textWidth);
    addressLines.forEach((line, index) => ctx.fillText(line, textX, 73 + index * 19));
    ctx.fillStyle = '#e0edf2';
    ctx.fillText(fitLine(ctx, formatCaptureTime(gps.capturedAt), textWidth), textX, 113);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px monospace';
    const accuracy = Number.isFinite(gps.accuracy) ? `  ±${Math.round(gps.accuracy)} m` : '';
    ctx.fillText(`Lat ${gps.latitude.toFixed(7)}, Long ${gps.longitude.toFixed(7)}${accuracy}`, textX, 135, textWidth);
    ctx.fillStyle = '#65dfcf';
    ctx.font = '14px sans-serif';
    const extras = uniqueParts([`Plus Code ${getPlusCode(gps.latitude, gps.longitude)}`, siteInfo.distance, siteInfo.facing]);
    ctx.fillText(fitLine(ctx, extras.join('  •  '), textWidth), textX, 155);
    if (place.provider === 'google' && !googleMap) {
        ctx.fillStyle = '#c1d5dd';
        ctx.font = '10px sans-serif';
        ctx.fillText('Address data © Google Maps', textX, 169);
    } else if (place.sourced && !map) {
        ctx.fillStyle = '#c1d5dd';
        ctx.font = '10px sans-serif';
        ctx.fillText('Address data © OpenStreetMap contributors', textX, 169);
    }
    ctx.restore();
    return { height: 187 * scale };
}

function drawTargetBrackets(ctx, width, height, cardHeight) {
    const scale = Math.max(0.65, Math.min(1.45, width / 1200));
    const w = Math.min(width * 0.52, 680 * scale);
    const h = w * 0.36;
    const x = (width - w) / 2;
    const y = Math.min(height * 0.28, Math.max(20 * scale, height - cardHeight - h - 20 * scale));
    const arm = Math.max(24, w * 0.12);
    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(3.5, scale * 4.5);
    ctx.lineCap = 'square';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = 6 * scale;
    ctx.beginPath();
    ctx.moveTo(x, y + arm);
    ctx.lineTo(x, y);
    ctx.lineTo(x + arm, y);
    ctx.moveTo(x + w, y + h - arm);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x + w - arm, y + h);
    ctx.stroke();
    ctx.restore();
}

export async function stampStaffGpsPhoto(blob, gps, siteInfo, site, quality = 0.86) {
    if (!hasGpsFix(gps)) throw new Error('GPS fix nahi mila. Location on karke photo dobara lein.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DETAIL_TIMEOUT_MS);
    let place, map;
    let googleMap = false;
    try {
        const details = await getStaffCaptureLocation(gps, controller.signal);
        place = details?.address ? details : await getStaffSiteAddress(site, controller.signal, fetch, gps);
        if (details?.mapDataUrl?.startsWith('data:image/')) {
            try {
                map = await createImageBitmap(await (await fetch(details.mapDataUrl)).blob());
                googleMap = true;
            } catch { /* Try the tile map if decoding the static map fails. */ }
        }
        if (!map && place.provider !== 'google') map = await loadMap(gps, controller.signal);
    } finally {
        clearTimeout(timer);
    }
    let photo, photoUrl, canvas;
    try {
        if (typeof document === 'undefined') {
            photo = await createImageBitmap(blob);
        } else {
            photoUrl = URL.createObjectURL(blob);
            photo = new Image();
            photo.src = photoUrl;
            await photo.decode();
        }
        canvas = makeCanvas(photo.naturalWidth || photo.width, photo.naturalHeight || photo.height);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(photo, 0, 0);
        const card = drawGpsCard(ctx, canvas.width, canvas.height, gps, siteInfo, place, map, googleMap);
        drawTargetBrackets(ctx, canvas.width, canvas.height, card.height);
        if (canvas.convertToBlob) return await canvas.convertToBlob({ type: 'image/jpeg', quality });
        return await new Promise((resolve, reject) => {
            canvas.toBlob(stamped => stamped ? resolve(stamped) : reject(new Error('GPS stamp save nahi hua. Photo dobara lein.')), 'image/jpeg', quality);
        });
    } finally {
        map?.close?.();
        photo?.close?.();
        if (photoUrl) URL.revokeObjectURL(photoUrl);
        if (canvas) canvas.width = canvas.height = 0;
    }
}
