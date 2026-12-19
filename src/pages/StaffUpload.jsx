import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, CloudCheck, CloudOff, LocateFixed, RefreshCw, RotateCw, Smartphone } from 'lucide-react';
import { cachedStaffSites, fetchStaffSites, uploadStaffPhoto } from '../services/staffInventory';
import { ensureUprightBlob } from '../core/imageOrientation';
import { createOperationId } from '../core/hoardingSchema';
import { locateOfflineBoard, photoQuality, prepareStaffPhoto } from '../core/staffPhoto';
import { recordIssue } from '../services/issueMonitor';
import { isRecentStaffFix, requestStaffFix, STAFF_GPS_WATCH_OPTIONS, staffLocationIssue, staffPositionFix } from '../core/staffLocation';
import { getStaffLocationProvider } from '../core/staffLocationProvider';
import { getCachedStaffCameraSettings, getStaffCameraSettings, STAFF_CAMERA_REFRESH_MS, STAFF_CAPTURE_RADIUS_METERS } from '../services/staffCameraSettings';
import { blobToDataUrl, cacheStaffPhotoTarget, countPendingStaffPhotos, enqueueStaffPhoto, getPendingStaffPhotos, migrateLegacyStaffQueue, removePendingStaffPhoto, retryStaffPhotoUpload } from '../services/staffQueue';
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
        const { Latitude: latitude, Longitude: longitude } = site;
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
            new Promise(resolve => { timeout = setTimeout(() => { recordIssue('match'); resolve(null); }, 30000); }),
        ]);
    } catch {
        recordIssue('match');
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
                const quality = photoQuality();
                const batch = await getPendingStaffPhotos(quality < 0.86 ? 1 : 2, item => !attempted.has(item.id)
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
                        blob = await prepareStaffPhoto(item, quality);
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
            if (hasFailure && navigator.onLine) recordIssue('sync');
        }
    }, [settings, sites]);

    useEffect(() => {
        let mounted = true;
        migrateLegacyStaffQueue().then(countPendingStaffPhotos).then(count => {
            if (!mounted) return;
            setPending(count);
            if (count > 0 && online) sync();
        }).catch(() => { setFailed(true); recordIssue('save'); });
        return () => { mounted = false; };
    }, [online, sync]);

    const save = async item => {
        await enqueueStaffPhoto(item);
        if (!navigator.onLine) {
            locateOfflineBoard(item.blob)
                .then(target => cacheStaffPhotoTarget(item.id, target))
                .catch(() => { /* Sync will retry detection from the saved frame. */ });
        }
        setPending(await countPendingStaffPhotos().catch(() => 1));
        sync();
    };
    return { pending, syncing, failed, save, sync };
}

export default function StaffUpload() {
    const [landscape, setLandscape] = useState(() => !needsRotation());
    const [online, setOnline] = useState(() => navigator.onLine);
    const [settings, setSettings] = useState(getCachedStaffCameraSettings);
    const [settingsReady, setSettingsReady] = useState(() => !navigator.onLine);
    const [gpsAccuracy, setGpsAccuracy] = useState(null);
    const [gpsIssue, setGpsIssue] = useState(null);
    const [portraitFrame, setPortraitFrame] = useState(false);
    const [cameraError, setCameraError] = useState(false);
    const [live, setLive] = useState(false);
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
    const cameraEnabled = settingsReady && settings.active && !desktop;
    const { pending, syncing, failed, save, sync } = useStaffSync(settingsRef, online && cameraEnabled, sites);

    useEffect(() => {
        const media = window.matchMedia(LANDSCAPE);
        const update = () => setLandscape(media.matches);
        media.addEventListener('change', update);
        return () => media.removeEventListener('change', update);
    }, []);

    useEffect(() => {
        if (desktop) return;
        sites.current ??= cachedStaffSites();
        if (!online || !settings.active) return;
        const controller = new AbortController();
        let loading = false;
        let lastRefresh = 0;
        const refresh = async () => {
            if (loading || document.hidden || Date.now() - lastRefresh < 30000) return;
            loading = true;
            const next = await fetchStaffSites(controller.signal);
            if (!next && !controller.signal.aborted && navigator.onLine) recordIssue('sites');
            if (next && !controller.signal.aborted) {
                sites.current = next;
                lastRefresh = Date.now();
            }
            loading = false;
        };
        refresh();
        const timer = window.setInterval(refresh, 60000);
        document.addEventListener('visibilitychange', refresh);
        return () => {
            controller.abort();
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, [desktop, online, settings.active]);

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
                    setSettings(previous => previous.active === latest.active
                        && previous.limitEnabled === latest.limitEnabled
                        && previous.photoMode === latest.photoMode ? previous : latest);
                }
            } catch { if (navigator.onLine) recordIssue('settings'); }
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
        if (cameraEnabled && settings.photoMode && online) sync();
    }, [cameraEnabled, online, settings.photoMode, sync]);

    const reportGpsIssue = useCallback(issue => {
        gpsIssueRef.current = issue;
        setGpsIssue(issue);
    }, []);

    const rememberPosition = useCallback(fix => {
        if (!isRecentStaffFix(fix)) return false;
        if (!gpsRef.current || fix.fixedAt > gpsRef.current.fixedAt) {
            gpsRef.current = fix;
            setGpsAccuracy(Number.isFinite(fix.accuracy) ? Math.ceil(fix.accuracy) : 0);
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
            if (!isRecentStaffFix(gpsRef.current)) {
                setGpsAccuracy(null);
                if (gpsIssueRef.current !== 'permission') refresh();
            }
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
                                setGpsAccuracy(null);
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
        if (opening.current || !video.current || !settingsRef.current.active || document.hidden) return;
        setCameraError(false);
        setLive(false);
        const request = {};
        opening.current = request;
        try {
            const media = navigator.mediaDevices;
            if (!media?.getUserMedia) throw new Error('Live camera unavailable.');
            let next;
            try {
                next = await media.getUserMedia({
                    video: { facingMode: { ideal: 'environment' }, width: { ideal: MAX_IMAGE_WIDTH },
                        height: { ideal: 810 }, frameRate: { ideal: 30 } },
                    audio: false,
                });
            } catch (error) {
                if (!['OverconstrainedError', 'NotReadableError', 'NotFoundError'].includes(error.name)) throw error;
                next = await media.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
            }
            if (opening.current !== request || !video.current || !settingsRef.current.active) {
                next.getTracks().forEach(track => track.stop());
                return;
            }
            stream.current?.getTracks().forEach(track => track.stop());
            stream.current = next;
            next.getVideoTracks()[0]?.addEventListener('ended', () => {
                if (stream.current === next) {
                    recordIssue('camera');
                    setLive(false);
                    setCameraError(true);
                }
            }, { once: true });
            video.current.srcObject = next;
            await video.current.play();
        } catch {
            if (opening.current === request) {
                recordIssue('camera');
                stream.current?.getTracks().forEach(track => track.stop());
                stream.current = null;
                setCameraError(true);
            }
        } finally {
            if (opening.current === request) opening.current = null;
        }
    }, []);

    useEffect(() => {
        if (!cameraEnabled) return;
        const stop = () => {
            opening.current = null;
            stream.current?.getTracks().forEach(track => track.stop());
            stream.current = null;
            setLive(false);
            setPortraitFrame(false);
        };
        const onVisibility = () => document.hidden ? stop() : openCamera();
        openCamera();
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            document.removeEventListener('visibilitychange', onVisibility);
            stop();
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
        if (!file && (cameraError || !hasVideoFrame(video.current))) {
            if (cameraError) nativeCamera.current?.click();
            return;
        }
        captureLock.current = true;
        setTaking(true);
        setNotice('');
        const capturedAt = new Date(file?.lastModified || Date.now()).toISOString();
        try {
            // Save the frame from this tap while GPS obtains a fix in parallel.
            const [blob, fix] = await Promise.all([
                file ? normalizeNativePhoto(file) : snapshot(video.current),
                isRecentStaffFix(gpsRef.current) ? gpsRef.current : requestGps(),
            ]);
            if (!isRecentStaffFix(fix)) {
                recordIssue('gps');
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
            if (error.message !== ROTATE_MESSAGE) recordIssue('save');
            showNotice(error.message || 'Photo save nahi hui. Dobara try karein.');
        } finally {
            captureLock.current = false;
            setTaking(false);
        }
    };

    if (desktop || !settingsReady || !settings.active) {
        return (
            <main className="staff-camera-shell camera-unavailable">
                {settingsReady && !desktop ? <CameraOff size={34} /> : <Camera size={34} />}
                <h1>{desktop ? 'Staff Camera phone par kholein' : settingsReady ? 'Staff Camera band hai' : 'Camera khul raha hai…'}</h1>
                {!desktop && settingsReady && <p>Admin camera chalu karenge to yahan apne aap khul jayega.</p>}
            </main>
        );
    }

    const gpsReady = gpsAccuracy !== null;
    const checkLocation = () => {
        requestGps().then(fix => {
            if (!fix) showNotice(GPS_MESSAGES[gpsIssueRef.current] || GPS_MESSAGES.unavailable);
        });
    };
    return (
        <main className="staff-camera-shell" aria-label="Staff Camera">
            <video ref={video} className={'camera-viewfinder' + (portraitFrame ? ' camera-viewfinder-crop' : '')}
                onPlaying={() => setLive(true)}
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
                    <div className="camera-rotate-icon" aria-hidden="true"><Smartphone size={64} /><RotateCw size={25} /></div>
                    <h1>Phone ko ghumayein</h1>
                    <p>Photo ke liye phone horizontal rakhein. Screen na ghoome to Auto-rotate on karein.</p>
                </div>
            ) : (
                <>
                    <div className="camera-status">
                        <button type="button" className="camera-gps" onClick={checkLocation} aria-label={gpsReady ? 'Refresh GPS' : 'Check GPS'}>
                            <LocateFixed size={18} className={gpsReady ? 'gps-ready' : ''} />
                            {gpsReady ? (gpsAccuracy ? 'GPS ±' + gpsAccuracy + ' m' : 'GPS ready') : (GPS_LABELS[gpsIssue] || 'GPS dhoondh rahe hain…')}
                        </button>
                        {settings.photoMode && <span>Photo Mode</span>}
                    </div>
                    {!live && !cameraError && <div className="camera-warming" role="status">Camera khul raha hai…</div>}
                    {cameraError && <div className="camera-access">
                        <p>Live camera kholne ke liye camera permission allow karein. Shutter se phone camera bhi khol sakte hain.</p>
                        <button type="button" onClick={openCamera}>Retry live camera</button>
                    </div>}
                    <div className="camera-controls">
                        <div className="camera-sync" role="status">
                            {pending > 0 ? (
                                <button type="button" onClick={sync} disabled={!online || syncing}>
                                    {!online ? <CloudOff /> : <RefreshCw className={syncing ? 'is-syncing' : ''} />}
                                    {!online ? pending + ' offline' : syncing ? pending + ' syncing' : failed ? 'Retry (' + pending + ')' : pending + ' saved'}
                                </button>
                            ) : !online ? <><CloudOff />Offline</> : preview ? <><CloudCheck aria-label="Photos synced" />Synced</> : null}
                        </div>
                        <button type="button" className="staff-shutter" aria-label="Capture site photo"
                            aria-busy={taking} onClick={() => capture()} disabled={taking || (!live && !cameraError)}>
                            <span />
                        </button>
                        {preview && <img key={preview} src={preview} decoding="async" alt="Latest capture" />}
                    </div>
                    {taking && !gpsReady && <p className="camera-notice" role="status">GPS ka intezaar hai…</p>}
                    {notice && <p className="camera-notice" role="alert">{notice}</p>}
                </>
            )}
        </main>
    );
}
