import React from 'react';
import { Link } from 'react-router-dom';
import { Camera, CheckCircle2, MapPin, MapPinOff, RefreshCw, RotateCcw, WifiOff, XCircle, Sparkles, Check, AlertCircle, Navigation, ChevronRight, Compass, Volume2, VolumeX, ShieldCheck, Smartphone, Share2, Clipboard } from 'lucide-react';
import { uploadStaffPhoto, fetchHoardings, saveLocalStaffUpload } from '../services/dataService';
import { analyzeHoardingImage } from '../services/aiService';
import { ensureUprightBlob } from '../core/imageOrientation';
import { HIRA_LOGO } from '../assets/hiraLogoData';
import {
    blobToDataUrl,
    countPendingStaffPhotos,
    enqueueStaffPhoto,
    getPendingStaffPhotos,
    hasPendingStaffPhoto,
    migrateLegacyStaffQueue,
    removePendingStaffPhoto
} from '../services/staffQueue';
import './StaffUpload.css';

const UPLOADED_COUNT_KEY = 'staff_photo_uploaded_count';
const MAX_IMAGE_WIDTH = 1440;
const UNDO_DELAY_MS = 1400;

const getStoredUploadedCount = () => {
    const value = Number(localStorage.getItem(UPLOADED_COUNT_KEY) || '0');
    return Number.isFinite(value) ? value : 0;
};

// 🧭 Helper to convert heading degrees (0 - 360) to 8-point compass cardinal
const getCardinalDirection = (deg) => {
    if (deg === null || deg === undefined || isNaN(deg)) return '';
    const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const idx = Math.round(((deg %= 360) < 0 ? deg + 360 : deg) / 45) % 8;
    return directions[idx];
};

// 📍 Authentic GPS Map Camera / PinPoint Style Watermark Stamping
const stampGpsWatermarkOnBlob = (blob, gpsData, siteInfo = {}) => new Promise((resolve) => {
    if (!blob || !gpsData || !gpsData.latitude) {
        resolve(blob);
        return;
    }

    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
        URL.revokeObjectURL(url);
        try {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');

            // 1. Draw base photo
            ctx.drawImage(img, 0, 0);

            // 2. Compute proportional scale
            const scale = Math.max(0.65, Math.min(1.45, canvas.width / 1200));
            const cardWidth = Math.min(canvas.width * 0.94, 610 * scale);
            const cardHeight = 176 * scale;
            const padding = 16 * scale;
            const cardX = canvas.width - cardWidth - (20 * scale);
            const cardY = canvas.height - cardHeight - (22 * scale);
            const radius = 14 * scale;

            // 🎯 2.5 Authentic OOH Red Corner Target Brackets (┌ ┘)
            // Stamped with bright inspection red matching master PPT proposal standards
            const brackets = siteInfo.boundingBrackets || {};
            const frameW = Math.round(brackets.width || Math.min(canvas.width * 0.52, 680 * scale));
            const frameH = Math.round(brackets.height || (frameW * 0.36));
            const frameX = Math.round(brackets.x ?? ((canvas.width - frameW) / 2));
            const frameY = Math.round(brackets.y ?? Math.min(canvas.height * 0.28, Math.max(30 * scale, canvas.height - cardHeight - frameH - (40 * scale))));
            const armLength = Math.max(24, Math.round(frameW * 0.12));
            const bracketLineWidth = Math.max(3.5, Math.round(scale * 4.5));

            ctx.save();
            ctx.strokeStyle = '#ef4444'; // Bright OOH Inspection Red
            ctx.lineWidth = bracketLineWidth;
            ctx.lineCap = 'square';
            ctx.lineJoin = 'miter';
            ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
            ctx.shadowBlur = 6 * scale;

            // Top-Left L-bracket: ┌
            ctx.beginPath();
            ctx.moveTo(frameX, frameY + armLength);
            ctx.lineTo(frameX, frameY);
            ctx.lineTo(frameX + armLength, frameY);
            ctx.stroke();

            // Bottom-Right L-bracket: ┘
            ctx.beginPath();
            ctx.moveTo(frameX + frameW, frameY + frameH - armLength);
            ctx.lineTo(frameX + frameW, frameY + frameH);
            ctx.lineTo(frameX + frameW - armLength, frameY + frameH);
            ctx.stroke();
            ctx.restore();

            // 3. Draw rounded translucent card background
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
            ctx.shadowBlur = 18 * scale;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.88)'; // Premium dark slate

            ctx.beginPath();
            ctx.moveTo(cardX + radius, cardY);
            ctx.lineTo(cardX + cardWidth - radius, cardY);
            ctx.quadraticCurveTo(cardX + cardWidth, cardY, cardX + cardWidth, cardY + radius);
            ctx.lineTo(cardX + cardWidth, cardY + cardHeight - radius);
            ctx.quadraticCurveTo(cardX + cardWidth, cardY + cardHeight, cardX + cardWidth - radius, cardY + cardHeight);
            ctx.lineTo(cardX + radius, cardY + cardHeight);
            ctx.quadraticCurveTo(cardX, cardY + cardHeight, cardX, cardY + cardHeight - radius);
            ctx.lineTo(cardX, cardY + radius);
            ctx.quadraticCurveTo(cardX, cardY, cardX + radius, cardY);
            ctx.closePath();
            ctx.fill();

            // Card border
            ctx.lineWidth = 1.5 * scale;
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
            ctx.stroke();
            ctx.restore();

            // 4. Map Pin Circle
            const iconSize = 36 * scale;
            const iconX = cardX + padding;
            const iconY = cardY + padding;
            
            ctx.fillStyle = '#ef4444';
            ctx.beginPath();
            ctx.arc(iconX + iconSize / 2, iconY + iconSize / 2, iconSize / 2, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${16 * scale}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText('📍', iconX + iconSize / 2, iconY + iconSize / 2 + (5 * scale));

            // 5. Card Content Text
            const textStartX = iconX + iconSize + (12 * scale);
            const maxTextWidth = cardWidth - (iconSize + padding * 2 + 14 * scale);

            // Line 1: City & Country
            ctx.fillStyle = '#ffffff';
            ctx.font = `bold ${15 * scale}px sans-serif`;
            ctx.textAlign = 'left';
            const cityText = `${siteInfo.city || 'Meerut'}, Uttar Pradesh, India 🇮🇳`;
            ctx.fillText(cityText, textStartX, cardY + padding + (14 * scale), maxTextWidth);

            // Line 2: Locality / Site Location
            ctx.fillStyle = '#f1f5f9';
            ctx.font = `600 ${13 * scale}px sans-serif`;
            const locText = siteInfo.location || siteInfo.locality || 'Verified OOH Billboard Site';
            ctx.fillText(locText, textStartX, cardY + padding + (34 * scale), maxTextWidth);

            // Line 3: Timestamp
            ctx.fillStyle = '#94a3b8';
            ctx.font = `${11.5 * scale}px sans-serif`;
            const dateStr = new Date(gpsData.capturedAt || Date.now()).toLocaleString('en-IN', {
                weekday: 'short', day: '2-digit', month: 'short', year: 'numeric',
                hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
            });
            ctx.fillText(`${dateStr} IST`, textStartX, cardY + padding + (53 * scale), maxTextWidth);

            // Line 4: Lat & Long Coordinates with Accuracy
            ctx.fillStyle = '#38bdf8'; // Sky blue
            ctx.font = `bold ${12.5 * scale}px monospace`;
            const latStr = Number(gpsData.latitude).toFixed(6);
            const lngStr = Number(gpsData.longitude).toFixed(6);
            const accStr = gpsData.accuracy ? ` (±${Math.round(gpsData.accuracy)}m)` : '';
            ctx.fillText(`Lat ${latStr}  Long ${lngStr}${accStr}`, textStartX, cardY + padding + (72 * scale), maxTextWidth);

            // Line 5: Distance & Facing
            ctx.fillStyle = '#34d399'; // Emerald Mint
            ctx.font = `bold ${12 * scale}px sans-serif`;
            const distPart = siteInfo.distance ? `📏 Dist: ${siteInfo.distance}` : '📏 Within Range';
            const facingPart = siteInfo.facing ? `🧭 ${siteInfo.facing}` : '🧭 Facing: Verified';
            ctx.fillText(`${distPart}   |   ${facingPart}`, textStartX, cardY + padding + (92 * scale), maxTextWidth);

            // Line 6: PinPoint & Brand Stamp
            ctx.fillStyle = '#f59e0b'; // Amber
            ctx.font = `700 ${10.5 * scale}px sans-serif`;
            ctx.fillText('🎯 GPS Map Camera • Verified OOH Audit • HIRA Advertising Co.', textStartX, cardY + padding + (112 * scale), maxTextWidth);

            canvas.toBlob((stampedBlob) => {
                resolve(stampedBlob || blob);
            }, 'image/jpeg', 0.82);
        } catch (e) {
            console.warn('GPS Watermark canvas notice:', e);
            resolve(blob);
        }
    };
    img.onerror = () => resolve(blob);
    img.src = url;
});

// 🔊 100% OFFLINE ROBUST MULTI-TIER AUDIO & VOICE ENGINE

let audioContextInstance = null;
let isAudioUnlocked = false;

const getAudioContext = () => {
    if (typeof window === 'undefined') return null;
    if (!audioContextInstance && (window.AudioContext || window.webkitAudioContext)) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioContextInstance = new AudioCtx();
    }
    return audioContextInstance;
};

// 🔓 Global Audio Unlocker for Mobile Chrome / Safari Autoplay Restrictions
const unlockAudio = () => {
    try {
        const ctx = getAudioContext();
        if (ctx) {
            if (ctx.state === 'suspended') {
                ctx.resume().catch(() => {});
            }
            // Play a silent 1ms buffer to force hardware audio channel activation on iOS/Android
            if (!isAudioUnlocked && ctx.state === 'running') {
                const buffer = ctx.createBuffer(1, 1, 22050);
                const source = ctx.createBufferSource();
                source.buffer = buffer;
                source.connect(ctx.destination);
                source.start(0);
                isAudioUnlocked = true;
            }
        }
        if (typeof window !== 'undefined' && window.speechSynthesis) {
            window.speechSynthesis.resume();
        }
    } catch (e) {
        console.warn('Audio unlock notice:', e);
    }
};

// 🎵 Offline Melodic Web Audio Chime Generator (Guaranteed to play on 100% of devices)
const playChime = (type = 'success') => {
    try {
        unlockAudio();
        const ctx = getAudioContext();
        if (!ctx) return;
        if (ctx.state === 'suspended') {
            ctx.resume().catch(() => {});
        }

        const now = ctx.currentTime;
        
        if (type === 'success') {
            // 🎶 Sweet 3-tone ascending chord: C5 (523Hz) -> E5 (659Hz) -> G5 (784Hz)
            [523.25, 659.25, 783.99].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + i * 0.1);
                
                gain.gain.setValueAtTime(0, now + i * 0.1);
                gain.gain.linearRampToValueAtTime(0.18, now + i * 0.1 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.1 + 0.35);
                
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + i * 0.1);
                osc.stop(now + i * 0.1 + 0.36);
            });
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate([60, 30, 80]);
            }
        } else if (type === 'warning' || type === 'review') {
            // ⚠️ 2-tone gentle alert: E5 (659Hz) -> C5 (523Hz)
            [659.25, 523.25].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, now + i * 0.14);
                
                gain.gain.setValueAtTime(0, now + i * 0.14);
                gain.gain.linearRampToValueAtTime(0.2, now + i * 0.14 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.32);
                
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + i * 0.14);
                osc.stop(now + i * 0.14 + 0.33);
            });
            if (typeof navigator !== 'undefined' && navigator.vibrate) {
                navigator.vibrate([100, 50, 100]);
            }
        } else if (type === 'gps') {
            // 📍 Double radar pulse ping
            [440, 440].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + i * 0.16);
                
                gain.gain.setValueAtTime(0, now + i * 0.16);
                gain.gain.linearRampToValueAtTime(0.22, now + i * 0.16 + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.22);
                
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + i * 0.16);
                osc.stop(now + i * 0.16 + 0.23);
            });
        } else if (type === 'shutter') {
            // 📸 Crisp mechanical shutter snap sound
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'square';
            osc.frequency.setValueAtTime(140, now);
            osc.frequency.exponentialRampToValueAtTime(40, now + 0.08);

            gain.gain.setValueAtTime(0.3, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.09);
        } else if (type === 'active') {
            // 🔔 High pleasant chime
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, now);
            gain.gain.setValueAtTime(0.18, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.26);
        }
    } catch (e) {
        console.warn('Chime generation notice:', e);
    }
};

let cachedVoices = [];
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    cachedVoices = window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
        cachedVoices = window.speechSynthesis.getVoices();
    };
}

// 🗣️ Natural Spoken Hindi Voice Engine with Android GC Protection & Fallback
let speechTimeoutWatchdog = null;

const speakOfflineVoice = (text, rate = 0.96, pitch = 1.0) => {
    if (!text) return;
    
    // Always trigger subtle audio cue so sound is audible even if phone lacks Hindi voice pack
    if (text.includes('match ho gayi') || text.includes('auto-match')) {
        playChime('success');
    } else if (text.includes('Location') || text.includes('GPS') || text.includes('location')) {
        playChime('gps');
    } else if (text.includes('Internet') || text.includes('offline') || text.includes('nahi hui')) {
        playChime('warning');
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    
    try {
        unlockAudio();
        window.speechSynthesis.resume();
        if (window.speechSynthesis.speaking) {
            window.speechSynthesis.cancel();
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = rate;
        utterance.pitch = pitch;
        utterance.volume = 1.0;

        const voices = cachedVoices.length ? cachedVoices : window.speechSynthesis.getVoices();
        // Priority 1: Hindi voice (hi-IN / hi / Hindi)
        let selectedVoice = voices.find(v => v.lang && (v.lang.toLowerCase().startsWith('hi') || v.lang.toLowerCase() === 'hi-in' || v.lang.toLowerCase().includes('hindi')));
        // Priority 2: Indian English (en-IN)
        if (!selectedVoice) {
            selectedVoice = voices.find(v => v.lang && (v.lang.toLowerCase() === 'en-in' || v.lang.toLowerCase().includes('en_in') || v.lang.toLowerCase().includes('india')));
        }

        if (selectedVoice) {
            utterance.voice = selectedVoice;
            utterance.lang = selectedVoice.lang;
        } else {
            utterance.lang = 'hi-IN';
        }

        // 🛡️ Anchor utterance to window to prevent Android Chrome garbage collection bug
        window.__activeStaffUtterance = utterance;

        utterance.onend = () => {
            window.__activeStaffUtterance = null;
            if (speechTimeoutWatchdog) clearTimeout(speechTimeoutWatchdog);
        };

        utterance.onerror = (e) => {
            window.__activeStaffUtterance = null;
            if (speechTimeoutWatchdog) clearTimeout(speechTimeoutWatchdog);
            console.warn('SpeechSynthesis error caught safely:', e);
        };

        // Safety Watchdog: Reset speech synthesis if frozen
        if (speechTimeoutWatchdog) clearTimeout(speechTimeoutWatchdog);
        speechTimeoutWatchdog = setTimeout(() => {
            if (window.speechSynthesis && window.speechSynthesis.speaking) {
                window.speechSynthesis.cancel();
            }
        }, 6000);

        window.speechSynthesis.speak(utterance);
    } catch (err) {
        console.warn('Speech synthesis notice:', err);
    }
};

const stopOfflineVoice = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
            window.speechSynthesis.cancel();
            if (speechTimeoutWatchdog) clearTimeout(speechTimeoutWatchdog);
        } catch {}
    }
};

const distanceMeters = (lat1, lon1, lat2, lon2) => {
    if (lat1 === null || lon1 === null || lat2 === null || lon2 === null) return Infinity;
    const R = 6371e3; // Earth radius in meters
    const rad = Math.PI / 180;
    const dLat = (lat2 - lat1) * rad;
    const dLon = (lon2 - lon1) * rad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(lat1 * rad) * Math.cos(lat2 * rad) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
};

const requestGps = () => new Promise((resolve) => {
    if (!navigator.geolocation) {
        resolve({ latitude: null, longitude: null, accuracy: null, capturedAt: new Date().toISOString(), error: 'Aapke phone me Geolocation support nahi hai.' });
        return;
    }
    navigator.geolocation.getCurrentPosition(
        ({ coords }) => resolve({
            latitude: coords.latitude,
            longitude: coords.longitude,
            accuracy: coords.accuracy,
            capturedAt: new Date().toISOString(),
            error: null
        }),
        (err) => {
            let errorMsg = 'Location on karna zaroori hai.';
            if (err.code === 1) errorMsg = 'Location permission block hai. Browser settings me allow karein.';
            else if (err.code === 2) errorMsg = 'Phone ka GPS/Location OFF hai. Kripya phone settings se Location ON karein.';
            else if (err.code === 3) errorMsg = 'GPS signal dhoondh raha hai. Dobara try karein.';
            resolve({ latitude: null, longitude: null, accuracy: null, capturedAt: new Date().toISOString(), error: errorMsg, code: err.code });
        },
        { enableHighAccuracy: true, timeout: 25000, maximumAge: 0 }
    );
});

const canvasToJpeg = (canvas) => new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Photo capture failed.')), 'image/jpeg', 0.78);
});

// 📐 Normalizes Photo so captured billboard is ALWAYS Upright (Seedha & Undistorted)
const snapshotVideo = (video) => {
    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    if (!sourceWidth || !sourceHeight) {
        throw new Error('Camera preview is not ready yet.');
    }

    const isViewportPortrait = typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : true;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (isViewportPortrait && sourceWidth > sourceHeight) {
        // Mobile sensor is landscape (e.g. 1920x1080) but screen is portrait:
        // Center-crop to 3:4 portrait aspect ratio matching what user sees on screen
        const targetAspectRatio = 3 / 4;
        const cropWidth = Math.round(sourceHeight * targetAspectRatio);
        const cropHeight = sourceHeight;
        const cropX = Math.round((sourceWidth - cropWidth) / 2);
        const cropY = 0;

        const maxDim = Math.min(MAX_IMAGE_WIDTH, cropHeight);
        const scale = maxDim / cropHeight;

        canvas.width = Math.round(cropWidth * scale);
        canvas.height = Math.round(cropHeight * scale);

        ctx.drawImage(
            video,
            cropX, cropY, cropWidth, cropHeight,
            0, 0, canvas.width, canvas.height
        );
    } else {
        // Natural aspect ratio scaling
        const maxDim = Math.max(sourceWidth, sourceHeight);
        const scale = maxDim > MAX_IMAGE_WIDTH ? MAX_IMAGE_WIDTH / maxDim : 1;
        canvas.width = Math.round(sourceWidth * scale);
        canvas.height = Math.round(sourceHeight * scale);

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }

    return canvasToJpeg(canvas);
};

const captureCameraPhoto = async (video, stream) => {
    // 1. If ImageCapture hardware API is available on the video track, capture native photo with hardware orientation
    if (stream && typeof ImageCapture === 'function') {
        const tracks = stream.getVideoTracks();
        const track = tracks && tracks[0];
        if (track && track.readyState === 'live') {
            try {
                const imageCapture = new ImageCapture(track);
                const rawBlob = await imageCapture.takePhoto();
                if (rawBlob && rawBlob.size > 1000) {
                    return await ensureUprightBlob(rawBlob, MAX_IMAGE_WIDTH, 0.82);
                }
            } catch (icErr) {
                console.warn('ImageCapture takePhoto fallback to video canvas snapshot:', icErr);
            }
        }
    }

    // 2. Video Canvas snapshot fallback normalized to upright
    const rawSnapshot = await snapshotVideo(video);
    return await ensureUprightBlob(rawSnapshot, MAX_IMAGE_WIDTH, 0.82);
};

// 📱 Mobile Device Detector (Staff Field Camera is strictly optimized for Mobile Phones)
const checkIsDesktop = () => {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    if (isMobileUA) return false;
    return window.innerWidth > 900;
};

const StaffUpload = () => {
    const videoRef = React.useRef(null);
    const nativeCameraInputRef = React.useRef(null);
    const streamRef = React.useRef(null);
    const flushingRef = React.useRef(false);
    const flushTimerRef = React.useRef(null);
    const lastCaptureIdRef = React.useRef('');
    const hoardingsRef = React.useRef([]);
    const bannerTimerRef = React.useRef(null);

    const [isDesktop, setIsDesktop] = React.useState(checkIsDesktop);
    const [overrideDesktop, setOverrideDesktop] = React.useState(false);
    const [copiedLink, setCopiedLink] = React.useState(false);

    const queueDialog = React.useRef(null);
    const [queueOpen, setQueueOpen] = React.useState(false);
    const [queueItems, setQueueItems] = React.useState([]);
    const [syncError, setSyncError] = React.useState('');
    const [pendingCount, setPendingCount] = React.useState(0);
    const [uploadedCount, setUploadedCount] = React.useState(getStoredUploadedCount);
    const [lastGps, setLastGps] = React.useState(null);
    const [gpsError, setGpsError] = React.useState(null);
    const [isGpsPromptOpen, setIsGpsPromptOpen] = React.useState(false);
    const [isGpsLoading, setIsGpsLoading] = React.useState(false);
    const [isOnline, setIsOnline] = React.useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
    const [isVoiceMuted, setIsVoiceMuted] = React.useState(false);

    const [lastCapture, setLastCapture] = React.useState(null);
    const [cameraError, setCameraError] = React.useState('');
    const [cameraReady, setCameraReady] = React.useState(false);
    const [isCapturing, setIsCapturing] = React.useState(false);
    const [isUploading, setIsUploading] = React.useState(false);
    const [latestStillPending, setLatestStillPending] = React.useState(false);
    const [matchBanner, setMatchBanner] = React.useState(null); // { siteName, status, distance, confidence, warning, message }
    const [isAiMatching, setIsAiMatching] = React.useState(false);
    const [hoardingsList, setHoardingsList] = React.useState([]);
    const [compassHeading, setCompassHeading] = React.useState(null); // { degrees: number, direction: string }

    React.useEffect(() => {
        const handleResize = () => {
            setIsDesktop(checkIsDesktop());
        };
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Fetch hoardings on mount (with instant localStorage cache fallback for offline/weak signal)
    React.useEffect(() => {
        try {
            const cachedRaw = localStorage.getItem('hoardings_cache');
            if (cachedRaw) {
                const cached = JSON.parse(cachedRaw);
                if (Array.isArray(cached) && cached.length > 0) {
                    hoardingsRef.current = cached;
                    setHoardingsList(cached);
                }
            }
        } catch {}

        fetchHoardings().then(data => {
            if (Array.isArray(data) && data.length > 0) {
                hoardingsRef.current = data;
                setHoardingsList(data);
                try { localStorage.setItem('hoardings_cache', JSON.stringify(data)); } catch {}
            }
        }).catch(err => console.warn('Could not pre-load hoardings for GPS matching:', err));
    }, []);

    // 🧭 Real-Time Digital Compass Orientation Listener
    React.useEffect(() => {
        let isMounted = true;

        const handleOrientation = (e) => {
            if (!isMounted) return;
            let heading = null;

            if (typeof e.webkitCompassHeading === 'number' && !isNaN(e.webkitCompassHeading)) {
                // iOS Safari (0 = North, clockwise)
                heading = Math.round(e.webkitCompassHeading);
            } else if (e.alpha !== null && e.alpha !== undefined && !isNaN(e.alpha)) {
                // Android Chrome / Standard DeviceOrientationEvent
                heading = Math.round(360 - e.alpha);
            }

            if (heading !== null && !isNaN(heading)) {
                heading = ((heading % 360) + 360) % 360;
                setCompassHeading({
                    degrees: heading,
                    direction: getCardinalDirection(heading)
                });
            }
        };

        if ('ondeviceorientationabsolute' in window) {
            window.addEventListener('deviceorientationabsolute', handleOrientation, true);
        } else if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
            window.addEventListener('deviceorientation', handleOrientation, true);
        }

        return () => {
            isMounted = false;
            if ('ondeviceorientationabsolute' in window) {
                window.removeEventListener('deviceorientationabsolute', handleOrientation, true);
            }
            if (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window) {
                window.removeEventListener('deviceorientation', handleOrientation, true);
            }
        };
    }, []);

    // 📍 Real-Time Nearest Hoarding, Distance Countdown & Traffic Facing
    const liveNearest = React.useMemo(() => {
        const list = hoardingsList;
        if (!lastGps?.latitude || !lastGps?.longitude || !list || list.length === 0) {
            return null;
        }

        let minDistance = Infinity;
        let closestHoarding = null;

        for (const h of list) {
            const lat = parseFloat(h.Latitude || h.Lat || h['Lat.'] || (h['Lat-Long'] ? h['Lat-Long'].split(',')[0] : ''));
            const lng = parseFloat(h.Longitude || h.Long || h['Long.'] || (h['Lat-Long'] ? h['Lat-Long'].split(',')[1] : ''));
            if (isNaN(lat) || isNaN(lng)) continue;

            const dist = distanceMeters(lastGps.latitude, lastGps.longitude, lat, lng);
            if (dist < minDistance) {
                minDistance = dist;
                closestHoarding = h;
            }
        }

        if (!closestHoarding) return null;

        const isWithinRange = minDistance <= 300;
        const siteName = isWithinRange 
            ? (closestHoarding["Location "] || closestHoarding.Location || closestHoarding.siteName || 'Hoarding Site')
            : 'Out of Geofence Range';
        const locality = isWithinRange ? (closestHoarding.Locality || closestHoarding.Area || closestHoarding.City || '') : '';
        const trafficFacing = isWithinRange ? (closestHoarding.Facing || closestHoarding['Traffic View'] || closestHoarding.facing || '') : '';
        const city = isWithinRange ? (closestHoarding.City || 'Meerut') : '';

        return {
            site: isWithinRange ? closestHoarding : null,
            distance: Math.round(minDistance),
            siteName,
            locality,
            trafficFacing,
            city,
            isLocked: minDistance <= 300,
            isWithinRange
        };
    }, [lastGps, hoardingsList]);

    const refreshPendingCount = React.useCallback(async () => {
        setPendingCount(await countPendingStaffPhotos());
    }, []);

    React.useEffect(() => {
        if (!queueOpen) return;
        let active = true;
        getPendingStaffPhotos().then(items => {
            if (active) setQueueItems(items.map(({ id, matchedSite, capturedAt }) => ({ id, matchedSite, capturedAt })));
        }).catch(() => { if (active) setSyncError('Could not read the saved photos on this device.'); });
        return () => { active = false; };
    }, [queueOpen, pendingCount]);

    const saveUploadedCount = React.useCallback((updater) => {
        setUploadedCount(current => {
            const next = typeof updater === 'function' ? updater(current) : updater;
            localStorage.setItem(UPLOADED_COUNT_KEY, String(next));
            return next;
        });
    }, []);

    const flushQueue = React.useCallback(async () => {
        if (flushingRef.current || !navigator.onLine) return;
        flushingRef.current = true;
        setSyncError('');
        setIsUploading(true);

        try {
            while (navigator.onLine) {
                const queue = await getPendingStaffPhotos();
                if (!queue.length) break;
                const item = queue[0];

                try {
                    await uploadStaffPhoto({
                        clientUploadId: item.id,
                        fileData: await blobToDataUrl(item.blob),
                        mimeType: 'image/jpeg',
                        capturedAt: item.capturedAt,
                        latitude: item.latitude,
                        longitude: item.longitude,
                        accuracy: item.accuracy,
                        distance: item.distance || '',
                        facing: item.facing || '',
                        siteFacing: item.siteFacing || '',
                        compassHeading: item.compassHeading || '',
                        sl: item.sl || '',
                        siteId: item.siteId || '',
                        matchedSite: item.matchedSite || '',
                        matchConfidence: item.matchConfidence || 0,
                        aiReasoning: item.aiReasoning || '',
                        nearbyCandidates: Array.isArray(item.nearbyCandidates) ? item.nearbyCandidates : undefined,
                        clusterSites: Array.isArray(item.clusterSites) ? item.clusterSites : undefined,
                        clusterSiteDetails: Array.isArray(item.clusterSiteDetails) ? item.clusterSiteDetails : undefined,
                        orientationNormalized: true,
                        siteStatus: item.siteStatus || '',
                        status: 'REVIEW_REQUIRED',
                        aiDecision: item.aiDecision || (item.matchedSite ? 'STAFF_REVIEW_SUGGESTED' : 'STAFF_GPS_REVIEW')
                    });
                    await removePendingStaffPhoto(item.id);
                    if (lastCaptureIdRef.current === item.id) setLatestStillPending(false);
                    await refreshPendingCount();
                    saveUploadedCount(count => count + 1);
                } catch (error) {
                    setSyncError(error.message || 'Upload could not be confirmed.');
                    break;
                }
            }
        } finally {
            flushingRef.current = false;
            setIsUploading(false);
        }
    }, [refreshPendingCount, saveUploadedCount]);

    const scheduleFlush = React.useCallback(() => {
        window.clearTimeout(flushTimerRef.current);
        flushTimerRef.current = window.setTimeout(flushQueue, UNDO_DELAY_MS);
    }, [flushQueue]);

    const startCamera = React.useCallback(async () => {
        setCameraError('');
        try {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
            }

            let stream = null;
            try {
                stream = await navigator.mediaDevices.getUserMedia({
                    video: {
                        facingMode: { ideal: 'environment' },
                        width: { ideal: 1920, max: 2560 },
                        height: { ideal: 1080, max: 1440 }
                    },
                    audio: false
                });
            } catch (pErr) {
                console.warn('Initial HD camera constraint notice, trying basic camera:', pErr);
                stream = await navigator.mediaDevices.getUserMedia({
                    video: { facingMode: 'environment' },
                    audio: false
                }).catch(() => navigator.mediaDevices.getUserMedia({ video: true, audio: false }));
            }

            if (!stream) {
                throw new Error('Camera stream not available');
            }

            streamRef.current = stream;
            if (videoRef.current) {
                videoRef.current.srcObject = stream;
                videoRef.current.onloadedmetadata = () => {
                    videoRef.current?.play()?.catch(e => console.warn('Video play deferred:', e));
                };
                try {
                    await videoRef.current.play();
                } catch (playErr) {
                    console.warn('Initial video play caught safely:', playErr);
                }
            }
            setCameraReady(true);
        } catch (err) {
            console.warn('Camera startup notice:', err);
            setCameraReady(false);
            setCameraError('Camera permission allow karein aur Retry dabayein.');
        }
    }, []);

    // 📍 Prompt and Enable GPS
    const handleEnableLocation = async () => {
        unlockAudio();
        setIsGpsLoading(true);
        try {
            const gps = await requestGps();
            if (gps.latitude && gps.longitude) {
                setLastGps(gps);
                setGpsError(null);
                setIsGpsPromptOpen(false);
                stopOfflineVoice();
            } else {
                setGpsError(gps.error || 'Location access nahi mila. Phone GPS check karein.');
                setIsGpsPromptOpen(true);
                speakOfflineVoice('Kripya phone ki GPS location on karein.');
            }
        } finally {
            setIsGpsLoading(false);
        }
    };

    // 📢 RECURRING OFFLINE AI VOICE ALERTS (Clean spoken Hindi, no beeps)
    React.useEffect(() => {
        if (isVoiceMuted) {
            stopOfflineVoice();
            return;
        }

        const runVoiceAlert = () => {
            if (!isOnline) {
                speakOfflineVoice('Internet band hai. Kripya Wi-Fi ya mobile data chalu karein.');
            } else if (!lastGps?.latitude) {
                speakOfflineVoice('Location band hai. Kripya phone ka GPS on karein.');
            } else {
                stopOfflineVoice();
            }
        };

        // Run after component mount
        const initialTimer = window.setTimeout(runVoiceAlert, 1500);
        const loopTimer = window.setInterval(runVoiceAlert, 8000);

        return () => {
            window.clearTimeout(initialTimer);
            window.clearInterval(loopTimer);
            stopOfflineVoice();
        };
    }, [isOnline, lastGps, isVoiceMuted]);

    React.useEffect(() => {
        if (isDesktop && !overrideDesktop) return;

        migrateLegacyStaffQueue().then(refreshPendingCount).then(flushQueue).catch(() => setSyncError('Could not open saved photos on this device.'));
        const camTimer = setTimeout(() => {
            startCamera();
        }, 50);

        // 🔊 Global User Interaction Listener to Unlock Audio Context
        const handleUserGesture = () => {
            unlockAudio();
            if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
                DeviceOrientationEvent.requestPermission().catch(() => {});
            }
        };
        window.addEventListener('touchstart', handleUserGesture, { passive: true });
        window.addEventListener('click', handleUserGesture, { passive: true });
        window.addEventListener('pointerdown', handleUserGesture, { passive: true });

        const handleOnline = () => {
            setIsOnline(true);
            flushQueue();
        };
        const handleOffline = () => {
            setIsOnline(false);
        };
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);

        // Initial Staggered GPS check (runs smoothly after camera opens)
        const gpsInitTimer = window.setTimeout(() => {
            handleEnableLocation();
        }, 700);

        let watchId = null;
        if (typeof navigator !== 'undefined' && navigator.geolocation) {
            try {
                watchId = navigator.geolocation.watchPosition(
                    ({ coords }) => {
                        setLastGps({
                            latitude: coords.latitude,
                            longitude: coords.longitude,
                            accuracy: coords.accuracy,
                            capturedAt: new Date().toISOString()
                        });
                        setGpsError(null);
                        setIsGpsPromptOpen(false);
                        stopOfflineVoice();
                    },
                    (err) => {
                        let msg = 'GPS signal dhoondh raha hai...';
                        if (err.code === 1) msg = 'Location permission block hai.';
                        else if (err.code === 2) msg = 'Phone ka GPS OFF hai.';
                        setGpsError(msg);
                    },
                    { enableHighAccuracy: true, timeout: 10000, maximumAge: 10000 }
                );
            } catch (wErr) {
                console.warn('watchPosition notice:', wErr);
            }
        }

        return () => {
            window.clearTimeout(camTimer);
            window.clearTimeout(gpsInitTimer);
            window.removeEventListener('touchstart', handleUserGesture);
            window.removeEventListener('click', handleUserGesture);
            window.removeEventListener('pointerdown', handleUserGesture);
            window.removeEventListener('online', handleOnline);
            window.removeEventListener('offline', handleOffline);
            window.clearTimeout(flushTimerRef.current);
            window.clearTimeout(bannerTimerRef.current);
            stopOfflineVoice();
            if (watchId !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
                try {
                    navigator.geolocation.clearWatch(watchId);
                } catch {}
            }
            if (streamRef.current) {
                try {
                    streamRef.current.getTracks().forEach(track => track.stop());
                } catch {}
            }
        };
    }, [flushQueue, refreshPendingCount, startCamera, isDesktop, overrideDesktop]);

    const showMatchBanner = (bannerData) => {
        window.clearTimeout(bannerTimerRef.current);
        setMatchBanner(bannerData);
        bannerTimerRef.current = window.setTimeout(() => {
            setMatchBanner(null);
        }, 5500);
    };

    const capturePhoto = async (preCapturedBlob = null) => {
        unlockAudio();
        const isDirectBlob = preCapturedBlob instanceof Blob;
        if (!isDirectBlob && (!videoRef.current || !cameraReady)) {
            await startCamera();
            if (!videoRef.current || !streamRef.current) {
                nativeCameraInputRef.current?.click();
                return;
            }
        }
        if (isCapturing) return;

        // 🛡️ Immediately lock shutter to prevent double-click / duplicate captures
        setIsCapturing(true);

        // Play crisp shutter snap sound immediately
        playChime('shutter');

        // 🛡️ Ensure high-accuracy GPS is locked before taking photo for pinpoint matching
        let currentGps = lastGps;
        if (!currentGps?.latitude || (currentGps.accuracy && currentGps.accuracy > 100)) {
            setIsGpsLoading(true);
            const freshGps = await requestGps();
            setIsGpsLoading(false);
            if (freshGps.latitude && freshGps.longitude) {
                if (!currentGps?.latitude || !currentGps.accuracy || !freshGps.accuracy || freshGps.accuracy <= currentGps.accuracy) {
                    currentGps = freshGps;
                    setLastGps(freshGps);
                }
                setGpsError(null);
                setIsGpsPromptOpen(false);
            } else if (!currentGps?.latitude) {
                setIsCapturing(false);
                setGpsError(freshGps.error || 'Photo lene se pehle phone ki Location ON karein.');
                setIsGpsPromptOpen(true);
                playChime('gps');
                speakOfflineVoice('Photo lene se pehle location on karein.');
                return;
            }
        }

        setIsAiMatching(true);


        try {
            const rawBlob = isDirectBlob
                ? await ensureUprightBlob(preCapturedBlob, MAX_IMAGE_WIDTH, 0.82)
                : await captureCameraPhoto(videoRef.current, streamRef.current);

            // 📍 300M ADAPTIVE GEOFENCED MATCHING
            let matchedSite = '';
            let matchedSiteData = null;
            let matchedDistM = null;
            let clusterMatches = [];
            let siteStatus = 'Available';
            let aiDecision = 'GPS_REVIEW';
            let matchConfidence = 0;

            const allHoardings = hoardingsRef.current;
            const rawBase64 = await blobToDataUrl(rawBlob);

            if (currentGps?.latitude && currentGps?.longitude && allHoardings.length > 0) {
                try {
                    // 🧠 Use the EXACT same structure-filtering, visual-landmark & twin-facing engine as Daily Updates
                    const aiMatchResult = await analyzeHoardingImage(
                        rawBase64, 
                        allHoardings, 
                        null, 
                        { 
                            liveGps: currentGps, 
                            facing: compassHeading?.direction 
                        }
                    );

                    const matchDistRaw = aiMatchResult?.distanceM != null ? Math.round(aiMatchResult.distanceM) : (liveNearest?.distance ?? 9999);
                    matchedDistM = matchDistRaw;
                    const isWithinGeofence = matchDistRaw <= 300;
                    const isHoardingValid = aiMatchResult?.isHoardingPhoto !== false && (aiMatchResult?.confidence >= 80);

                    if (aiMatchResult && aiMatchResult.matchedLocation && isWithinGeofence && isHoardingValid) {
                        matchedSiteData = aiMatchResult.site || (aiMatchResult.matchedIndex >= 0 ? allHoardings[aiMatchResult.matchedIndex] : null);
                        matchedSite = aiMatchResult.matchedLocation;
                        siteStatus = aiMatchResult.status || matchedSiteData?.STATUS || 'Available';
                        // Always route to Dashboard Review Page with full details & location so Admin verifies exact facing before Sheet sync
                        aiDecision = 'STAFF_REVIEW_SUGGESTED';
                        matchConfidence = Math.round(aiMatchResult.confidence || 95);

                        const siteSL = aiMatchResult.sl || matchedSiteData?.SL || '';
                        const slTag = siteSL ? `[SL #${siteSL}] ` : '';

                        clusterMatches = (aiMatchResult.clusterMatches && aiMatchResult.clusterMatches.length > 0)
                            ? aiMatchResult.clusterMatches
                            : (matchedSiteData ? [{
                                index: aiMatchResult.matchedIndex,
                                sl: siteSL,
                                site: matchedSiteData,
                                siteName: matchedSite,
                                distanceM: matchDistRaw,
                                facing: aiMatchResult.facing || matchedSiteData?.Facing,
                                status: siteStatus
                            }] : []);

                        if (clusterMatches.length > 1) {
                            const matchCount = clusterMatches.length;
                            const slTags = clusterMatches.map(c => `#${c.sl || c.site?.SL || ''}`).filter(Boolean).join(', ');
                            showMatchBanner({
                                siteName: `📥 Review Sent (${matchCount} Adjacent): [${slTags}]`,
                                status: siteStatus,
                                distance: matchDistRaw,
                                confidence: matchConfidence,
                                facing: aiMatchResult.facing || matchedSiteData?.Facing
                            });
                            speakOfflineVoice('Photo capture ho gayi aur details ke saath Admin Review queue me bhej di gayi hai.');
                        } else {
                            showMatchBanner({
                                siteName: `📥 Review Sent: ${slTag}${matchedSite}`,
                                status: siteStatus,
                                distance: matchDistRaw,
                                confidence: matchConfidence,
                                facing: aiMatchResult.facing || matchedSiteData?.Facing
                            });
                            speakOfflineVoice('Photo capture ho gayi aur Admin Review page me bhej di gayi hai.');
                        }
                    } else {
                        matchedSite = '';
                        matchedSiteData = null;
                        aiDecision = !isWithinGeofence ? 'OUT_OF_GEOFENCE' : 'NO_HOARDING_DETECTED';

                        const warnMsg = !isWithinGeofence
                            ? `GPS Range ke bahar (${matchDistRaw > 1000 ? Math.round(matchDistRaw / 1000) + 'km' : matchDistRaw + 'm'}). Kripya hoarding site ke paas (300m ke daayre mein) jaakar photo kheinchein.`
                            : 'Photo me koi hoarding structure detect nahi hua. Kripya hoarding ki saaf photo kheinchein.';

                        showMatchBanner({
                            warning: true,
                            message: warnMsg
                        });
                        speakOfflineVoice(!isWithinGeofence ? 'Aap site se bahut door hain.' : 'Photo kisi hoarding se match nahi hui.');
                    }
                } catch (aiErr) {
                    console.warn('AI vision matching error in Staff Camera:', aiErr);
                    matchedSite = '';
                    matchedSiteData = null;
                    aiDecision = 'GPS_REVIEW';
                    showMatchBanner({
                        warning: true,
                        message: 'Match could not be confirmed. Kripya hoarding ke paas khade hokar dobara kheinchein.'
                    });
                    speakOfflineVoice('Photo kisi registered site se match nahi hui.');
                }
            } else {
                matchedSite = '';
                matchedSiteData = null;
                aiDecision = 'NO_NEARBY_SITE';
                showMatchBanner({
                    warning: true,
                    message: 'No registered hoarding within GPS range or GPS unavailable.'
                });
                speakOfflineVoice('Location nahi mili. Phone GPS check karein.');
            }

            // 🎯 Distance and Facing Calculations for Watermark & History
            const matchedDistance = Math.round(
                matchedDistM ?? matchedSiteData?.distanceM ?? (liveNearest?.distance ?? 0)
            );
            const trafficFacing = matchedSiteData?.Facing || matchedSiteData?.['Traffic View'] || matchedSiteData?.facing || liveNearest?.trafficFacing || '';
            const compassStr = compassHeading ? `${compassHeading.direction} (${compassHeading.degrees}°)` : '';
            const facingSummary = [compassStr, trafficFacing ? `Facing ${trafficFacing}` : ''].filter(Boolean).join(' • ') || 'Verified Facing';

            // 🎯 Stamp Authentic PinPoint GPS Card onto Image
            const hasValidNearSite = (matchedDistance <= 300) && (matchedSite || (liveNearest?.isWithinRange && aiDecision !== 'NO_HOARDING_DETECTED'));

            // 🛡️ Strict Geofence Gate: Do not upload or store fake/irrelevant captures taken away from all hoarding sites or non-hoarding objects
            if (!hasValidNearSite || (!matchedSite && aiDecision === 'NO_HOARDING_DETECTED')) {
                console.warn('Photo rejected: device is out of geofence range or not facing a verified site.', { matchedDistance, aiDecision });
                return;
            }

            const siteInfoForStamp = {
                city: hasValidNearSite ? (matchedSiteData?.City || liveNearest?.city || 'Meerut') : 'Unverified Area',
                location: hasValidNearSite
                    ? (matchedSite || matchedSiteData?.["Location "] || liveNearest?.siteName || 'Verified OOH Site')
                    : 'Out of Geofence Range',
                locality: hasValidNearSite ? (matchedSiteData?.Locality || matchedSiteData?.Area || liveNearest?.locality || '') : '',
                distance: matchedDistance > 0 ? `${matchedDistance}m` : (liveNearest?.distance ? `${liveNearest.distance}m` : ''),
                facing: hasValidNearSite ? facingSummary : 'N/A',
                trafficFacing: hasValidNearSite ? trafficFacing : '',
                compassHeading: compassStr
            };
            const stampedBlob = await stampGpsWatermarkOnBlob(rawBlob, currentGps, siteInfoForStamp);
            const base64Data = await blobToDataUrl(stampedBlob);

            const siteSLResolved = matchedSiteData?.SL || matchedSiteData?.['S. No.'] || matchedSiteData?.['SL NO'] || (clusterMatches[0]?.sl) || '';
            const siteIdResolved = matchedSiteData?._SiteID || matchedSiteData?.UniqueID || matchedSiteData?.['Unique ID'] || matchedSiteData?.ID || (clusterMatches[0]?.siteId) || '';
            const clusterSiteDetails = clusterMatches.map(c => ({
                sl: String(c.sl || c.site?.SL || c.site?.['S. No.'] || '').trim(),
                siteId: String(c.siteId || c.site?._SiteID || c.site?.UniqueID || '').trim(),
                siteName: String(c.siteName || c.site?.["Location "] || c.site?.Location || '').trim(),
                facing: String(c.facing || c.site?.Facing || c.site?.['Traffic View'] || '').trim()
            })).filter(c => c.siteName || c.sl || c.siteId);

            const item = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
                blob: stampedBlob,
                capturedAt: currentGps?.capturedAt || new Date().toISOString(),
                latitude: currentGps?.latitude || null,
                longitude: currentGps?.longitude || null,
                accuracy: currentGps?.accuracy || null,
                distance: siteInfoForStamp.distance,
                facing: siteInfoForStamp.facing,
                siteFacing: trafficFacing,
                compassHeading: compassStr,
                sl: String(siteSLResolved || '').trim(),
                siteId: String(siteIdResolved || '').trim(),
                matchedSite,
                matchConfidence,
                clusterSites: clusterMatches.map(c => c.siteName || c.site?.["Location "] || c.site?.Location).filter(Boolean),
                clusterSiteDetails,
                visibleCount: clusterMatches.length > 0 ? clusterMatches.length : 1,
                siteStatus,
                status: 'REVIEW_REQUIRED',
                aiDecision
            };

            // 💾 Instant Local Persistence & Real-Time Sync to Admin Dashboard Review Queue
            const localRecord = {
                UploadId: item.id,
                CapturedAt: item.capturedAt,
                ReceivedAt: new Date().toISOString(),
                Latitude: item.latitude,
                Longitude: item.longitude,
                Accuracy: item.accuracy,
                Distance: item.distance,
                Facing: item.facing,
                SiteFacing: item.siteFacing,
                CompassHeading: compassStr,
                SL: item.sl,
                SiteId: item.siteId,
                MatchConfidence: matchConfidence,
                ImageURL: base64Data,
                Status: 'REVIEW_REQUIRED',
                Decision: item.aiDecision || (matchedSite ? 'STAFF_REVIEW_SUGGESTED' : 'STAFF_GPS_REVIEW'),
                SuggestedSite: matchedSite || '',
                ApprovedSite: '',
                OrientationNormalized: true
            };
            saveLocalStaffUpload(localRecord);
            window.dispatchEvent(new CustomEvent('staff:photo-uploaded', { detail: localRecord }));

            await enqueueStaffPhoto(item);
            await refreshPendingCount();
            setLastCapture({ ...item, preview: URL.createObjectURL(stampedBlob) });
            lastCaptureIdRef.current = item.id;
            setLatestStillPending(true);
            scheduleFlush();
        } catch (error) {
            setCameraError(error instanceof Error ? error.message : 'Photo capture failed. Please try again.');
        } finally {
            setIsCapturing(false);
            setIsAiMatching(false);
        }
    };

    const handleNativeFileCapture = async (event) => {
        const file = event.target?.files?.[0];
        event.target.value = '';
        if (!file) return;
        await capturePhoto(file);
    };

    const undoLastCapture = async () => {
        if (!lastCapture) return;
        if (!await hasPendingStaffPhoto(lastCapture.id)) {
            setLatestStillPending(false);
            return;
        }
        await removePendingStaffPhoto(lastCapture.id);
        if (lastCapture.preview?.startsWith('blob:')) URL.revokeObjectURL(lastCapture.preview);
        await refreshPendingCount();
        lastCaptureIdRef.current = '';
        setLatestStillPending(false);
        setLastCapture(null);
        setMatchBanner(null);
    };

    const gpsLabel = lastGps?.latitude
        ? `GPS ready${lastGps.accuracy ? ` (${Math.round(lastGps.accuracy)}m)` : ''}`
        : (gpsError || 'GPS dhoondh raha hai...');

    // 🖥️ Desktop / Laptop Guard Screen (App is restricted to Mobile Phones)
    if (isDesktop && !overrideDesktop) {
        const mobileAppUrl = typeof window !== 'undefined' ? window.location.href : 'https://hoarding-app.com/staff';
        const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(mobileAppUrl)}`;

        const handleCopyLink = () => {
            if (navigator.clipboard) {
                navigator.clipboard.writeText(mobileAppUrl);
                setCopiedLink(true);
                setTimeout(() => setCopiedLink(false), 2500);
            }
        };

        return (
            <main className="staff-desktop-guard-page">
                <div className="staff-desktop-guard-card">
                    <div className="guard-brand-badge">
                        <img src={HIRA_LOGO} alt="HIRA Advertising" style={{ height: '24px', width: 'auto', display: 'block' }} />
                    </div>

                    <div className="guard-phone-icon-wrap">
                        <div className="guard-pulse-ring"></div>
                        <Smartphone size={38} className="guard-phone-icon" />
                    </div>

                    <div className="guard-tag">
                        <span>📱 MOBILE ONLY APPLICATION</span>
                    </div>

                    <h2>Staff Field Camera App</h2>
                    <p className="guard-desc">
                        Yeh camera application sirf <strong>Field Staff ke Mobile Phone</strong> par chalne ke liye banayi gayi hai. Mobile ke bina <strong>Live GPS Geotagging, 300m Distance Tracker aur Digital Compass Facing</strong> possible nahi hai.
                    </p>

                    <div className="guard-qr-box">
                        <img src={qrCodeUrl} alt="Scan QR Code to open on Mobile" className="guard-qr-img" />
                        <div className="guard-qr-caption">
                            <strong>📷 Scan with Phone Camera</strong>
                            <span>Apne mobile camera se scan karke direct kholein</span>
                        </div>
                    </div>

                    <div className="guard-actions">
                        <button type="button" className="guard-copy-btn" onClick={handleCopyLink}>
                            {copiedLink ? <Check size={16} /> : <Share2 size={16} />}
                            <span>{copiedLink ? 'Link Copied!' : 'Copy Portal Link'}</span>
                        </button>
                        <Link to="/admin" className="guard-admin-btn">
                            <span>Open Admin Dashboard</span>
                        </Link>
                    </div>

                    <div className="guard-footer">
                        <button type="button" className="guard-override-link" onClick={() => setOverrideDesktop(true)}>
                            Testing / Dev Mode (Continue on Desktop) →
                        </button>
                    </div>
                </div>
            </main>
        );
    }

    return (
        <main className="staff-camera-page">
            <input
                ref={nativeCameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleNativeFileCapture}
                style={{ display: 'none' }}
            />
            <video
                ref={videoRef}
                className="staff-camera-video"
                poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
                playsInline
                muted
                autoPlay
            />

            {/* 📷 Camera Permission & Native Hardware Camera Fallback Card */}
            {!cameraReady && (
                <div style={{
                    position: 'absolute',
                    top: '28%',
                    left: '16px',
                    right: '16px',
                    zIndex: 5,
                    background: 'rgba(15, 23, 42, 0.92)',
                    border: '1px solid rgba(255, 255, 255, 0.18)',
                    borderRadius: '18px',
                    padding: '20px 18px',
                    textAlign: 'center',
                    backdropFilter: 'blur(14px)',
                    boxShadow: '0 20px 45px rgba(0,0,0,0.45)'
                }}>
                    <div style={{
                        width: '54px',
                        height: '54px',
                        borderRadius: '50%',
                        background: 'rgba(16, 185, 129, 0.18)',
                        border: '1px solid rgba(16, 185, 129, 0.4)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        margin: '0 auto 12px',
                        color: '#10b981'
                    }}>
                        <Camera size={26} />
                    </div>
                    <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 800, color: '#ffffff' }}>
                        Camera Permission Required
                    </h3>
                    <p style={{ margin: '0 0 16px', fontSize: '0.8rem', color: '#cbd5e1', lineHeight: 1.45 }}>
                        {cameraError || 'Live Camera chalu karne ke liye App Settings me Camera Allow karein ya niche button dabayein.'}
                    </p>
                    <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
                        <button
                            type="button"
                            onClick={startCamera}
                            style={{
                                background: '#10b981',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '12px',
                                padding: '10px 16px',
                                fontSize: '0.82rem',
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                cursor: 'pointer'
                            }}
                        >
                            <RefreshCw size={15} /> Enable Live Camera
                        </button>
                        <button
                            type="button"
                            onClick={() => nativeCameraInputRef.current?.click()}
                            style={{
                                background: '#6366f1',
                                color: '#ffffff',
                                border: 'none',
                                borderRadius: '12px',
                                padding: '10px 16px',
                                fontSize: '0.82rem',
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                cursor: 'pointer'
                            }}
                        >
                            <Camera size={15} /> Open Phone Camera
                        </button>
                    </div>
                </div>
            )}

            {/* 🌟 Top Status Bar & Official Brand Logo */}
            <div className="staff-camera-topbar">
                <div style={{ background: '#ffffff', padding: '3px 8px', borderRadius: '10px', display: 'flex', alignItems: 'center', boxShadow: '0 2px 10px rgba(0,0,0,0.3)', flexShrink: 0 }}>
                    <img src={HIRA_LOGO} alt="HIRA Advertising" style={{ height: '22px', width: 'auto', display: 'block', objectFit: 'contain' }} />
                </div>
                <button 
                    type="button" 
                    className={`staff-camera-pill ${lastGps?.latitude ? 'ready' : 'gps-warning'}`}
                    onClick={() => !lastGps?.latitude && setIsGpsPromptOpen(true)}
                >
                    {lastGps?.latitude ? <MapPin size={16} /> : <MapPinOff size={16} />}
                    <span>{gpsLabel}</span>
                </button>
                <button 
                    type="button"
                    className={`staff-camera-pill ${isOnline ? 'ready' : 'offline'}`}
                    onClick={() => !isOnline && setIsOnline(navigator.onLine)}
                >
                    {isOnline ? <RefreshCw size={16} className={isUploading ? 'spin' : ''} /> : <WifiOff size={16} />}
                    <span>{isOnline ? 'Online' : 'Offline'}</span>
                </button>
                <button
                    type="button"
                    className={`staff-camera-pill voice-pill ${!isVoiceMuted ? 'active' : 'muted'}`}
                    onClick={() => {
                        unlockAudio();
                        setIsVoiceMuted(prev => {
                            const next = !prev;
                            if (next) {
                                stopOfflineVoice();
                            } else {
                                playChime('active');
                                speakOfflineVoice('Voice Guide active hai.');
                            }
                            return next;
                        });
                    }}
                    title={isVoiceMuted ? 'Unmute Voice Guide' : 'Mute Voice Guide'}
                >
                    {!isVoiceMuted ? <Volume2 size={16} className="voice-pulse-icon" /> : <VolumeX size={16} />}
                    <span>{!isVoiceMuted ? 'Voice ON' : 'Muted'}</span>
                </button>
            </div>

            {/* 📶 QuickMart Offline Alert Banner */}
            {!isOnline && (
                <div className="staff-offline-card animate-in">
                    <div className="offline-card-left">
                        <div className="offline-icon-wrap">
                            <WifiOff size={20} />
                        </div>
                        <div className="offline-text">
                            <div className="offline-tag">⚠️ Internet Band Hai / Offline Mode</div>
                            <strong>Mobile Data ya Wi-Fi On Karein</strong>
                            <p>Photos phone me surakshit save hain. Internet aate hi automatic Cloud Storage & History me sync ho jayengi.</p>
                        </div>
                    </div>
                    <button 
                        type="button" 
                        className="offline-retry-btn"
                        onClick={() => {
                            setIsOnline(navigator.onLine);
                            if (navigator.onLine) flushQueue();
                        }}
                    >
                        <RefreshCw size={14} className={isUploading ? 'spin' : ''} />
                        <span>Retry</span>
                    </button>
                </div>
            )}

            {/* 🚨 Mandatory GPS Location Prompt Modal */}
            {isGpsPromptOpen && (
                <div className="staff-gps-modal-overlay">
                    <div className="staff-gps-modal animate-in">
                        <div className="gps-modal-icon-wrap">
                            <div className="gps-modal-pulse-ring"></div>
                            <MapPin size={38} className="gps-modal-pin-icon" />
                        </div>
                        <h3>Location (GPS) On Karein</h3>
                        <p>
                            Hoarding photo ko <strong>300-meter GPS geofence</strong> se auto-detect karke Admin Review queue me bhejne ke liye aapke phone ka GPS On hona zaroori hai.
                        </p>

                        {gpsError && (
                            <div className="gps-modal-error-note">
                                <AlertCircle size={16} />
                                <span>{gpsError}</span>
                            </div>
                        )}

                        <div className="gps-modal-steps">
                            <div className="gps-step">
                                <span className="step-num">1</span>
                                <span>Phone ke notification panel se <strong>Location / GPS ON</strong> karein.</span>
                            </div>
                            <div className="gps-step">
                                <span className="step-num">2</span>
                                <span>Niche diye gaye button par click karke <strong>Allow</strong> dabayein.</span>
                            </div>
                        </div>

                        <button 
                            type="button" 
                            className="gps-modal-action-btn"
                            onClick={handleEnableLocation}
                            disabled={isGpsLoading}
                        >
                            {isGpsLoading ? (
                                <>
                                    <RefreshCw size={18} className="spin" />
                                    <span>GPS Signal Finding...</span>
                                </>
                            ) : (
                                <>
                                    <Navigation size={18} />
                                    <span>Turn On / Allow Location</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}

            {/* ⚡ Live AI Geofenced Match Banner */}
            {matchBanner && (
                <div className={`staff-match-banner ${matchBanner.warning ? 'warning' : 'success'}`} onClick={() => setMatchBanner(null)}>
                    {matchBanner.warning ? (
                        <>
                            <AlertCircle size={24} className="banner-icon" />
                            <div className="banner-text">
                                <strong>Manual Review Needed</strong>
                                <span>{matchBanner.message}</span>
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="banner-check-circle">
                                <Check size={18} />
                            </div>
                            <div className="banner-text">
                                <div className="banner-tag">
                                    <Sparkles size={13} /> REVIEW QUEUED (≤300m)
                                </div>
                                <strong className="banner-site-name">{matchBanner.siteName}</strong>
                                <div className="banner-meta">
                                    <span className={`status-pill ${matchBanner.status === 'Occupied' ? 'occupied' : 'available'}`}>
                                        {matchBanner.status}
                                    </span>
                                    <span>• {matchBanner.distance}m away</span>
                                    <span>• {latestStillPending ? 'Saved on device' : 'Upload captured'}</span>
                                </div>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* 📊 Counts Display */}
            <div className="staff-camera-counts">
                <div>
                    <CheckCircle2 size={18} />
                    <strong>{uploadedCount}</strong>
                    <span>Uploaded</span>
                </div>
                <button type="button" className="staff-queue-action"
                    disabled={!pendingCount || !isOnline || isUploading}
                    onClick={flushQueue} aria-label={`Retry upload of ${pendingCount} pending photos`}>
                    <RefreshCw size={18} className={isUploading ? 'spin' : ''} />
                    <strong>{pendingCount}</strong>
                    <span>{isUploading ? 'Uploading…' : pendingCount ? (isOnline ? 'Retry sync' : 'On device') : 'All synced'}</span>
                </button>
                {pendingCount > 0 && <button className="staff-queue-link" type="button" onClick={() => {
                    queueDialog.current.showModal();
                    setQueueOpen(true);
                }}>View queue</button>}
                {syncError && pendingCount > 0 && <p className="staff-sync-error" role="status">{syncError}</p>}
            </div>

            <dialog ref={queueDialog} className="staff-queue-dialog" aria-labelledby="staff-queue-title" onClose={() => setQueueOpen(false)}>
                <header>
                    <h2 id="staff-queue-title">Pending uploads ({pendingCount})</h2>
                    <button type="button" onClick={() => queueDialog.current.close()}>Close</button>
                </header>
                {pendingCount === 0 ? <p>All photos synced.</p> : <ol>
                    {queueItems.map(item => <li key={item.id}>
                        <strong>{item.matchedSite || 'Site awaiting review'}</strong>
                        <time dateTime={item.capturedAt}>{new Date(item.capturedAt).toLocaleString()}</time>
                    </li>)}
                </ol>}
                {syncError && <p role="status">{syncError}</p>}
                <button type="button" disabled={!isOnline || isUploading || !pendingCount} onClick={flushQueue}>
                    {isUploading ? 'Uploading…' : isOnline ? 'Sync pending photos' : 'Waiting for connection'}
                </button>
            </dialog>

            {/* 🧭 Live Heads-Up Display (HUD): Nearest Site, Distance, Compass Facing, GPS */}
            <div className="staff-hud-container">
                <div className={`staff-hud-card ${liveNearest?.isLocked ? 'locked' : ''}`}>
                    <div className="staff-hud-header">
                        <div className="staff-hud-target">
                            <span className="staff-hud-pin-icon">📍</span>
                            <div className="staff-hud-site-info">
                                <strong className="staff-hud-site-name">
                                    {liveNearest ? liveNearest.siteName : (lastGps?.latitude ? 'Scanning nearby hoardings...' : 'Waiting for GPS...')}
                                </strong>
                                {liveNearest?.locality && (
                                    <span className="staff-hud-site-sub">
                                        {liveNearest.locality}{liveNearest.city ? `, ${liveNearest.city}` : ''}
                                    </span>
                                )}
                            </div>
                        </div>
                        {liveNearest && (
                            <div className={`staff-hud-dist-badge ${liveNearest.isLocked ? 'in-range' : 'out-range'}`}>
                                <Navigation size={13} className={liveNearest.isLocked ? 'dist-pulse' : ''} />
                                <span>{liveNearest.distance}m</span>
                            </div>
                        )}
                    </div>

                    <div className="staff-hud-metrics">
                        {/* 1. Digital Compass Facing */}
                        <div className="staff-hud-metric-item">
                            <Compass size={14} className="hud-metric-icon compass-icon" />
                            <div className="hud-metric-text">
                                <span className="hud-metric-label">Compass Facing</span>
                                <strong className="hud-metric-val">
                                    {compassHeading ? `${compassHeading.direction} (${compassHeading.degrees}°)` : '0° N'}
                                </strong>
                            </div>
                        </div>

                        {/* 2. Site Traffic Facing */}
                        <div className="staff-hud-metric-item">
                            <Navigation size={14} className="hud-metric-icon traffic-icon" />
                            <div className="hud-metric-text">
                                <span className="hud-metric-label">Traffic Facing</span>
                                <strong className="hud-metric-val">
                                    {liveNearest?.trafficFacing || 'Bidirectional'}
                                </strong>
                            </div>
                        </div>

                        {/* 3. Live High-Precision GPS Coordinates */}
                        <div className="staff-hud-metric-item hud-span-full">
                            <MapPin size={14} className="hud-metric-icon gps-icon" />
                            <div className="hud-metric-text">
                                <span className="hud-metric-label">Live GPS Fix</span>
                                <span className="hud-metric-coords">
                                    {lastGps?.latitude ? `${lastGps.latitude.toFixed(6)}, ${lastGps.longitude.toFixed(6)}${lastGps.accuracy ? ` (±${Math.round(lastGps.accuracy)}m)` : ''}` : 'Acquiring GPS fix...'}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* 📸 Bottom Shutter Controls */}
            <div className="staff-camera-bottom">
                <div
                    className="staff-latest-preview"
                    onClick={() => !cameraReady && nativeCameraInputRef.current?.click()}
                    title="Latest Capture / Tap for Native Camera"
                    style={{ cursor: 'pointer' }}
                >
                    {lastCapture?.preview ? <img src={lastCapture.preview} alt="Latest capture" /> : <Camera size={24} />}
                </div>

                <button
                    type="button"
                    className={`staff-shutter ${isCapturing || isAiMatching ? 'capturing' : ''} ${!lastGps?.latitude ? 'gps-waiting' : ''}`}
                    onClick={() => capturePhoto()}
                    disabled={isCapturing}
                    aria-label="Capture site photo"
                >
                    <span />
                </button>

                <button
                    type="button"
                    className="staff-undo-button"
                    onClick={undoLastCapture}
                    disabled={!latestStillPending}
                    aria-label="Undo latest photo"
                >
                    <RotateCcw size={24} />
                    <span>Undo</span>
                </button>
            </div>
        </main>
    );
};

export default StaffUpload;
