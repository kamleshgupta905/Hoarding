import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, Check, MapPin, RotateCw, Smartphone } from 'lucide-react';
import { fetchHoardings, uploadStaffPhoto } from '../services/dataService';
import { ensureUprightBlob } from '../core/imageOrientation';
import { createOperationId } from '../core/hoardingSchema';
import { hasGpsFix, stampStaffGpsPhoto } from '../core/staffGpsStamp';
import { isRecentStaffFix, requestStaffFix, STAFF_GPS_WATCH_OPTIONS, staffLocationIssue, staffPositionFix } from '../core/staffLocation';
import { getStaffLocationProvider } from '../core/staffLocationProvider';
import { getCachedStaffCameraSettings, getStaffCameraSettings, STAFF_CAMERA_REFRESH_MS, STAFF_CAPTURE_RADIUS_METERS } from '../services/staffCameraSettings';
import { blobToDataUrl, countPendingStaffPhotos, enqueueStaffPhoto, getPendingStaffPhotos, migrateLegacyStaffQueue, removePendingStaffPhoto, retryStaffPhotoUpload } from '../services/staffQueue';
import './StaffUpload.css';

const MAX_IMAGE_WIDTH = 1440;
const LANDSCAPE = '(orientation: landscape)';
const ROTATE_MESSAGE = 'Photo lene ke liye phone aada karein.';
const GPS_LABELS = {
    permission: 'Location permission',
    timeout: 'GPS signal weak',
    unavailable: 'GPS fix nahi mila',
    stale: 'Naya GPS fix chahiye',
    unsupported: 'GPS unavailable',
    disabled: 'Phone ki Location band hai',
    playServices: 'Location service unavailable',
};
const GPS_MESSAGES = {
    permission: 'App info → Permissions → Location → Allow only while using the app. Precise location ON rakhein.',
    timeout: 'GPS signal milne mein samay lag raha hai. Khuli jagah par jaakar phir try karein.',
    unavailable: 'GPS fix nahi mila. Location Accuracy check karein, ya khuli jagah se try karein.',
    stale: 'Naya GPS fix nahi mila. Khuli jagah par jaakar phir try karein.',
    unsupported: 'Is browser mein GPS available nahi hai. Staff Camera app ya Chrome mein kholein.',
    disabled: 'Phone ki Location aur Google Location Accuracy ON karein, phir GPS button dabayein.',
    playServices: 'Google Play services update aur Google Location Accuracy ON karke phir try karein.',
};
const needsRotation = () => !window.matchMedia(LANDSCAPE).matches;
const isDesktop = () => !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)
    && navigator.maxTouchPoints < 2
    && Math.min(window.innerWidth, window.innerHeight) > 500;

function nearestSite(gps, sites) {
    const rad = Math.PI / 180;
    let nearest = null;
    for (const site of sites) {
        const [lat, lng] = String(site['Lat-Long'] || '').split(',');
        const latitude = parseFloat(site.Latitude || site.Lat || site['Lat.'] || lat);
        const longitude = parseFloat(site.Longitude || site.Long || site['Long.'] || lng);
        if (!hasGpsFix({ latitude, longitude })) continue;
        const a = Math.sin((latitude - gps.latitude) * rad / 2) ** 2
            + Math.cos(gps.latitude * rad) * Math.cos(latitude * rad) * Math.sin((longitude - gps.longitude) * rad / 2) ** 2;
        const distance = 12742000 * Math.asin(Math.min(1, Math.sqrt(a)));
        if (!nearest || distance < nearest.distance) nearest = { site, distance };
    }
    return nearest;
}

const hasVideoFrame = video => video?.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;

function snapshot(video) {
    const width = video.videoWidth;
    // Some WebViews still expose a tall video frame with the phone held sideways.
    const cropHeight = width <= video.videoHeight
        ? Math.round(width / Math.max(4 / 3, video.clientWidth / Math.max(1, video.clientHeight)))
        : video.videoHeight;
    const scale = Math.min(1, MAX_IMAGE_WIDTH / width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(cropHeight * scale);
    canvas.getContext('2d').drawImage(video, 0, Math.floor((video.videoHeight - cropHeight) / 2),
        width, cropHeight, 0, 0, canvas.width, canvas.height);
    return new Promise((resolve, reject) => canvas.toBlob(
        blob => blob ? resolve(blob) : reject(new Error('Photo save nahi hui. Dobara try karein.')), 'image/jpeg', 0.8,
    ));
}

async function normalizeNativePhoto(file) {
    const blob = await ensureUprightBlob(file, MAX_IMAGE_WIDTH, 0.82);
    const url = URL.createObjectURL(blob);
    try {
        const image = new Image();
        await new Promise((resolve, reject) => {
            image.onload = resolve;
            image.onerror = () => reject(new Error('Photo open nahi hui. Dobara lein.'));
            image.src = url;
        });
        if (image.naturalWidth <= image.naturalHeight) throw new Error(ROTATE_MESSAGE);
        return blob;
    } finally {
        URL.revokeObjectURL(url);
    }
}

async function matchDailyCapture(image, sites, item) {
    if (!item.dailyAutoMatch || !Array.isArray(sites) || !sites.length
        || !Number.isFinite(item.accuracy) || item.accuracy < 0 || item.accuracy > 50) return null;
    let timeout;
    try {
        return await Promise.race([
            import('../services/dailyFacingVerification').then(({ matchStaffDailyPhoto }) =>
                matchStaffDailyPhoto(image, sites, item, STAFF_CAPTURE_RADIUS_METERS)),
            new Promise(resolve => { timeout = setTimeout(() => resolve(null), 30000); }),
        ]);
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

function useStaffSync(settings, online, sites) {
    const [pending, setPending] = useState(0);
    const [syncing, setSyncing] = useState(false);
    const [failed, setFailed] = useState(false);
    const running = useRef(false);
    const requested = useRef(false);
    const onlineRef = useRef(online);

    const sync = useCallback(async () => {
        requested.current = true;
        if (running.current || !navigator.onLine || !settings.current.active) return;
        running.current = true;
        setSyncing(true);
        setFailed(false);
        const attempted = new Set();
        let hasFailure = false;
        try {
            do {
                requested.current = false;
                const batch = await getPendingStaffPhotos(2, item => !attempted.has(item.id)
                    && (item.captureMode !== 'photo' || settings.current.photoMode));
                if (!batch.length) {
                    if (!requested.current) break;
                    continue;
                }
                requested.current = true;
                const results = await Promise.allSettled(batch.map(async item => {
                    attempted.add(item.id);
                    const { stamp, id, dailyMatch, ...saved } = item;
                    const { blob: rawBlob, ...details } = saved;
                    let blob = rawBlob;
                    if (stamp) {
                        blob = await stampStaffGpsPhoto(blob, item, stamp.siteInfo, stamp.site);
                        await enqueueStaffPhoto({ ...item, blob, stamp: undefined });
                    }
                    const fileData = await blobToDataUrl(blob);
                    const match = dailyMatch === undefined
                        ? await matchDailyCapture(fileData, sites.current, item) : dailyMatch;
                    if (item.dailyAutoMatch && dailyMatch === undefined) {
                        await enqueueStaffPhoto({ ...item, blob, stamp: undefined, dailyMatch: match });
                    }
                    const payload = {
                        ...details, dailyMatch: match, clientUploadId: id, fileData, mimeType: 'image/jpeg',
                        captureMode: details.captureMode || 'review', orientationNormalized: true, status: 'REVIEW_REQUIRED',
                    };
                    const completed = await retryStaffPhotoUpload(() => uploadStaffPhoto(payload), () =>
                        navigator.onLine && settings.current.active && (payload.captureMode !== 'photo' || settings.current.photoMode));
                    if (!completed) return;
                    await removePendingStaffPhoto(id);
                }));
                setPending(await countPendingStaffPhotos());
                hasFailure ||= results.some(result => result.status === 'rejected');
            } while (requested.current && navigator.onLine && settings.current.active);
        } catch {
            hasFailure = true;
        } finally {
            running.current = false;
            setSyncing(false);
            setFailed(hasFailure);
        }
    }, [settings, sites]);

    useEffect(() => {
        migrateLegacyStaffQueue().then(countPendingStaffPhotos).then(count => {
            setPending(count);
            if (count > 0 && onlineRef.current) sync();
        }).catch(() => setFailed(true));
    }, [sync]);

    useEffect(() => {
        onlineRef.current = online;
        if (online) sync();
    }, [online, sync]);

    const save = async item => {
        await enqueueStaffPhoto(item);
        countPendingStaffPhotos().then(setPending).catch(() => setFailed(true));
        sync();
    };
    return { pending, syncing, failed, save, sync };
}

export default function StaffUpload() {
    const [landscape, setLandscape] = useState(() => !needsRotation());
    const [online, setOnline] = useState(() => navigator.onLine);
    const [settings, setSettings] = useState(getCachedStaffCameraSettings);
    const [settingsReady, setSettingsReady] = useState(() => !navigator.onLine);
    const [gps, setGps] = useState(null);
    const [gpsIssue, setGpsIssue] = useState(null);
    const [portraitFrame, setPortraitFrame] = useState(false);
    const [cameraError, setCameraError] = useState(false);
    const [notice, setNotice] = useState('');
    const [preview, setPreview] = useState(null);
    const [taking, setTaking] = useState(false);
    const [flash, setFlash] = useState(0);
    const settingsRef = useRef(settings);
    const gpsRef = useRef(null);
    const gpsRequest = useRef(null);
    const gpsIssueRef = useRef(null);
    const sites = useRef(null);
    const video = useRef(null);
    const nativeCamera = useRef(null);
    const stream = useRef(null);
    const opening = useRef(null);
    const captureLock = useRef(false);
    const noticeTimer = useRef(null);
    const desktop = isDesktop();
    const { pending, syncing, failed, save, sync } = useStaffSync(settingsRef, online && settingsReady && !desktop, sites);
    const cameraEnabled = settingsReady && settings.active && !desktop;

    useEffect(() => {
        const media = window.matchMedia(LANDSCAPE);
        const update = () => setLandscape(media.matches);
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        try {
            const cached = JSON.parse(localStorage.getItem('hoardings_cache') || 'null');
            if (Array.isArray(cached) && cached.length) sites.current = cached;
        } catch { /* Reload the inventory below. */ }
        let mounted = true;
        fetchHoardings().then(result => {
            if (mounted && Array.isArray(result)) sites.current = result.length ? result : sites.current;
        }).catch(() => {});
        return () => { mounted = false; };
    }, []);

    useEffect(() => {
        let mounted = true;
        let refreshing = false;
        const refresh = async () => {
            setOnline(navigator.onLine);
            if (refreshing || document.hidden) return;
            if (!navigator.onLine) {
                setSettingsReady(true);
                return;
            }
            refreshing = true;
            try {
                const latest = await getStaffCameraSettings();
                if (mounted) {
                    settingsRef.current = latest;
                    setSettings(latest);
                }
            } catch { /* Keep the last setting. The server also checks each upload. */ }
            finally {
                if (mounted) setSettingsReady(true);
                refreshing = false;
            }
        };
        refresh();
        const timer = window.setInterval(refresh, STAFF_CAMERA_REFRESH_MS);
        window.addEventListener('focus', refresh);
        window.addEventListener('online', refresh);
        window.addEventListener('offline', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            mounted = false;
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
            window.removeEventListener('online', refresh);
            window.removeEventListener('offline', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);

    useEffect(() => {
        if (settingsReady && settings.active && !desktop) sync();
    }, [desktop, settingsReady, settings.active, settings.photoMode, sync]);

    const reportGpsIssue = useCallback(issue => {
        gpsIssueRef.current = issue;
        setGpsIssue(issue);
    }, []);

    const rememberPosition = useCallback(fix => {
        if (!isRecentStaffFix(fix)) return false;
        if (!gpsRef.current || fix.fixedAt > gpsRef.current.fixedAt) {
            gpsRef.current = fix;
            setGps(fix);
        }
        reportGpsIssue(null);
        return true;
    }, [reportGpsIssue]);

    const requestGps = useCallback(() => {
        if (gpsRequest.current) return gpsRequest.current;
        reportGpsIssue(null);
        const request = requestStaffFix(getStaffLocationProvider())
            .then(({ fix, issue }) => {
                if (rememberPosition(fix) || isRecentStaffFix(gpsRef.current)) return gpsRef.current;
                reportGpsIssue(issue);
                return null;
            })
            .finally(() => { gpsRequest.current = null; });
        gpsRequest.current = request;
        return request;
    }, [rememberPosition, reportGpsIssue]);

    useEffect(() => {
        if (!cameraEnabled) return;
        const refresh = () => { if (!document.hidden) requestGps(); };
        refresh();
        const timer = window.setInterval(() => {
            if (gpsIssueRef.current !== 'permission' && !isRecentStaffFix(gpsRef.current)) refresh();
        }, 10000);
        window.addEventListener('focus', refresh);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener('focus', refresh);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [cameraEnabled, requestGps]);

    useEffect(() => {
        const provider = getStaffLocationProvider();
        if (!cameraEnabled || !provider?.watchPosition) return;
        let watchId;
        const clearWatch = () => {
            if (watchId === undefined) return;
            provider.clearWatch(watchId);
            watchId = undefined;
        };
        const setWatch = () => {
            if (document.hidden) {
                clearWatch();
            } else if (watchId === undefined && gpsIssueRef.current !== 'permission') {
                try {
                    watchId = provider.watchPosition(
                        position => rememberPosition(staffPositionFix(position)),
                        error => {
                            const issue = staffLocationIssue(error);
                            if (issue === 'permission') {
                                clearWatch();
                                gpsRef.current = null;
                                setGps(null);
                            }
                            if (!isRecentStaffFix(gpsRef.current)) reportGpsIssue(issue);
                        },
                        STAFF_GPS_WATCH_OPTIONS,
                    );
                } catch {
                    // Periodic location requests can still work without a watcher.
                }
            }
        };
        setWatch();
        document.addEventListener('visibilitychange', setWatch);
        return () => {
            clearWatch();
            document.removeEventListener('visibilitychange', setWatch);
        };
    }, [cameraEnabled, rememberPosition, reportGpsIssue]);

    const openCamera = useCallback(async () => {
        if (opening.current || !video.current || !settingsRef.current.active) return;
        setCameraError(false);
        const request = {};
        opening.current = request;
        try {
            const media = navigator.mediaDevices;
            if (!media?.getUserMedia) throw new Error('Live camera unavailable.');
            let next;
            try {
                next = await media.getUserMedia({
                    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
                    audio: false,
                });
            } catch (error) {
                if (!['OverconstrainedError', 'NotReadableError', 'NotFoundError'].includes(error.name)) throw error;
                next = await media.getUserMedia({ video: true, audio: false });
            }
            if (opening.current !== request || !video.current || !settingsRef.current.active) {
                next.getTracks().forEach(track => track.stop());
                return;
            }
            stream.current?.getTracks().forEach(track => track.stop());
            stream.current = next;
            video.current.srcObject = next;
            await video.current.play();
        } catch {
            if (opening.current === request) setCameraError(true);
        } finally {
            if (opening.current === request) opening.current = null;
        }
    }, []);

    useEffect(() => {
        if (!cameraEnabled) return;
        openCamera();
        return () => {
            opening.current = null;
            stream.current?.getTracks().forEach(track => track.stop());
            stream.current = null;
            setPortraitFrame(false);
        };
    }, [cameraEnabled, openCamera]);

    useEffect(() => () => {
        if (preview) URL.revokeObjectURL(preview);
    }, [preview]);

    useEffect(() => () => window.clearTimeout(noticeTimer.current), []);

    const showNotice = text => {
        setNotice(text);
        window.clearTimeout(noticeTimer.current);
        noticeTimer.current = window.setTimeout(() => setNotice(''), 4300);
    };

    const capture = async file => {
        if (!settingsRef.current.active || captureLock.current) return;
        if (!file && needsRotation()) {
            showNotice(ROTATE_MESSAGE);
            return;
        }
        if (!file && !hasVideoFrame(video.current)) {
            nativeCamera.current?.click();
            return;
        }
        captureLock.current = true;
        setTaking(true);
        const capturedAt = new Date(file?.lastModified || Date.now()).toISOString();
        try {
            // Save the frame from this tap while GPS obtains a fix in parallel.
            const [blob, fix] = await Promise.all([
                file ? normalizeNativePhoto(file) : snapshot(video.current),
                isRecentStaffFix(gpsRef.current) ? gpsRef.current : requestGps(),
            ]);
            if (!isRecentStaffFix(fix)) {
                showNotice(GPS_MESSAGES[gpsIssueRef.current] || GPS_MESSAGES.unavailable);
                return;
            }
            const current = settingsRef.current;
            if (!current.active) return;
            const nearest = current.photoMode ? null : nearestSite(fix, sites.current || []);
            const withinRange = nearest && nearest.distance <= STAFF_CAPTURE_RADIUS_METERS;
            if (current.limitEnabled && !current.photoMode && !withinRange) {
                showNotice(sites.current ? 'Registered site ke 300 m ke andar jaakar photo lein.' : 'Site list load ho rahi hai. Phir se try karein.');
                return;
            }
            const site = withinRange ? nearest.site : null;
            const distance = nearest ? (site ? 'Site distance ' : 'Nearest site ') + Math.round(nearest.distance) + ' m' : '';
            const matchedSite = site?.Location || site?.['Location '] || site?.['Locality Site Location'] || '';
            const siteFacing = site?.Facing || site?.['Traffic View'] || '';
            const item = {
                id: createOperationId(), blob, capturedAt, latitude: fix.latitude, longitude: fix.longitude, accuracy: fix.accuracy,
                captureMode: current.photoMode ? 'photo' : 'review',
                dailyAutoMatch: Boolean(!current.photoMode && withinRange),
                aiDecision: current.photoMode ? 'PHOTO_MODE' : withinRange ? 'STAFF_GPS_REVIEW' : 'STAFF_OUTSIDE_300M_REVIEW',
                distance, matchedSite, siteFacing,
                sl: String(site?.SL || site?.['S. No.'] || ''),
                siteId: String(site?._SiteID || site?.UniqueID || ''),
                stamp: {
                    site, siteInfo: {
                        city: site?.City, location: matchedSite, locality: site?.Locality || site?.Area,
                        distance, facing: siteFacing ? 'Site facing ' + siteFacing : '',
                    },
                },
            };
            await save(item);
            setPreview(URL.createObjectURL(blob));
            setFlash(value => value + 1);
        } catch (error) {
            showNotice(error.message || 'Photo save nahi hui. Dobara try karein.');
        } finally {
            captureLock.current = false;
            setTaking(false);
        }
    };

    if (desktop || !settingsReady || !settings.active) {
        return (
            <main className="staff-camera-shell camera-unavailable">
                <Camera size={34} />
                <h1>{desktop ? 'Staff Camera phone par kholein' : settingsReady ? 'Staff Camera band hai' : 'Camera khul raha hai…'}</h1>
                {!desktop && settingsReady && <p>Admin camera chalu karenge to yahan apne aap khul jayega.</p>}
            </main>
        );
    }

    const gpsReady = isRecentStaffFix(gps);
    const checkLocation = () => {
        requestGps().then(fix => {
            if (!fix) showNotice(GPS_MESSAGES[gpsIssueRef.current] || GPS_MESSAGES.unavailable);
        });
    };
    return (
        <main className="staff-camera-shell" aria-label="Staff Camera">
            <video ref={video} className={'camera-viewfinder' + (portraitFrame ? ' camera-viewfinder-crop' : '')}
                playsInline muted autoPlay onResize={({ currentTarget }) => {
                    setPortraitFrame(currentTarget.videoWidth <= currentTarget.videoHeight);
                }} />
            <input ref={nativeCamera} type="file" hidden accept="image/*" capture="environment" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) capture(file);
            }} />
            {flash > 0 && <div aria-hidden="true" className="camera-flash" key={flash} />}
            {!landscape ? (
                <div className="camera-rotate" role="status">
                    <div className="camera-rotate-icon" aria-hidden="true"><Smartphone size={52} /><RotateCw size={28} /></div>
                    <h1>Photo lene ke liye phone aada karein</h1>
                    <p className="camera-rotation-hint">Screen na ghoome to phone ka Auto-rotate on karein.</p>
                </div>
            ) : (
                <>
                    <div className="camera-status">
                        <button type="button" className="camera-pill" onClick={checkLocation} aria-label={gpsReady ? 'Refresh GPS' : 'Check GPS'}>
                            <MapPin size={15} /> {gpsReady ? 'GPS ready' : (GPS_LABELS[gpsIssue] || 'GPS dhoondh raha hai')}
                        </button>
                        {settings.photoMode && <span className="camera-pill">Photo Mode</span>}
                        {!online && pending === 0 && <span className="camera-pill">Offline</span>}
                        {pending > 0 && (
                            <button type="button" className="camera-pill" onClick={sync} disabled={!online || syncing}>
                                {!online ? pending + ' saved offline' : syncing ? pending + ' syncing' : failed ? 'Retry sync (' + pending + ')' : pending + ' saved'}
                            </button>
                        )}
                    </div>
                    {cameraError && <div className="camera-access">
                        <p>Live camera kholne ke liye camera permission allow karein. Shutter se phone camera bhi khol sakte hain.</p>
                        <button type="button" onClick={openCamera}>Retry live camera</button>
                    </div>}
                    <div className="camera-controls">
                        {preview ? <img src={preview} alt="Latest capture" /> : <span className="camera-thumb-empty" />}
                        <button type="button" className="staff-shutter" aria-label="Capture site photo"
                            onClick={() => capture()} disabled={taking}>
                            <span />
                        </button>
                        {preview && !pending ? <Check className="camera-synced" aria-label="Photos synced" size={22} /> : <span />}
                    </div>
                    {notice && <p className="camera-notice" role="alert">{notice}</p>}
                </>
            )}
        </main>
    );
}
