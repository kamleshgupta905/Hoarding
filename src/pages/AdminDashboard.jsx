import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    LayoutDashboard, Database, FileUp, Settings,
    Scissors,
    FileText, LogOut, Search, Eye, EyeOff,
    TrendingUp, MapPin, CheckCircle, Smartphone, AlertCircle,
    Bell, HelpCircle, Plus, Filter, Download,
    MessageSquare, Mail, User, Users, Package, ShoppingBag, BarChart2, FolderTree, Calendar, CheckSquare,
    MoreVertical, ExternalLink, ShieldCheck, Menu, X, UploadCloud, RefreshCw, XCircle, Share2, Trash2, Camera, Table2, Save, Undo2, Redo2, FileDown, Copy, Timer, Clock, Clock3, PanelLeftClose, PanelLeftOpen, Maximize2, Minimize2,
    BarChart3, PieChart, Activity, Sparkles, ArrowUpRight, Layers, Compass, DollarSign, Award, Flame, Check, ChevronRight, ChevronDown, ChevronUp, Monitor, QrCode, Printer, BookOpen,
    Radio, Signal, Globe, Crosshair, CheckCircle2, Navigation,
    Star, FileSpreadsheet, Presentation, Loader2, AlertTriangle, Info, ArrowUpCircle,
    Edit3, ArrowRightLeft, RotateCcw
} from 'lucide-react';
import { analyzeHoardingImage, extractSiteCoordinates, generateVisualLandmarksWithGemini, resolveTwinSiteFacingWithGemini } from '../services/aiService';
import { fetchHoardings, compressImage, syncToGoogleSheet, exportProposalExcel, PROPOSAL_COLUMNS, getImageUrl, downloadHoardingImage, fetchStaffUploads, reviewStaffPhoto, detectStaffPhotoOrientation, fetchSheetGrid, saveSheetGrid, addDeletedSite, addDeletedSites, parseHistoryString, saveLocalBooking, clearLocalBooking, recordSiteBooking, removeSiteBooking, getSiteBookingKeys, getSiteBookingSlots, checkBookingConflict, calculateProRataRental, resolveSiteLiveStatus, saveSiteBookingSlots, recordSiteHistory, getLocalHistory, getDirectDriveLink, parseCellImageUrls, addDeletedHistoryUrl, isHistoryUrlDeleted, removeSiteHistory, getExpiringSites, parseBookingDate, clearAllLocalBookingsAndCaches, clearLocalBookingsForCity, clearLocalBookingsForSite, normalizeCityName, overrideSiteBookingSlot, getDisplacedBookingSlots, saveDisplacedBookingSlots, removeDisplacedSlot, updateSiteBookingSlot, shiftBookingSlotToSite, restoreOverriddenSlot, recordLocalSiteEdit } from '../services/dataService';
import { publishRealtimeMutation } from '../services/firebaseService';
import { generateMasterMediaPlanPptx } from '../services/presentationService';
import ImageLightbox from '../components/ImageLightbox';
import DriveImage from '../components/DriveImage';
import RenewalAlertRadar from '../components/RenewalAlertRadar';
import BulkBookingWizard from '../components/BulkBookingWizard';
import HeaderSitesUploadModal from '../components/HeaderSitesUploadModal';
import StarredBulkBookingModal from '../components/StarredBulkBookingModal';
import StarredMapModal from '../components/StarredMapModal';
import SlotEditModal from '../components/SlotEditModal';
import ShiftSlotModal from '../components/ShiftSlotModal';
import { appConfirm, appToast } from '../components/ToastContext';
import { clearAdminSession, getAdminSession, getStaffUploadLink, postDirect } from '../services/secureApi';
import { isInternalHeader } from '../core/hoardingSchema';
import { blobToDataUrl, prepareImageOrientation } from '../core/imageOrientation';
import { parsePptx, releasePptxPreviews, blobToBase64 } from '../core/pptxEngine';
import { HIRA_LOGO } from '../assets/hiraLogoData';
import { 
    AnimatedCounter, 
    QuickMartDonutChart, 
    QuickMartTopLocationsChart 
} from '../components/ExecutiveCharts';
import { motion, AnimatePresence } from 'motion/react';
import SystemGuide from './SystemGuide';
import krishnaAvatar from '../assets/krishna_avatar.jpg';
import './AdminDashboard.css';
import GeoRadiusSelector from '../components/dashboard/GeoRadiusSelector';
import AdminSettingsModal from '../components/dashboard/AdminSettingsModal';
import AdminSheetEditorTab from '../components/dashboard/AdminSheetEditorTab';
import AdminAiToolsTab from '../components/dashboard/AdminAiToolsTab';
import AdminStaffReviewTab from '../components/dashboard/AdminStaffReviewTab';
import AdminInventoryTab from '../components/dashboard/AdminInventoryTab';
import AdminBookingsLeadsTab from '../components/dashboard/AdminBookingsLeadsTab';
import AdminDownloadAppTab, { StaffPinpointMapModal } from '../components/dashboard/AdminDownloadAppTab';
import AdminQuickBookingModal from '../components/dashboard/AdminQuickBookingModal';
import { useInventoryStore } from '../stores/inventoryStore';
import { calculateDistance, calculateSiteBearing } from '../services/geoService';
import { matchesAllKeywordsFuzzy, matchesKeywordFuzzy } from '../core/fuzzySearch';
import { APP_VERSION, APP_BUILD_DATE } from '../version';
import { checkForAppUpdates } from '../services/appUpdater';

const SHEET_HISTORY_LIMIT = 30;
const HIDDEN_SHEET_COLUMN_LETTERS = new Set(['T', 'W', 'X', 'Y', 'Z']);

const wait = (milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds));

const readFileAsDataUrl = (file, onProgress) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The selected file could not be read.'));
    reader.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
});

const formatProcessingTime = (seconds) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`;
};

const estimateUploadDuration = (file, type) => {
    const sizeInMb = Math.max(1, Math.ceil(file.size / (1024 * 1024)));
    if (type === 'excel') {
        return sizeInMb <= 2 ? '30-60 seconds' : `about ${Math.min(3, sizeInMb)} minutes`;
    }
    return sizeInMb <= 8 ? '1-2 minutes' : `about ${Math.min(8, Math.max(2, Math.ceil(sizeInMb / 4)))} minutes`;
};

// MultiSelectFilter extracted to ../components/dashboard/MultiSelectFilter.jsx

// 📅 2-Day (48 Hours) Auto-Purge for Unmatched Photos
const TWO_DAYS_MS = 48 * 3600 * 1000;
const isOlderThan2Days = (time) => {
    if (!time) return false;
    const ts = new Date(time).getTime();
    return !isNaN(ts) && (Date.now() - ts > TWO_DAYS_MS);
};

const SEARCH_CATEGORY_OPTIONS = [
    { id: 'all', label: 'All Fields' },
    { id: 'location', label: 'Site / Location' },
    { id: 'city', label: 'City / Market' },
    { id: 'locality', label: 'Locality / Area' },
    { id: 'client', label: 'Client / Booked By' },
    { id: 'media', label: 'Media Format' },
    { id: 'facing', label: 'Facing / Direction' },
    { id: 'size', label: 'Size / Dimension' },
    { id: 'price', label: 'Rental Price' },
    { id: 'status', label: 'Status' },
    { id: 'sl', label: 'S.No / ID' }
];

/**
 * 📐 Matches site dimensions against user dimension query like "40*10", "40x10", "40 * 10", "10*40", "40X10", "40×10"
 */
const matchSiteDimension = (site, d1, d2) => {
    if (!site || !d1 || !d2) return false;
    const num1 = parseFloat(d1);
    const num2 = parseFloat(d2);
    if (isNaN(num1) || isNaN(num2) || num1 <= 0 || num2 <= 0) return false;

    // 1. Direct Width & Height numeric fields
    const siteW = parseFloat(String(site.Width || site["Width"] || '').replace(/[^0-9.]/g, ''));
    const siteH = parseFloat(String(site.Height || site["Height"] || '').replace(/[^0-9.]/g, ''));
    if (!isNaN(siteW) && !isNaN(siteH) && siteW > 0 && siteH > 0) {
        if ((siteW === num1 && siteH === num2) || (siteW === num2 && siteH === num1)) {
            return true;
        }
    }

    // 2. Parse Size/Dimension string, e.g. "40 x 10", "40*10", "40' x 10'", "40FT X 10FT", "10 X 40"
    const sizeStr = String(site.Size || site["Size"] || site.Dimensions || site["Dimensions"] || site["Total SQ.ft"] || site["Total Sq. Ft"] || '');
    if (sizeStr) {
        const dimRegex = /(\d+(?:\.\d+)?)\s*(?:ft|'|foot|feet|mtr|m)?\s*[*xX×]\s*(\d+(?:\.\d+)?)\s*(?:ft|'|foot|feet|mtr|m)?/i;
        const match = sizeStr.match(dimRegex);
        if (match) {
            const sw = parseFloat(match[1]);
            const sh = parseFloat(match[2]);
            if ((sw === num1 && sh === num2) || (sw === num2 && sh === num1)) {
                return true;
            }
        }

        // Also check if both dimension numbers appear as distinct numbers in size string
        const hasD1 = new RegExp('(^|[^0-9.])' + num1 + '([^0-9.]|$)').test(sizeStr);
        const hasD2 = new RegExp('(^|[^0-9.])' + num2 + '([^0-9.]|$)').test(sizeStr);
        if (hasD1 && hasD2) {
            return true;
        }
    }

    return false;
};

const AdminDashboard = ({ hoardings = [], setHoardings = () => {} }) => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const [activeTab, setActiveTabState] = useState(() => {
        const urlTab = searchParams.get('tab');
        if (urlTab) return urlTab;
        const saved = localStorage.getItem('adhoardings_active_tab');
        if (!saved || saved === 'inventory' || saved === 'proposal-builder') {
            try { localStorage.setItem('adhoardings_active_tab', 'dashboard'); } catch {}
            return 'dashboard';
        }
        return saved;
    });
    const setActiveTab = useCallback((tab) => {
        setActiveTabState(tab);
        try { localStorage.setItem('adhoardings_active_tab', tab); } catch {}
        if (searchParams.get('tab') && searchParams.get('tab') !== tab) {
            setSearchParams({}, { replace: true });
        }
    }, [searchParams, setSearchParams]);

    useEffect(() => {
        const urlTab = searchParams.get('tab');
        if (urlTab) {
            setActiveTabState(urlTab);
            try { localStorage.setItem('adhoardings_active_tab', urlTab); } catch {}
        }
    }, [searchParams]);

    useEffect(() => {
        const handleSwitchTab = (e) => {
            const nextTab = e?.detail?.tab;
            if (nextTab) setActiveTab(nextTab);
        };
        window.addEventListener('admin:switch-tab', handleSwitchTab);
        return () => window.removeEventListener('admin:switch-tab', handleSwitchTab);
    }, [setActiveTab]);
    const [quickBookingTarget, setQuickBookingTarget] = useState(null); // { site, clientName, startDate, endDate }
    const [searchTerm, setSearchTerm] = useState('');
    const { geoRadius } = useInventoryStore();

    // 🚨 Live Expiring Renewal Alerts Count (<= 15 Days or Overdue)
    const expiringAlertsCount = useMemo(() => {
        return getExpiringSites(hoardings, 15).length;
    }, [hoardings]);

    const handleOpenRenewalBooking = useCallback((site) => {
        if (!site) return;
        const currentEnd = site.BookingEnd;
        let nextStart = new Date().toISOString().split('T')[0];
        if (currentEnd) {
            const d = new Date(currentEnd);
            if (!isNaN(d.getTime())) {
                d.setDate(d.getDate() + 1);
                nextStart = d.toISOString().split('T')[0];
            }
        }
        const nextEndDate = new Date(new Date(nextStart).getTime() + 30 * 86400000).toISOString().split('T')[0];
        setQuickBookingTarget({
            site,
            clientName: site.BookedBy || site['Booked By'] || '',
            startDate: nextStart,
            endDate: nextEndDate
        });
    }, []);

    const [inventorySearchCategories, setInventorySearchCategories] = useState(['all']);
    const [isSearchCategoryDropdownOpen, setIsSearchCategoryDropdownOpen] = useState(false);
    const [isSyncingBookingsToCloud, setIsSyncingBookingsToCloud] = useState(false);

    const toggleSearchCategory = (catId) => {
        setInventorySearchCategories(prev => {
            const list = Array.isArray(prev) ? [...prev] : ['all'];
            if (catId === 'all') {
                return ['all'];
            }
            let next = list.filter(c => c !== 'all');
            if (next.includes(catId)) {
                next = next.filter(c => c !== catId);
            } else {
                next.push(catId);
            }
            if (next.length === 0) {
                return ['all'];
            }
            return next;
        });
    };
    const [inventoryCityFilter, setInventoryCityFilter] = useState(['All']);
    const [inventoryStatusFilter, setInventoryStatusFilter] = useState('All');
    const [filterStartDate, setFilterStartDate] = useState('');
    const [filterEndDate, setFilterEndDate] = useState('');
    const [inventoryLocalityFilter, setInventoryLocalityFilter] = useState(['All']);
    const [inventoryMediaFilter, setInventoryMediaFilter] = useState(['All']);
    const [inventorySizeFilter, setInventorySizeFilter] = useState(['All']);
    const [inventoryCategoryFilter, setInventoryCategoryFilter] = useState(['All']);
    const [inventoryPriceFilter, setInventoryPriceFilter] = useState('All');
    const [isInventoryFilterOpen, setIsInventoryFilterOpen] = useState(false);
    const [toast, setToast] = useState(null); // { message: string, type: 'success' | 'error' | 'info' }

    const showToast = (message, type = 'success') => {
        setToast({ message, type });
        setTimeout(() => {
            setToast(current => (current && current.message === message ? null : current));
        }, 4000);
    };

    const [isLoading, setIsLoading] = useState(false);
    const [fileProcessing, setFileProcessing] = useState(null);
    const [processingSeconds, setProcessingSeconds] = useState(0);
    const [uploadNotice, setUploadNotice] = useState(null);
    const [reviewNotice, setReviewNotice] = useState(null);
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => localStorage.getItem('adhoardings_sidebar_collapsed') === 'true');
    const [isSheetFullscreen, setIsSheetFullscreen] = useState(false);

    // Script URL & API Configuration
    const [scriptUrl] = useState('https://script.google.com/macros/s/AKfycbwmtW7Y71md_XoIk8A0JWrsWKSN-YuFgCcdahe5R56mADlGtH-t9Pj98YhPt3-Z1DoI5g/exec');
    // const API_KEY = '...'; // Removed hardcoded key in favor of VITE_OPENAI_API_KEY in .env
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [updateCheckStatus, setUpdateCheckStatus] = useState(null);
    const [isClearingCache, setIsClearingCache] = useState(false);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isBulkBookingOpen, setIsBulkBookingOpen] = useState(false);
    const [selectedHoarding, setSelectedHoarding] = useState(null);
    const [formData, setFormData] = useState({});
    const [editingSlotTarget, setEditingSlotTarget] = useState(null);
    const [shiftingSlotTarget, setShiftingSlotTarget] = useState(null);

    const handleCheckForUpdates = async () => {
        setUpdateCheckStatus({ checking: true, message: 'Checking for latest updates...' });
        try {
            if (window.electronAPI && typeof window.electronAPI.checkForUpdates === 'function') {
                window.electronAPI.checkForUpdates();
                setUpdateCheckStatus({ checking: false, message: 'Desktop update check triggered. Check notifications.' });
                return;
            }
            const res = await checkForAppUpdates();
            if (res.hasUpdate) {
                setUpdateCheckStatus({ 
                    checking: false, 
                    hasUpdate: true, 
                    message: `Naya update available hai: v${res.latestVersion}!`,
                    res 
                });
            } else {
                setUpdateCheckStatus({ 
                    checking: false, 
                    hasUpdate: false, 
                    message: `App bilkul updated hai (v${APP_VERSION}). Latest build active hai.` 
                });
            }
        } catch (err) {
            setUpdateCheckStatus({ checking: false, error: true, message: 'Update check failed: ' + (err.message || 'Network error') });
        }
    };

    const handleClearAppCache = async () => {
        setIsClearingCache(true);
        try {
            if (window.electronAPI && typeof window.electronAPI.clearCache === 'function') {
                await window.electronAPI.clearCache();
                return;
            }
            if ('caches' in window) {
                const cacheNames = await caches.keys();
                await Promise.all(cacheNames.map(name => caches.delete(name)));
            }
            if (navigator.serviceWorker) {
                const registrations = await navigator.serviceWorker.getRegistrations();
                for (const reg of registrations) {
                    await reg.unregister();
                }
            }
            try {
                localStorage.removeItem('adh_last_update_check');
                localStorage.removeItem('adh_installed_version');
                localStorage.removeItem('last_hoardings_update');
                localStorage.removeItem('staff_photo_uploaded_count');
                sessionStorage.clear();
            } catch {}

            appToast.success('Cache successfully cleared! Fresh app load ho raha hai...');
            setTimeout(() => {
                window.location.reload(true);
            }, 600);
        } catch (err) {
            console.error('Clear cache error:', err);
            setIsClearingCache(false);
            appToast.error('Cache clear failed: ' + (err.message || 'Unknown error'));
        }
    };

    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [isGeneratingLandmarks, setIsGeneratingLandmarks] = useState(false);
    const [landmarkProgress, setLandmarkProgress] = useState({ current: 0, total: 0 });

    // 🛡️ Type-safe helper: check if a value is a valid non-blob URL
    const isNonBlobUrl = (val) => {
        if (!val) return false;
        if (typeof val === 'string') {
            const trimmed = val.trim();
            return (trimmed.startsWith('http://') || trimmed.startsWith('https://')) && !trimmed.startsWith('data:image/') && trimmed.length < 3000;
        }
        if (typeof val === 'object') {
            const inner = typeof val.url === 'string' ? val.url : (typeof val.preview === 'string' ? val.preview : '');
            const trimmed = (inner || '').trim();
            return (trimmed.startsWith('http://') || trimmed.startsWith('https://')) && !trimmed.startsWith('data:image/') && trimmed.length < 3000;
        }
        return false;
    };

    // 🛡️ Type-safe helper: extract clean string URL from primitive or object
    const getSafeStringUrl = (val) => {
        if (!val) return '';
        if (typeof val === 'string') return val;
        if (typeof val === 'object') {
            if (typeof val.url === 'string') return val.url;
            if (typeof val.preview === 'string') return val.preview;
        }
        return '';
    };

    // 🛡️ Helper: Safely resolve persistent proof preview even if blob URL died after page reload
    const getPersistentProofUrl = (img = {}) => {
        try {
            if (!img || typeof img !== 'object') return '';
            const pp = getSafeStringUrl(img.persistentPreview);
            if (isNonBlobUrl(pp)) return pp;

            const uu = getSafeStringUrl(img.uploadedUrl);
            if (isNonBlobUrl(uu)) return uu;

            const pv = getSafeStringUrl(img.preview);
            if (isNonBlobUrl(pv)) return pv;

            const raw = localStorage.getItem('adh_local_history');
            if (!raw) return '';
            const localHistMap = JSON.parse(raw);
            if (!localHistMap || typeof localHistMap !== 'object') return '';

            const keysToTry = [];
            if (img.sl) keysToTry.push(String(img.sl).trim().toLowerCase());
            if (img.matchedSiteId) keysToTry.push(String(img.matchedSiteId).trim().toLowerCase());
            if (img.matchedLocation && img.facing) {
                keysToTry.push(`${String(img.matchedLocation).trim().toLowerCase()}_${String(img.facing).trim().toLowerCase()}`);
            }
            if (img.matchedLocation) {
                keysToTry.push(String(img.matchedLocation).trim().toLowerCase());
            }

            for (const k of keysToTry) {
                const list = localHistMap[k];
                if (Array.isArray(list) && list.length > 0) {
                    for (const item of list) {
                        const candidate = getSafeStringUrl(item);
                        if (isNonBlobUrl(candidate)) return candidate;
                    }
                }
            }
        } catch (err) {
            console.warn('getPersistentProofUrl notice:', err);
        }

        return '';
    };

    // 🛡️ Helper: Extract Google Drive Unique File ID from any Drive link
    const extractDriveId = (url) => {
        if (!url || typeof url !== 'string') return '';
        const clean = url.split('|')[0].trim();
        const match = clean.match(/lh3\.googleusercontent\.com\/d\/([^/?#\s|]+)/) ||
                      clean.match(/\/file\/d\/([^/?#\s|]+)/) ||
                      clean.match(/[?&]id=([^&#/\s|]+)/) ||
                      clean.match(/\/d\/([^/?#\s|]+)/);
        return match ? match[1] : '';
    };

    // ⏱️ Safe timestamp parser: reliably converts ISO strings, dates, and unix seconds/millis to timestamp number
    const parseSafeTimestamp = (val) => {
        if (!val) return 0;
        if (typeof val === 'number') {
            return val < 10000000000 ? val * 1000 : val;
        }
        const num = Number(val);
        if (!isNaN(num) && num > 1000000000) {
            return num < 10000000000 ? num * 1000 : num;
        }
        const parsed = new Date(val).getTime();
        return (!isNaN(parsed) && parsed > 1000000000) ? parsed : 0;
    };

    // ⏱️ 7-Day Rolling Retention Window for Daily Updates & Proofs (prevents premature auto-expiration)
    const DAILY_UPDATES_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

    // 📸 Daily Proof Upload State (Persists in localStorage + hydrates from cloud hoardings ExecutionHistory)
    const [dailyImages, setDailyImages] = useState(() => {
        try {
            const raw = localStorage.getItem('adh_daily_proof_images');
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return [];

            // Load dismissed items from localStorage (strictly by exact fileId, URL, or card ID - NEVER by site SL)
            let dismissedKeys = new Set();
            let dismissedFileIds = new Set();
            try {
                const rawDismissed = localStorage.getItem('adh_dismissed_daily_proofs');
                if (rawDismissed) {
                    const parsedD = JSON.parse(rawDismissed);
                    if (Array.isArray(parsedD)) {
                        const cutoff = Date.now() - DAILY_UPDATES_RETENTION_MS;
                        parsedD.filter(d => (parseSafeTimestamp(d?.time) || 0) > cutoff).forEach(d => {
                            if (d?.url) dismissedKeys.add(d.url);
                            if (d?.directUrl) dismissedKeys.add(d.directUrl);
                            if (d?.id) dismissedKeys.add(d.id);
                            if (d?.fileId) dismissedFileIds.add(d.fileId);
                        });
                    }
                }
            } catch {}

            const cutoff = Date.now() - DAILY_UPDATES_RETENTION_MS;
            const seenCardKeys = new Set();
            const valid = [];

            for (const item of parsed) {
                if (!item || typeof item !== 'object') continue;
                const itemTs = parseSafeTimestamp(item.timestamp) || Date.now();
                if (itemTs <= cutoff) continue;

                const fileId = extractDriveId(item.uploadedUrl || item.preview || item.persistentPreview);
                const url = getSafeStringUrl(item.uploadedUrl || item.persistentPreview || item.preview);

                // Check if user explicitly dismissed this specific photo
                if (fileId && dismissedFileIds.has(fileId)) continue;
                if (url && (dismissedKeys.has(url) || isHistoryUrlDeleted(url))) continue;
                if (item.id && dismissedKeys.has(item.id)) continue;

                // De-duplicate ONLY by exact photo identity (fileId, URL, or card id) — preserve multiple photos of the same site!
                const cardKey = fileId || url || item.id;
                if (cardKey) {
                    if (seenCardKeys.has(cardKey)) continue;
                    seenCardKeys.add(cardKey);
                }

                const persistent = isNonBlobUrl(item.persistentPreview)
                    ? getSafeStringUrl(item.persistentPreview)
                    : isNonBlobUrl(item.uploadedUrl)
                    ? getSafeStringUrl(item.uploadedUrl)
                    : isNonBlobUrl(item.preview)
                    ? getSafeStringUrl(item.preview)
                    : getPersistentProofUrl(item);

                // If marked uploaded but has no usable preview or url at all, skip phantom
                if (item.uploaded && !persistent && !item.preview) continue;

                valid.push({
                    ...item,
                    id: item.id || `proof_${itemTs}_${item.sl || Math.random().toString(36).substr(2, 6)}`,
                    fileName: item.fileName || '',
                    fileSize: item.fileSize || 0,
                    uploadMode: item.uploadMode || 'history_only',
                    preview: persistent || getSafeStringUrl(item.preview) || '',
                    persistentPreview: persistent || '',
                    uploadedUrl: persistent || getSafeStringUrl(item.uploadedUrl) || '',
                    timestamp: itemTs
                });
            }

            if (valid.length !== parsed.length) {
                try { localStorage.setItem('adh_daily_proof_images', JSON.stringify(valid)); } catch {}
            }
            return valid;
        } catch (err) {
            console.warn('Daily proof images load notice:', err);
            return [];
        }
    });

    // ☁️ Helper: Hydrate Daily Images from cloud Hoardings History (Enables 2-Way Real-Time Web ⇄ Desktop Sync)
    const hydrateDailyImagesFromHoardings = useCallback((hoardingsList) => {
        if (!Array.isArray(hoardingsList) || hoardingsList.length === 0) return;

        // Load dismissed items from localStorage (strictly by exact fileId, URL, or card ID)
        let dismissedKeys = new Set();
        let dismissedFileIds = new Set();
        try {
            const rawDismissed = localStorage.getItem('adh_dismissed_daily_proofs');
            if (rawDismissed) {
                const parsed = JSON.parse(rawDismissed);
                if (Array.isArray(parsed)) {
                    const cutoff = Date.now() - DAILY_UPDATES_RETENTION_MS;
                    parsed.filter(d => (parseSafeTimestamp(d?.time) || 0) > cutoff).forEach(d => {
                        if (d?.url) dismissedKeys.add(d.url);
                        if (d?.directUrl) dismissedKeys.add(d.directUrl);
                        if (d?.id) dismissedKeys.add(d.id);
                        if (d?.fileId) dismissedFileIds.add(d.fileId);
                    });
                }
            }
        } catch {}

        const cutoff48h = Date.now() - DAILY_UPDATES_RETENTION_MS;
        const cloudCards = [];
        const seenCloudUrls = new Set();

        hoardingsList.forEach((h, hIdx) => {
            const sl = String(h.SL || h['S. No.'] || h['SL NO'] || '').trim();

            const hist = Array.isArray(h.History) 
                ? h.History 
                : parseHistoryString(h.ExecutionHistory || h.History || '');

            if (!Array.isArray(hist) || hist.length === 0) return;

            const siteLocation = h["Location"] || h["Locality Site Location"] || h["Location "] || '';
            const siteId = h._SiteID || h.UniqueID || h['Unique ID'] || h.ID || '';
            const defaultFacing = h.Facing || h['Traffic View'] || '';

            // Sort history descending by timestamp so newest daily proofs come first
            const sortedHist = [...hist].sort((a, b) => {
                const tA = parseSafeTimestamp(typeof a === 'object' ? (a.timestamp || a.date) : (typeof a === 'string' ? a.split('|')[1] : 0));
                const tB = parseSafeTimestamp(typeof b === 'object' ? (b.timestamp || b.date) : (typeof b === 'string' ? b.split('|')[1] : 0));
                return tB - tA;
            });

            for (let eIdx = 0; eIdx < sortedHist.length; eIdx++) {
                const entry = sortedHist[eIdx];
                const rawUrl = typeof entry === 'object' ? (entry.url || entry.preview || '') : String(entry).split('|')[0].trim();
                if (!rawUrl || rawUrl.startsWith('data:image/')) continue;
                const proofUrl = getDirectDriveLink(rawUrl) || rawUrl;
                if (!proofUrl) continue;

                const fileId = extractDriveId(proofUrl);
                if (dismissedKeys.has(proofUrl) || dismissedKeys.has(rawUrl) || (fileId && dismissedFileIds.has(fileId)) || isHistoryUrlDeleted(proofUrl) || isHistoryUrlDeleted(rawUrl)) {
                    continue;
                }

                // De-duplicate cloud items with exact same URL/fileId across entries
                const dedupeKey = fileId || proofUrl;
                if (seenCloudUrls.has(dedupeKey)) continue;
                seenCloudUrls.add(dedupeKey);

                // Reliably determine the timestamp of the proof entry
                let entryTimestamp = 0;
                if (typeof entry === 'object' && entry !== null) {
                    entryTimestamp = parseSafeTimestamp(entry.timestamp) || parseSafeTimestamp(entry.date);
                } else if (typeof entry === 'string') {
                    const parts = entry.split('|');
                    entryTimestamp = parseSafeTimestamp(parts[1]?.trim());
                }

                // 🚨 STRICT 48-HOUR TTL ENFORCEMENT:
                // Daily Updates is strictly a live rolling 48-hour monitoring window.
                if (!entryTimestamp || entryTimestamp <= cutoff48h) {
                    continue;
                }

                let gpsCoord = null;
                const gpsString = typeof entry === 'object' ? (entry.gps || '') : (typeof entry === 'string' ? entry.split('|')[2] || '' : '');
                if (gpsString) {
                    const parts = gpsString.split(/[,/]+/).map(s => parseFloat(s.trim())).filter(n => !isNaN(n));
                    if (parts.length >= 2) {
                        gpsCoord = { lat: parts[0], lng: parts[1] };
                    }
                } else if (h.Latitude && h.Longitude) {
                    const lat = parseFloat(h.Latitude);
                    const lng = parseFloat(h.Longitude);
                    if (!isNaN(lat) && !isNaN(lng)) {
                        gpsCoord = { lat, lng };
                    }
                }

                cloudCards.push({
                    id: `cloud_${sl || hIdx}_${fileId || entryTimestamp}`,
                    preview: proofUrl,
                    persistentPreview: proofUrl,
                    uploadedUrl: proofUrl,
                    sl: sl,
                    matchedIndex: hIdx,
                    matchedLocation: siteLocation,
                    matchedSiteId: siteId,
                    facing: (typeof entry === 'object' && entry.facing) || defaultFacing,
                    status: (typeof entry === 'object' && entry.status) || h.STATUS || 'Available',
                    confidence: (typeof entry === 'object' && entry.confidence) || 1.0,
                    reasoning: (typeof entry === 'object' && entry.source) || 'Cloud Synced Daily Proof',
                    analysis: (typeof entry === 'object' && entry.analysis) || '',
                    gpsCoord: gpsCoord,
                    distanceM: null,
                    uploaded: true,
                    uploading: false,
                    aiLoading: false,
                    matchFailed: false,
                    timestamp: entryTimestamp,
                    uploadMode: (typeof entry === 'object' && entry.source && entry.source.includes('Campaign')) ? 'replace_master' : 'history_only',
                    cloudSynced: true
                });
            }
        });

        setDailyImages(prev => {
            const existing = Array.isArray(prev) ? prev : [];

            // 1. Process all existing cards: preserve user's local uploads & in-flight items!
            const merged = [];
            const mergedDriveIds = new Set();
            const mergedUrls = new Set();
            const mergedIds = new Set();

            for (const img of existing) {
                if (!img || !img.id) continue;
                // Check dismissal
                const u = img.uploadedUrl || img.preview || img.persistentPreview;
                const fid = extractDriveId(u);
                if (fid && dismissedFileIds.has(fid)) continue;
                if (u && (dismissedKeys.has(u) || isHistoryUrlDeleted(u))) continue;
                if (img.id && dismissedKeys.has(img.id)) continue;

                // Check 48h expiration (preserve active in-flight items)
                const ts = parseSafeTimestamp(img.timestamp) || Date.now();
                if (!img.uploading && !img.aiLoading && ts <= cutoff48h) continue;

                // Check if any cloudCard matches this existing card and enriches it
                const matchingCloud = (fid && cloudCards.find(c => extractDriveId(c.uploadedUrl) === fid)) ||
                                      (u && cloudCards.find(c => c.uploadedUrl === u || c.preview === u)) ||
                                      cloudCards.find(c => c.id === img.id);

                const enriched = matchingCloud ? {
                    ...matchingCloud,
                    ...img,
                    id: img.id,
                    preview: matchingCloud.preview || img.preview,
                    persistentPreview: matchingCloud.persistentPreview || img.persistentPreview,
                    uploadedUrl: matchingCloud.uploadedUrl || img.uploadedUrl,
                    uploaded: true,
                    uploading: false,
                    cloudSynced: true
                } : img;

                merged.push(enriched);
                mergedIds.add(enriched.id);
                if (fid) mergedDriveIds.add(fid);
                if (u) {
                    mergedUrls.add(u);
                    const norm = getDirectDriveLink(u);
                    if (norm) mergedUrls.add(norm);
                }
            }

            // 2. Add any cloud cards not yet represented in existing
            for (const c of cloudCards) {
                if (!c || mergedIds.has(c.id)) continue;
                const fid = extractDriveId(c.uploadedUrl);
                if (fid && mergedDriveIds.has(fid)) continue;
                const normUrl = getDirectDriveLink(c.uploadedUrl) || c.uploadedUrl;
                if (mergedUrls.has(normUrl) || mergedUrls.has(c.uploadedUrl)) continue;

                merged.push(c);
                mergedIds.add(c.id);
                if (fid) mergedDriveIds.add(fid);
                if (c.uploadedUrl) mergedUrls.add(c.uploadedUrl);
                if (normUrl) mergedUrls.add(normUrl);
            }

            // 3. Sort: in-flight first, then newest timestamp first
            merged.sort((a, b) => {
                if ((a.uploading || a.aiLoading) && !(b.uploading || b.aiLoading)) return -1;
                if (!(a.uploading || a.aiLoading) && (b.uploading || b.aiLoading)) return 1;
                const tA = parseSafeTimestamp(a.timestamp) || 0;
                const tB = parseSafeTimestamp(b.timestamp) || 0;
                return tB - tA;
            });

            return merged;
        });
    }, []);

    // 🔄 Automatically hydrate daily images from hoardings whenever cloud data refreshes
    useEffect(() => {
        if (Array.isArray(hoardings) && hoardings.length > 0) {
            hydrateDailyImagesFromHoardings(hoardings);
        }
    }, [hoardings, hydrateDailyImagesFromHoardings]);

    // ⚡ Accelerate live sync when on 'daily-update' tab
    useEffect(() => {
        if (activeTab !== 'daily-update') return;
        if (Array.isArray(hoardings) && hoardings.length > 0) {
            hydrateDailyImagesFromHoardings(hoardings);
        }
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
        }
        const interval = setInterval(() => {
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
            }
        }, 10000);
        return () => clearInterval(interval);
    }, [activeTab, hoardings, hydrateDailyImagesFromHoardings]);

    // ⏱️ Auto-expire Daily Updates older than 7 days in real-time
    useEffect(() => {
        const pruneExpiredDailyImages = () => {
            const cutoff = Date.now() - DAILY_UPDATES_RETENTION_MS;
            setDailyImages(prev => {
                if (!Array.isArray(prev) || prev.length === 0) return prev;
                const filtered = prev.filter(img => {
                    // Always preserve active in-flight uploads that the user is actively working on
                    if (img.uploading || img.aiLoading) return true;
                    const ts = parseSafeTimestamp(img.timestamp) || Date.now();
                    return ts > cutoff;
                });
                if (filtered.length !== prev.length) {
                    try {
                        localStorage.setItem('adh_daily_proof_images', JSON.stringify(filtered));
                    } catch {}
                    return filtered;
                }
                return prev;
            });
        };

        pruneExpiredDailyImages();
        const interval = setInterval(pruneExpiredDailyImages, 60 * 1000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        try {
            if (!Array.isArray(dailyImages)) return;
            const serializable = dailyImages
                .filter(img => img && typeof img === 'object')
                .map(img => {
                    const persistent = isNonBlobUrl(img.persistentPreview)
                        ? getSafeStringUrl(img.persistentPreview)
                        : isNonBlobUrl(img.uploadedUrl)
                        ? getSafeStringUrl(img.uploadedUrl)
                        : isNonBlobUrl(img.preview)
                        ? getSafeStringUrl(img.preview)
                        : getPersistentProofUrl(img);

                    const ts = parseSafeTimestamp(img.timestamp) || Date.now();

                    return {
                        id: img.id || `proof_${ts}_${img.sl || Math.random().toString(36).substr(2, 6)}`,
                        fileName: img.fileName || img.file?.name || '',
                        fileSize: img.fileSize || img.file?.size || 0,
                        preview: persistent || getSafeStringUrl(img.preview) || '',
                        persistentPreview: persistent || '',
                        uploadedUrl: persistent || getSafeStringUrl(img.uploadedUrl) || '',
                        uploadMode: img.uploadMode || 'history_only',
                        sl: img.sl || '',
                        matchedIndex: img.matchedIndex != null ? img.matchedIndex : -1,
                        matchedLocation: img.matchedLocation || null,
                        matchedSiteId: img.matchedSiteId || '',
                        facing: img.facing || '',
                        twinCandidates: Array.isArray(img.twinCandidates) ? img.twinCandidates : null,
                        status: img.status || 'Available',
                        confidence: img.confidence || 0,
                        reasoning: img.reasoning || '',
                        analysis: img.analysis || '',
                        gpsCoord: img.gpsCoord || null,
                        distanceM: img.distanceM != null ? img.distanceM : null,
                        uploaded: Boolean(img.uploaded),
                        uploading: false,
                        matchFailed: Boolean(img.matchFailed),
                        timestamp: ts
                    };
                });
            localStorage.setItem('adh_daily_proof_images', JSON.stringify(serializable));
        } catch (e) {
            console.warn('Could not save daily proof images to localStorage:', e);
        }
    }, [dailyImages]);

    const [dailyUploadMode, setDailyUploadMode] = useState(() => {
        try {
            return localStorage.getItem('adh_daily_upload_mode') || 'history_only';
        } catch {
            return 'history_only';
        }
    });

    const [expandedDailyCards, setExpandedDailyCards] = useState(() => new Set());
    const toggleDailyCardExpand = (idOrIdx) => {
        setExpandedDailyCards(prev => {
            const next = new Set(prev);
            if (next.has(idOrIdx)) {
                next.delete(idOrIdx);
            } else {
                next.add(idOrIdx);
            }
            return next;
        });
    };

    // 🛡️ Strict client-side deduplication for Daily Upload cards on screen
    const displayDailyImages = useMemo(() => {
        if (!Array.isArray(dailyImages)) return [];

        let dismissedKeys = new Set();
        let dismissedFileIds = new Set();
        try {
            const rawDismissed = localStorage.getItem('adh_dismissed_daily_proofs');
            if (rawDismissed) {
                const parsedD = JSON.parse(rawDismissed);
                if (Array.isArray(parsedD)) {
                    const cutoff = Date.now() - DAILY_UPDATES_RETENTION_MS;
                    parsedD.filter(d => (parseSafeTimestamp(d?.time) || 0) > cutoff).forEach(d => {
                        if (d?.url) dismissedKeys.add(d.url);
                        if (d?.directUrl) dismissedKeys.add(d.directUrl);
                        if (d?.id) dismissedKeys.add(d.id);
                        if (d?.fileId) dismissedFileIds.add(d.fileId);
                    });
                }
            }
        } catch {}

        const isItemDismissed = (img) => {
            if (!img) return true;
            if (img.id && dismissedKeys.has(img.id)) return true;
            const u = img.uploadedUrl || img.preview || img.persistentPreview;
            if (u && (dismissedKeys.has(u) || isHistoryUrlDeleted(u))) return true;
            const fid = extractDriveId(u);
            if (fid && dismissedFileIds.has(fid)) return true;
            return false;
        };

        const seenIds = new Set();
        const seenFiles = new Set();
        const seenDriveIds = new Set();
        const seenUrls = new Set();
        const result = [];

        // 1. First collect all local cards (user uploaded files)
        const localCards = dailyImages.filter(img => img && (img.file || img.id?.startsWith('proof_')));
        const cloudCards = dailyImages.filter(img => img && !img.file && !img.id?.startsWith('proof_'));

        // Local cards have highest priority
        for (const img of localCards) {
            if (!img || !img.id || seenIds.has(img.id) || isItemDismissed(img)) continue;
            seenIds.add(img.id);

            // Deduplicate local files by name + size
            const fileKey = (img.fileName || img.file?.name) && (img.fileSize || img.file?.size)
                ? `${img.fileName || img.file?.name}_${img.fileSize || img.file?.size}`
                : null;
            if (fileKey) {
                if (seenFiles.has(fileKey)) continue;
                seenFiles.add(fileKey);
            }

            const driveId = extractDriveId(img.uploadedUrl || img.preview || img.persistentPreview);
            if (driveId) seenDriveIds.add(driveId);

            const u = getSafeStringUrl(img.uploadedUrl || img.preview || img.persistentPreview);
            if (u) seenUrls.add(u);

            result.push(img);
        }

        // 2. Cloud cards: only skip if the EXACT SAME photo is already in localCards (by driveId or URL)
        for (const img of cloudCards) {
            if (!img || !img.id || seenIds.has(img.id) || isItemDismissed(img)) continue;
            seenIds.add(img.id);

            const driveId = extractDriveId(img.uploadedUrl || img.preview || img.persistentPreview);
            if (driveId && seenDriveIds.has(driveId)) continue;
            if (driveId) seenDriveIds.add(driveId);

            const u = getSafeStringUrl(img.uploadedUrl || img.preview || img.persistentPreview);
            if (u && seenUrls.has(u)) continue;
            if (u) seenUrls.add(u);

            result.push(img);
        }

        return result;
    }, [dailyImages]);

    const removeDailyImage = (idOrIdx) => {
        const itemToRemove = typeof idOrIdx === 'string'
            ? dailyImages.find(img => img.id === idOrIdx)
            : dailyImages[idOrIdx];

        if (itemToRemove) {
            const urlToRemove = itemToRemove.uploadedUrl || itemToRemove.preview || itemToRemove.persistentPreview;
            const directUrl = urlToRemove ? getDirectDriveLink(urlToRemove) : '';
            const fileId = extractDriveId(urlToRemove);
            const slToRemove = itemToRemove.sl ? String(itemToRemove.sl).trim() : '';
            const siteIdToRemove = itemToRemove.matchedSiteId || '';

            try {
                const raw = localStorage.getItem('adh_dismissed_daily_proofs');
                const list = raw ? JSON.parse(raw) : [];
                list.push({ 
                    url: urlToRemove || null,
                    directUrl: directUrl || null,
                    fileId: fileId || null,
                    id: itemToRemove.id || null,
                    time: Date.now() 
                });
                localStorage.setItem('adh_dismissed_daily_proofs', JSON.stringify(list));
            } catch {}

            // Prevent resurrection across any dataService history parsers
            if (urlToRemove) addDeletedHistoryUrl(urlToRemove);
            if (directUrl) addDeletedHistoryUrl(directUrl);
            if (fileId) addDeletedHistoryUrl(fileId);

            // Clean local history caches
            const siteObj = (itemToRemove.matchedIndex != null && hoardings[itemToRemove.matchedIndex]) ||
                            (slToRemove && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === slToRemove)) ||
                            (siteIdToRemove && hoardings.find(h => (h._SiteID === siteIdToRemove || h.UniqueID === siteIdToRemove)));
            if (siteObj) {
                if (urlToRemove) removeSiteHistory(siteObj, urlToRemove);
                if (directUrl) removeSiteHistory(siteObj, directUrl);
                const siteLocName = siteObj["Location "] || siteObj.Location || siteObj["Locality Site Location"] || '';
                const targetSL = siteObj.SL || siteObj['S. No.'] || siteObj['SL NO'] || slToRemove;
                const siteId = siteObj._SiteID || siteObj.UniqueID || siteIdToRemove;
                if (urlToRemove || directUrl) {
                    syncToGoogleSheet({
                        action: 'deleteHistoryItem',
                        siteName: siteLocName,
                        sl: targetSL,
                        siteId: siteId,
                        imageUrl: urlToRemove || directUrl
                    }, 0).catch(err => console.warn('Daily remove remote sync notice:', err));
                }

                // Update React hoardings state immediately so History is cleared in memory
                setHoardings(prev => {
                    const next = prev.map(h => {
                        const isMatch = (targetSL && String(h.SL || h['S. No.'] || '').trim() === String(targetSL).trim()) ||
                                        (siteId && (h._SiteID === siteId || h.UniqueID === siteId));
                        if (isMatch) {
                            const rawHist = Array.isArray(h.History) ? h.History : parseHistoryString(h.ExecutionHistory || h.History || '');
                            const cleanHist = rawHist.filter(entry => {
                                const u = typeof entry === 'object' ? (entry.url || entry.preview || '') : String(entry).split('|')[0].trim();
                                if (!u) return false;
                                if (u === urlToRemove || (directUrl && u === directUrl)) return false;
                                if (fileId && extractDriveId(u) === fileId) return false;
                                return true;
                            });
                            const cleanExecHistory = cleanHist.map(e => typeof e === 'object' ? (e.url || e.preview) : e).filter(Boolean).join(',');
                            return {
                                ...h,
                                History: cleanHist,
                                ExecutionHistory: cleanExecHistory
                            };
                        }
                        return h;
                    });
                    try { localStorage.setItem('hoardings_cache', JSON.stringify(next)); } catch {}
                    return next;
                });
            }

            // Remove specific card from Daily Updates list (by id, fileId, or URL — NEVER delete other photos of the same site!)
            setDailyImages(prev => {
                const updated = prev.filter((img, idx) => {
                    if (typeof idOrIdx === 'string' && img.id === idOrIdx) return false;
                    if (typeof idOrIdx === 'number' && idx === idOrIdx) return false;
                    const fid = extractDriveId(img.uploadedUrl || img.preview || img.persistentPreview);
                    if (fileId && fid && fid === fileId) return false;
                    const u = img.uploadedUrl || img.preview || img.persistentPreview;
                    if (urlToRemove && u && (u === urlToRemove || (directUrl && u === directUrl))) return false;
                    return true;
                });
                try {
                    localStorage.setItem('adh_daily_proof_images', JSON.stringify(updated));
                } catch {}
                return updated;
            });

            setExpandedDailyCards(prev => {
                const next = new Set(prev);
                next.delete(idOrIdx);
                return next;
            });
        }
    };

    const handleRejectDailyImage = async (idOrIdx) => {
        const itemToRemove = typeof idOrIdx === 'string'
            ? dailyImages.find(img => img.id === idOrIdx)
            : dailyImages[idOrIdx];

        if (!itemToRemove) return;

        const confirmed = await appConfirm({
            title: "Reject This Daily Upload?",
            message: "Are you sure you want to REJECT this upload?",
            bullets: [
                "The photo will be permanently deleted from History and Daily Updates.",
                "If it replaced the site's Main Master Photo, the original master photo will be restored immediately."
            ],
            confirmText: "Reject & Rollback",
            cancelText: "Cancel",
            type: "danger"
        });
        if (!confirmed) {
            return;
        }

        const urlToRemove = itemToRemove.uploadedUrl || itemToRemove.preview || itemToRemove.persistentPreview;
        const directUrl = urlToRemove ? getDirectDriveLink(urlToRemove) : '';
        const fileId = extractDriveId(urlToRemove);
        const slToRemove = itemToRemove.sl ? String(itemToRemove.sl).trim() : '';
        const siteIdToRemove = itemToRemove.matchedSiteId || '';
        const effectiveMode = itemToRemove.uploadMode || dailyUploadMode;

        // 1. Find target site object and inspect its cloud history for the real Google Drive URL if local url is a blob
        const siteObj = (itemToRemove.matchedIndex != null && hoardings[itemToRemove.matchedIndex]) ||
                        (slToRemove && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === slToRemove)) ||
                        (siteIdToRemove && hoardings.find(h => (h._SiteID === siteIdToRemove || h.UniqueID === siteIdToRemove)));

        let cloudDriveUrl = '';
        let cloudFileId = '';
        if (siteObj) {
            const rawHist = Array.isArray(siteObj.History) ? siteObj.History : parseHistoryString(siteObj.ExecutionHistory || siteObj.History || '');
            for (const hItem of rawHist) {
                const u = typeof hItem === 'object' ? (hItem.url || hItem.preview || '') : String(hItem).split('|')[0].trim();
                const fid = extractDriveId(u);
                if (fileId && fid === fileId) {
                    cloudDriveUrl = u;
                    cloudFileId = fid;
                    break;
                }
                const hTs = parseSafeTimestamp(typeof hItem === 'object' ? hItem.timestamp : String(hItem).split('|')[1]);
                const cardTs = parseSafeTimestamp(itemToRemove.timestamp);
                if (fid && ((cardTs && hTs && Math.abs(cardTs - hTs) < 15 * 60 * 1000) || (!fileId && fid))) {
                    cloudDriveUrl = u;
                    cloudFileId = fid;
                    break;
                }
            }
        }

        // 2. Mark in dismissed storage to prevent cloud resurrection
        try {
            const raw = localStorage.getItem('adh_dismissed_daily_proofs');
            const list = raw ? JSON.parse(raw) : [];
            list.push({ 
                url: urlToRemove || null,
                directUrl: directUrl || null,
                cloudUrl: cloudDriveUrl || null,
                fileId: fileId || cloudFileId || null,
                id: itemToRemove.id || null,
                rejected: true,
                time: Date.now() 
            });
            localStorage.setItem('adh_dismissed_daily_proofs', JSON.stringify(list));
        } catch {}

        if (urlToRemove) addDeletedHistoryUrl(urlToRemove);
        if (directUrl) addDeletedHistoryUrl(directUrl);
        if (fileId) addDeletedHistoryUrl(fileId);
        if (cloudDriveUrl) addDeletedHistoryUrl(cloudDriveUrl);
        if (cloudFileId) addDeletedHistoryUrl(cloudFileId);

        let rollbackRestored = false;
        let restoredPhotoUrl = '';

        if (siteObj) {
            const siteLocName = siteObj["Locality Site Location"] || siteObj["Location "] || siteObj.Location || '';
            const targetSL = siteObj.SL || siteObj['S. No.'] || siteObj['SL NO'] || slToRemove;
            const siteId = siteObj._SiteID || siteObj.UniqueID || siteIdToRemove;

            // If it replaced master image, rollback to previous master photo!
            if (effectiveMode === 'replace_master') {
                const currentMaster = siteObj.ImageURL || siteObj["Image URL"] || siteObj["IMAGE 1"] || '';
                const isCurrentMasterRejected = currentMaster === urlToRemove || 
                                                (directUrl && currentMaster === directUrl) ||
                                                (cloudDriveUrl && currentMaster === cloudDriveUrl) ||
                                                (fileId && extractDriveId(currentMaster) === fileId) ||
                                                (cloudFileId && extractDriveId(currentMaster) === cloudFileId);

                // Find candidate previous photo from site history that is not the rejected URL
                const historyList = Array.isArray(siteObj.History) ? siteObj.History : parseHistoryString(siteObj.ExecutionHistory || siteObj.History || '');
                const validOldPhotos = historyList.filter(item => {
                    const u = typeof item === 'object' ? (item.url || item.preview || '') : String(item);
                    if (!u) return false;
                    if (u === urlToRemove || (directUrl && u === directUrl) || (cloudDriveUrl && u === cloudDriveUrl)) return false;
                    const fid = extractDriveId(u);
                    if (fileId && fid === fileId) return false;
                    if (cloudFileId && fid === cloudFileId) return false;
                    return true;
                });

                const previousPhotoCandidate = validOldPhotos.length > 0 
                    ? (typeof validOldPhotos[0] === 'object' ? (validOldPhotos[0].url || validOldPhotos[0].preview) : validOldPhotos[0])
                    : (itemToRemove.previousMainImage || '');

                if (isCurrentMasterRejected && previousPhotoCandidate) {
                    restoredPhotoUrl = previousPhotoCandidate;
                    rollbackRestored = true;
                    recordLocalSiteEdit(siteObj, {
                        ImageURL: previousPhotoCandidate,
                        'Image URL': previousPhotoCandidate,
                        'IMAGE 1': previousPhotoCandidate,
                        'Site Photo': previousPhotoCandidate
                    });

                    // Sync restored master photo back to Google Sheet in background
                    syncToGoogleSheet({
                        action: 'updateHoarding',
                        siteName: siteLocName,
                        sl: targetSL,
                        siteId: siteId,
                        fields: {
                            ImageURL: previousPhotoCandidate,
                            'Image URL': previousPhotoCandidate,
                            'IMAGE 1': previousPhotoCandidate,
                            'Site Photo': previousPhotoCandidate
                        }
                    }, 0).catch(err => console.warn('Rollback master sync notice:', err));
                }
            }

            // Purge rejected photo from site history (caches & state)
            if (urlToRemove) removeSiteHistory(siteObj, urlToRemove);
            if (directUrl) removeSiteHistory(siteObj, directUrl);
            if (cloudDriveUrl) removeSiteHistory(siteObj, cloudDriveUrl);

            // Sync deletion to Google Sheet in background using the real Drive URL
            const targetDeleteUrl = cloudDriveUrl || directUrl || urlToRemove;
            if (targetDeleteUrl) {
                syncToGoogleSheet({
                    action: 'deleteHistoryItem',
                    siteName: siteLocName,
                    sl: targetSL,
                    siteId: siteId,
                    imageUrl: targetDeleteUrl
                }, 0).catch(err => console.warn('Reject remote delete notice:', err));
            }

            // Update React hoardings state immediately
            setHoardings(prev => {
                const next = prev.map(h => {
                    const isMatch = (targetSL && String(h.SL || h['S. No.'] || '').trim() === String(targetSL).trim()) ||
                                    (siteId && (h._SiteID === siteId || h.UniqueID === siteId));
                    if (isMatch) {
                        const rawHist = Array.isArray(h.History) ? h.History : parseHistoryString(h.ExecutionHistory || h.History || '');
                        const cleanHist = rawHist.filter(entry => {
                            const u = typeof entry === 'object' ? (entry.url || entry.preview || '') : String(entry).split('|')[0].trim();
                            if (!u) return false;
                            if (u === urlToRemove || (directUrl && u === directUrl) || (cloudDriveUrl && u === cloudDriveUrl)) return false;
                            const fid = extractDriveId(u);
                            if (fileId && fid === fileId) return false;
                            if (cloudFileId && fid === cloudFileId) return false;
                            return true;
                        });
                        const cleanExecHistory = cleanHist.map(e => typeof e === 'object' ? (e.url || e.preview) : e).filter(Boolean).join(',');

                        return {
                            ...h,
                            History: cleanHist,
                            ExecutionHistory: cleanExecHistory,
                            ImageURL: rollbackRestored ? restoredPhotoUrl : h.ImageURL,
                            'Image URL': rollbackRestored ? restoredPhotoUrl : h['Image URL'],
                            'IMAGE 1': rollbackRestored ? restoredPhotoUrl : h['IMAGE 1']
                        };
                    }
                    return h;
                });
                try {
                    localStorage.setItem('hoardings_cache', JSON.stringify(next));
                } catch {}
                return next;
            });
        }

        // 3. Remove card from Daily Updates list (by id, fileId, or URL — NEVER delete other photos of the same site!)
        setDailyImages(prev => {
            const updated = prev.filter((img, idx) => {
                if (typeof idOrIdx === 'string' && img.id === idOrIdx) return false;
                if (typeof idOrIdx === 'number' && idx === idOrIdx) return false;
                const fid = extractDriveId(img.uploadedUrl || img.preview || img.persistentPreview);
                if (fileId && fid && fid === fileId) return false;
                if (cloudFileId && fid && fid === cloudFileId) return false;
                const u = img.uploadedUrl || img.preview || img.persistentPreview;
                if (urlToRemove && u && (u === urlToRemove || (directUrl && u === directUrl))) return false;
                if (cloudDriveUrl && u && (u === cloudDriveUrl || getDirectDriveLink(u) === getDirectDriveLink(cloudDriveUrl))) return false;
                return true;
            });
            try {
                localStorage.setItem('adh_daily_proof_images', JSON.stringify(updated));
            } catch {}
            return updated;
        });

        setExpandedDailyCards(prev => {
            const next = new Set(prev);
            next.delete(idOrIdx);
            return next;
        });

        if (rollbackRestored) {
            showToast("Upload Rejected! Previous Master Photo restored successfully.", "info");
        } else {
            showToast("Upload Rejected & removed from History.", "info");
        }
    };

    const handleClearAllDailyImages = () => {
        try {
            const dismissed = dailyImages.map(img => {
                const u = img.uploadedUrl || img.preview || img.persistentPreview;
                return {
                    url: u || null,
                    directUrl: u ? getDirectDriveLink(u) : null,
                    fileId: extractDriveId(u) || null,
                    sl: img.sl ? String(img.sl).trim() : null,
                    siteId: img.matchedSiteId || null,
                    id: img.id,
                    time: Date.now()
                };
            }).filter(x => Boolean(x.url || x.sl));

            const raw = localStorage.getItem('adh_dismissed_daily_proofs');
            const list = raw ? JSON.parse(raw) : [];
            localStorage.setItem('adh_dismissed_daily_proofs', JSON.stringify([...list, ...dismissed]));

            dismissed.forEach(d => {
                if (d.url) addDeletedHistoryUrl(d.url);
                if (d.directUrl) addDeletedHistoryUrl(d.directUrl);
                if (d.fileId) addDeletedHistoryUrl(d.fileId);
            });

            localStorage.removeItem('adh_daily_proof_images');
        } catch {}
        setDailyImages([]);
    };
    const [selectedAssetFile, setSelectedAssetFile] = useState(null);
    const [isDragging, setIsDragging] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null); // { site, index, name, city, locality } or string
    const [bulkDeleteTarget, setBulkDeleteTarget] = useState(null);
    const [bulkDeleteConfirmText, setBulkDeleteConfirmText] = useState('');
    const [selectedProposalKeys, setSelectedProposalKeys] = useState([]);
    const [selectedProposalHeaders, setSelectedProposalHeaders] = useState(PROPOSAL_COLUMNS.map(([label]) => label));

    // ⭐ Star-Marked / Shortlisted Sites State (Persists across reloads)
    const [starredSiteKeys, setStarredSiteKeys] = useState(() => {
        try {
            const saved = localStorage.getItem('starred_hoarding_keys');
            return saved ? JSON.parse(saved) : [];
        } catch {
            return [];
        }
    });
    const [showOnlyStarred, setShowOnlyStarred] = useState(false);
    const [isStarredBookingModalOpen, setIsStarredBookingModalOpen] = useState(false);
    const [isStarredMapModalOpen, setIsStarredMapModalOpen] = useState(false);
    const [isFieldAuditCollapsed, setIsFieldAuditCollapsed] = useState(true);
    const [isPptGenerating, setIsPptGenerating] = useState(false);
    const [pptProgressText, setPptProgressText] = useState('');
    const isDesktopApp = Boolean(typeof window !== 'undefined' && window.electronAPI?.isElectron);

    useEffect(() => {
        try {
            localStorage.setItem('starred_hoarding_keys', JSON.stringify(starredSiteKeys));
        } catch (e) {
            console.warn('Failed to save starred sites:', e);
        }
    }, [starredSiteKeys]);

    const [previewHoarding, setPreviewHoarding] = useState(null);
    const [staffUploads, setStaffUploads] = useState([]);
    const [staffUploadLink, setStaffUploadLink] = useState('/staff/upload');
    const [reviewSelections, setReviewSelections] = useState({});
    const [reviewSelectionDetails, setReviewSelectionDetails] = useState({});
    const [reviewAiState, setReviewAiState] = useState({});
    const [isReviewBatchMatching, setIsReviewBatchMatching] = useState(false);
    const [isBatchRematchingDaily, setIsBatchRematchingDaily] = useState(false);
    const [pendingStaffReviewIds, setPendingStaffReviewIds] = useState({});
    const [staffImagePreviews, setStaffImagePreviews] = useState({});
    const orientationCacheRef = useRef(new Map());
    const sheetEditorRef = useRef(null);
    const lastPptDestinationRef = useRef('history');
    const [excelImportPreview, setExcelImportPreview] = useState(null);
    const [excelImportToken, setExcelImportToken] = useState('');
    const [isExcelImportOpen, setIsExcelImportOpen] = useState(false);
    const [isExcelApproving, setIsExcelApproving] = useState(false);
    const [isHeaderUploadModalOpen, setIsHeaderUploadModalOpen] = useState(false);
    const [missedPptSlides, setMissedPptSlides] = useState([]);
    const [isAutoMappingCloudPhotos, setIsAutoMappingCloudPhotos] = useState(false);
    const [sheetHeaders, setSheetHeaders] = useState([]);
    const [sheetRows, setSheetRows] = useState([]);
    const [sheetSearch, setSheetSearch] = useState('');
    const [sheetDirty, setSheetDirty] = useState(false);
    const [sheetLoading, setSheetLoading] = useState(false);
    const [sheetSaving, setSheetSaving] = useState(false);
    const [sheetLastSync, setSheetLastSync] = useState('');
    const [sheetHistory, setSheetHistory] = useState([]);
    const [sheetFuture, setSheetFuture] = useState([]);
    const [selectedSheetCell, setSelectedSheetCell] = useState({ row: 0, col: 0 });
    const [sheetSelection, setSheetSelection] = useState({ type: 'cell', row: 0, col: 0 });
    // ✂️ Cut support
    const [cutBuffer, setCutBuffer] = useState(null); // { rows: [[...]], selection: {...} }
    // 🔍 Find & Replace
    const [findReplaceOpen, setFindReplaceOpen] = useState(false);
    const [findQuery, setFindQuery] = useState('');
    const [replaceQuery, setReplaceQuery] = useState('');
    const [findMatchCase, setFindMatchCase] = useState(false);
    const [findMatches, setFindMatches] = useState([]); // [{row, col}]
    const [findMatchIndex, setFindMatchIndex] = useState(-1);
    // 📐 Column & Row Resize
    const [colWidths, setColWidths] = useState({}); // { colIndex: px }
    const [rowHeights, setRowHeights] = useState({}); // { rowIndex: px }
    const [resizingCol, setResizingCol] = useState(null);
    const [resizingRow, setResizingRow] = useState(null);
    const resizeStartRef = useRef(null);
    const [clientSearchTerm, setClientSearchTerm] = useState('');
    const [clientStatusFilter, setClientStatusFilter] = useState('All');
    const [clientViewMode, setClientViewMode] = useState('table'); // 'table' | 'summary'
    // 🖱️ Right-click Context Menu
    const [contextMenu, setContextMenu] = useState(null); // { x, y, row, col }
    // ↕️ Sort & Filter
    const [sortConfig, setSortConfig] = useState(null); // { col, direction: 'asc'|'desc' }
    const [filterConfig, setFilterConfig] = useState({}); // { colIndex: 'value' }
    const [filterDropdownCol, setFilterDropdownCol] = useState(null);
    const [overviewChartTab, setOverviewChartTab] = useState('zones'); // 'zones' | 'media' | 'pricing'
    const [hoveredChartItem, setHoveredChartItem] = useState(null);
    const [fieldAuditTab, setFieldAuditTab] = useState('matched'); // 'matched' | 'unmatched'
    const [selectedPinpointUpload, setSelectedPinpointUpload] = useState(null);
    const [isAppDownloadModalOpen, setIsAppDownloadModalOpen] = useState(false);
    const [apkCopied, setApkCopied] = useState(false);
    const [winCopied, setWinCopied] = useState(false);
    const [staffLinkCopied, setStaffLinkCopied] = useState(false);

    // 🚀 Native Desktop Client Update State
    const [desktopVersion, setDesktopVersion] = useState('');
    const [desktopUpdateStatus, setDesktopUpdateStatus] = useState('idle'); // 'idle' | 'checking' | 'available' | 'latest' | 'downloading' | 'ready' | 'error'
    const [desktopUpdatePercent, setDesktopUpdatePercent] = useState(0);
    const [desktopUpdateError, setDesktopUpdateError] = useState('');
    const [latestDesktopRelease, setLatestDesktopRelease] = useState(null);
    const [latestStaffApkRelease, setLatestStaffApkRelease] = useState(null);

    const staffApkDownloadUrl = latestStaffApkRelease?.downloadUrl
        || `https://github.com/kamleshgupta905/Hoarding/releases/download/staff-apk-latest/heera-staff-camera.apk?v=${APP_VERSION}`;

    useEffect(() => {
        // Fetch latest published desktop release metadata from public releases repository
        fetch('https://api.github.com/repos/kamleshgupta905/hoarding-desktop-releases/releases/latest', { cache: 'no-store' })
            .then(res => res.ok ? res.json() : null)
            .then(data => {
                if (data) {
                    const setupAsset = data.assets?.find(a => a.name?.toLowerCase().endsWith('.exe') && a.name?.toLowerCase().includes('setup'));
                    const portableAsset = data.assets?.find(a => a.name?.toLowerCase().endsWith('.exe') && a.name?.toLowerCase().includes('portable'));
                    setLatestDesktopRelease({
                        tag: data.tag_name,
                        version: data.tag_name?.replace(/^v/, '') || data.name,
                        setupUrl: setupAsset?.browser_download_url || data.html_url,
                        portableUrl: portableAsset?.browser_download_url || null,
                        pageUrl: data.html_url
                    });
                }
            })
            .catch(() => {});

        // Fetch latest published Android Staff Camera APK metadata so Desktop & Web always download the freshest APK build
        fetch('https://api.github.com/repos/kamleshgupta905/Hoarding/releases/tags/staff-apk-latest', { cache: 'no-store' })
            .then(res => res.ok ? res.json() : null)
            .then(data => {
                if (data) {
                    const apkAsset = data.assets?.find(a => a.name?.toLowerCase().endsWith('.apk')) || data.assets?.[0];
                    const updatedStamp = apkAsset?.updated_at ? new Date(apkAsset.updated_at).getTime() : Date.now();
                    const baseUrl = apkAsset?.browser_download_url || 'https://github.com/kamleshgupta905/Hoarding/releases/download/staff-apk-latest/heera-staff-camera.apk';
                    setLatestStaffApkRelease({
                        version: APP_VERSION,
                        updatedAt: apkAsset?.updated_at || data.published_at || null,
                        downloadUrl: `${baseUrl}?v=${APP_VERSION}&t=${updatedStamp}`
                    });
                }
            })
            .catch(() => {});
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined' || !window.electronAPI) return;

        if (window.electronAPI.getAppVersion) {
            window.electronAPI.getAppVersion().then(v => setDesktopVersion(v)).catch(() => {});
        }
        const unsubs = [];
        if (window.electronAPI.onUpdateChecking) {
            unsubs.push(window.electronAPI.onUpdateChecking(() => setDesktopUpdateStatus('checking')));
        }
        if (window.electronAPI.onUpdateAvailable) {
            unsubs.push(window.electronAPI.onUpdateAvailable(() => setDesktopUpdateStatus('available')));
        }
        if (window.electronAPI.onUpdateNotAvailable) {
            unsubs.push(window.electronAPI.onUpdateNotAvailable(() => setDesktopUpdateStatus('latest')));
        }
        if (window.electronAPI.onUpdateProgress) {
            unsubs.push(window.electronAPI.onUpdateProgress((p) => {
                setDesktopUpdateStatus('downloading');
                setDesktopUpdatePercent(Math.round(p?.percent || 0));
            }));
        }
        if (window.electronAPI.onUpdateDownloaded) {
            unsubs.push(window.electronAPI.onUpdateDownloaded(() => {
                setDesktopUpdateStatus('ready');
                showToast('🚀 Update downloaded! It will automatically install on restart.', 'success');
            }));
        }
        if (window.electronAPI.onUpdateError) {
            unsubs.push(window.electronAPI.onUpdateError((err) => {
                setDesktopUpdateStatus('error');
                setDesktopUpdateError(String(err || 'Update check error'));
            }));
        }
        return () => {
            unsubs.forEach(u => {
                if (typeof u === 'function') u();
            });
        };
    }, []);

    // Protect Route
    useEffect(() => {
        if (!getAdminSession()) navigate('/admin/login');
        // initializeAI(); // Auto-initialized in service via env var
    }, [navigate]);

    // Handle ESC key to exit fullscreen, close modals, or dismiss popups
    useEffect(() => {
        const handleGlobalKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (document.fullscreenElement) {
                    document.exitFullscreen().catch(() => {});
                    setIsSheetFullscreen(false);
                } else if (isSheetFullscreen) {
                    setIsSheetFullscreen(false);
                } else if (previewHoarding) {
                    setPreviewHoarding(null);
                } else if (isAddModalOpen || isEditModalOpen) {
                    setIsAddModalOpen(false);
                    setIsEditModalOpen(false);
                    setSelectedAssetFile(null);
                } else if (deleteTarget) {
                    setDeleteTarget(null);
                } else if (bulkDeleteTarget) {
                    setBulkDeleteTarget(null);
                } else if (isExcelImportOpen) {
                    setIsExcelImportOpen(false);
                } else if (isInventoryFilterOpen) {
                    setIsInventoryFilterOpen(false);
                }
            }
        };

        window.addEventListener('keydown', handleGlobalKeyDown);
        return () => window.removeEventListener('keydown', handleGlobalKeyDown);
    }, [isSheetFullscreen, previewHoarding, isAddModalOpen, isEditModalOpen, deleteTarget, bulkDeleteTarget, isExcelImportOpen, isInventoryFilterOpen]);

    // Prevent default browser file navigation on Electron desktop app when dragging images
    useEffect(() => {
        const handlePreventDrag = (e) => {
            e.preventDefault();
        };
        window.addEventListener('dragover', handlePreventDrag);
        window.addEventListener('drop', handlePreventDrag);
        return () => {
            window.removeEventListener('dragover', handlePreventDrag);
            window.removeEventListener('drop', handlePreventDrag);
        };
    }, []);

    useEffect(() => {
        let active = true;
        const refreshStaffUploads = async () => {
            const uploads = await fetchStaffUploads();
            if (active) setStaffUploads(uploads);
        };
        refreshStaffUploads();
        const intervalId = setInterval(refreshStaffUploads, 8000);

        const handleStaffPhotoUploaded = (e) => {
            if (e && e.detail) {
                setStaffUploads(prev => {
                    const list = Array.isArray(prev) ? prev : [];
                    const exists = list.some(u => u.UploadId === e.detail.UploadId);
                    if (exists) return list;
                    return [e.detail, ...list];
                });
            }
            refreshStaffUploads();
        };

        const handleStorageChange = (e) => {
            if (e.key === 'adh_local_staff_uploads') {
                refreshStaffUploads();
            }
        };

        window.addEventListener('staff:photo-uploaded', handleStaffPhotoUploaded);
        window.addEventListener('storage', handleStorageChange);

        return () => {
            active = false;
            clearInterval(intervalId);
            window.removeEventListener('staff:photo-uploaded', handleStaffPhotoUploaded);
            window.removeEventListener('storage', handleStorageChange);
        };
    }, []);

    useEffect(() => {
        getStaffUploadLink().then(setStaffUploadLink).catch(() => {});
    }, []);

    useEffect(() => {
        const updateFullscreenState = () => setIsSheetFullscreen(document.fullscreenElement === sheetEditorRef.current);
        document.addEventListener('fullscreenchange', updateFullscreenState);
        return () => document.removeEventListener('fullscreenchange', updateFullscreenState);
    }, []);

    useEffect(() => {
        if (!fileProcessing) {
            const t = setTimeout(() => {
                setProcessingSeconds(0);
            }, 0);
            return () => clearTimeout(t);
        }

        const startedAt = fileProcessing.startedAt;
        const timer = window.setInterval(() => {
            setProcessingSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
        }, 1000);
        const t = setTimeout(() => {
            setProcessingSeconds(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)));
        }, 0);
        return () => {
            window.clearInterval(timer);
            clearTimeout(t);
        };
    }, [fileProcessing]);

    const handleLogout = () => {
        clearAdminSession();
        navigate('/admin/login');
    };

    const handleForceSync = async () => {
        setIsLoading(true);
        try {
            const freshData = await fetchHoardings(true);
            if (freshData && freshData.length > 0) {
                setHoardings(freshData);
                try {
                    localStorage.setItem('hoardings_cache', JSON.stringify(freshData));
                    localStorage.setItem('last_hoardings_update', Date.now().toString());
                } catch {}
                showToast(`Data Synced! Loaded ${freshData.length} sites from Google Cloud.`, "success");
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested', { detail: { action: 'manual-sync' } }));
            } else {
                showToast("No data returned from Google Cloud.", "warning");
            }
        } catch (err) {
            showToast("Sync Failed: " + err.message, "error");
        } finally {
            setIsLoading(false);
        }
    };



    // ------------------------------------------------------------------
    // 📂 FILE UPLOAD HANDLERS
    // ------------------------------------------------------------------

    const fetchExcelPreview = async (token) => {
        const response = await fetch(`${scriptUrl}?action=excelImportPreview&token=${encodeURIComponent(token)}&sessionToken=${encodeURIComponent(getAdminSession())}&t=${Date.now()}`, { credentials: 'omit' });
        if (!response.ok) throw new Error(`Preview fetch failed: ${response.status}`);
        return response.json();
    };

    const waitForExcelPreview = async (token, expectedStatuses = ['READY', 'NEEDS_REVIEW', 'FAILED']) => {
        for (let attempt = 0; attempt < 45; attempt++) {
            try {
                const data = await fetchExcelPreview(token);
                if (data?.success && expectedStatuses.includes(data.status)) return data;
                if (data?.status === 'FAILED') return data;
            } catch {
                // Apps Script can take a moment to publish the preview record.
            }
            await wait(1500);
        }
        throw new Error('Preview timed out. Please try again.');
    };

    const toggleSidebar = () => {
        setIsSidebarCollapsed(current => {
            const next = !current;
            localStorage.setItem('adhoardings_sidebar_collapsed', String(next));
            return next;
        });
    };

    const toggleSheetFullscreen = async () => {
        try {
            if (document.fullscreenElement) {
                await document.exitFullscreen();
            } else if (sheetEditorRef.current?.requestFullscreen) {
                await sheetEditorRef.current.requestFullscreen();
            }
        } catch {
            showToast('Fullscreen could not be opened in this browser.', 'warning');
        }
    };

    const fetchFileJobStatus = async (token) => {
        const response = await fetch(`${scriptUrl}?action=fileJobStatus&token=${encodeURIComponent(token)}&sessionToken=${encodeURIComponent(getAdminSession())}&t=${Date.now()}`, { credentials: 'omit' });
        if (!response.ok) throw new Error(`Processing status fetch failed: ${response.status}`);
        return response.json();
    };

    const waitForPptJob = async (token, onStatus) => {
        for (let attempt = 0; attempt < 120; attempt++) {
            try {
                const data = await fetchFileJobStatus(token);
                if (data?.success) {
                    onStatus?.(data);
                    if (data.status === 'COMPLETED' || data.status === 'FAILED') return data;
                }
            } catch {
                // The Apps Script request can still be finishing the Drive conversion.
            }
            await wait(1500);
        }
        throw new Error('PPT processing is taking longer than expected. It is still safe in Drive; please check Logs shortly.');
    };

    // State updates are async, so a queued batch could start two uploads before
    // `fileProcessing` re-rendered. This ref flips synchronously and is the real
    // in-flight lock; fileProcessing stays purely for rendering progress.
    const uploadInFlightRef = React.useRef(false);

    const updateFileProcessing = (updates) => {
        setFileProcessing(current => current ? { ...current, ...updates } : current);
    };

    const completeBackgroundUpload = (status, message) => {
        uploadInFlightRef.current = false;
        setFileProcessing(null);
        setUploadNotice(current => current ? { ...current, status, message } : current);
    };

    // Helper: POST to Apps Script with timeout to prevent infinite hanging
    const postToScript = async (payload, timeoutMs = 120000) => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(new Error(`Upload timed out after ${Math.round(timeoutMs / 1000)} seconds`)), timeoutMs);
        try {
            const response = await fetch(scriptUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain' }, credentials: 'omit',
                body: JSON.stringify(payload),
                signal: controller.signal
            });
            try {
                const json = await response.json();
                if (json && json.error) throw new Error(json.error);
                return json;
            } catch (parseErr) {
                if (parseErr.message && !parseErr.message.includes('JSON')) throw parseErr;
                return { success: true };
            }
        } catch (err) {
            if (err.name === 'AbortError') {
                throw new Error('Upload timed out after ' + Math.round(timeoutMs / 1000) + ' seconds. The file may be too large. Try a smaller PPT file (under 8MB).');
            }
            throw err;
        } finally {
            clearTimeout(timer);
        }
    };

    // ⚡ 1-Click Auto-Map Photos from Google Cloud Server to Inventory
    const handleAutoMapCloudPhotos = async () => {
        setIsAutoMappingCloudPhotos(true);
        showToast('Scanning Google Cloud Server photos and auto-mapping to inventory...', 'info');
        try {
            const res = await syncToGoogleSheet({
                action: 'syncDrivePhotosByGpsAndFacing',
                sessionToken: getAdminSession()
            });
            if (res && res.success) {
                const count = res.matchedCount || 0;
                showToast(`✨ Auto-mapped ${count} photos from Google Cloud Server to inventory!`, 'success');
                const freshData = await fetchHoardings();
                if (freshData?.length) setHoardings(freshData);
            } else {
                throw new Error(res?.error || 'Auto-mapping failed');
            }
        } catch (err) {
            showToast(`Auto-mapping failed: ${err.message}`, 'error');
        } finally {
            setIsAutoMappingCloudPhotos(false);
        }
    };

    // 🔄 1-Click Re-Sync for Any Missed PPT Photos (High-Speed Parallel Concurrency)
    const handleResyncMissedSlides = async () => {
        if (!missedPptSlides || missedPptSlides.length === 0) return;
        const slidesToSync = [...missedPptSlides];
        setFileProcessing({
            type: 'ppt',
            fileName: 'Missed Photos Re-Sync',
            phase: `Re-syncing ${slidesToSync.length} missed photos to Google Cloud Server...`,
            progress: 10,
            startedAt: Date.now()
        });
        
        let reSynced = 0;
        let completed = 0;
        const remainingMissed = [];
        const batchUpdates = [];

        const CONCURRENCY = 8;
        const queue = [...slidesToSync];

        const processItem = async (item) => {
            let success = false;
            for (let attempt = 1; attempt <= 2 && !success; attempt++) {
                try {
                    const res = await postDirect({
                        action: 'pureUpload',
                        sessionToken: getAdminSession(),
                        fileName: item.descriptiveFileName,
                        fileData: item.pureBase64,
                        mimeType: item.mimeType || 'image/jpeg',
                        overwrite: true
                    });

                    if (res && res.success && res.url) {
                        batchUpdates.push({
                            siteId: item.matchedSiteId || '',
                            siteName: item.siteName,
                            facing: item.facing || '',
                            url: res.url,
                            status: item.status || 'Available',
                            newSiteData: item.newSiteData
                        });
                        reSynced++;
                        success = true;
                    }
                } catch (e) {
                    if (attempt < 2) await wait(1000);
                    else console.warn('[Re-sync Error]:', e);
                }
            }

            if (!success) {
                remainingMissed.push(item);
            }

            completed++;
            updateFileProcessing({
                phase: `Re-syncing: ${completed}/${slidesToSync.length} photos (${reSynced} saved to Google Cloud)...`,
                progress: Math.round(10 + (completed / slidesToSync.length) * 80)
            });
        };

        const workers = Array.from({ length: Math.min(CONCURRENCY, slidesToSync.length) }, async () => {
            while (queue.length > 0) {
                const item = queue.shift();
                if (item) await processItem(item);
            }
        });

        await Promise.all(workers);

        if (batchUpdates.length > 0) {
            updateFileProcessing({ phase: 'Syncing re-uploaded photos to Google Cloud...', progress: 95 });
            try {
                const batchRes = await postDirect({
                    action: 'batchUpdateSheet',
                    sessionToken: getAdminSession(),
                    updates: batchUpdates
                });
                if (!batchRes || batchRes.success !== true) {
                    const chunkSize = 5;
                    for (let i = 0; i < batchUpdates.length; i += chunkSize) {
                        const chunk = batchUpdates.slice(i, i + chunkSize);
                        await Promise.allSettled(chunk.map(up => postDirect({
                            action: 'updateHoarding',
                            sessionToken: getAdminSession(),
                            siteName: up.siteName,
                            sl: up.sl,
                            siteId: up.siteId,
                            facing: up.facing,
                            status: up.status,
                            fields: up.fields
                        })));
                    }
                }
            } catch (err) {
                console.warn('[Re-sync batch update error, falling back to direct sync]:', err);
                const chunkSize = 5;
                for (let i = 0; i < batchUpdates.length; i += chunkSize) {
                    const chunk = batchUpdates.slice(i, i + chunkSize);
                    await Promise.allSettled(chunk.map(up => postDirect({
                        action: 'updateHoarding',
                        sessionToken: getAdminSession(),
                        siteName: up.siteName,
                        sl: up.sl,
                        siteId: up.siteId,
                        facing: up.facing,
                        status: up.status,
                        fields: up.fields
                    })));
                }
            }
        }

        setMissedPptSlides(remainingMissed);
        setFileProcessing(null);

        if (reSynced > 0) {
            showToast(`✅ Successfully uploaded and synced ${reSynced} photos!`, 'success');
            const freshData = await fetchHoardings();
            if (freshData?.length) setHoardings(freshData);
        } else {
            showToast(`Could not re-sync photos. Please update your Google Apps Script deployment.`, 'error');
        }
    };

    /**
     * Accepts an Excel sheet, a PPT deck, or both in a single pick.
     *
     * Excel always runs first: it syncs the master inventory, and the PPT stage
     * matches its slides against those sites. Running them the other way round
     * would match against stale inventory. Only one upload is processed at a
     * time because each holds the whole file in memory.
     */
    const handleMixedUpload = async (e) => {
        const picked = Array.from(e?.target?.files || []);
        if (picked.length === 0) return;
        if (e?.target) e.target.value = null;

        const classify = (f) => (/\.(xlsx|xls|csv)$/i.test(f.name) ? 'excel' : (/\.(pptx?|ppt)$/i.test(f.name) ? 'ppt' : null));

        const excelFiles = picked.filter(f => classify(f) === 'excel');
        const pptFiles = picked.filter(f => classify(f) === 'ppt');
        const unknown = picked.filter(f => classify(f) === null);

        if (unknown.length > 0) {
            showToast(`Skipped ${unknown.length} unsupported file(s). Use .xlsx, .xls, .csv, .ppt or .pptx.`, 'error');
        }
        if (excelFiles.length === 0 && pptFiles.length === 0) return;

        // Excel before PPT, so slide matching sees the freshly synced inventory.
        const queue = [
            ...excelFiles.map(f => ({ file: f, type: 'excel' })),
            ...pptFiles.map(f => ({ file: f, type: 'ppt' }))
        ];

        for (const job of queue) {
            // eslint-disable-next-line no-await-in-loop
            await handleFileUpload(null, job.type, job.file);
        }
    };

    /**
     * 🚀 Handles modal submit from HeaderSitesUploadModal with 3 modes and PPT destination choice
     */
    const handleHeaderUploadSubmit = async ({ mode, excelFile, pptFile, pptDestination }) => {
        setIsHeaderUploadModalOpen(false);
        lastPptDestinationRef.current = pptDestination || 'main';

        if (mode === 'excel' && excelFile) {
            await handleFileUpload(null, 'excel', excelFile);
        } else if (mode === 'ppt' && pptFile) {
            await handleFileUpload(null, 'ppt', pptFile, { pptDestination });
        } else if (mode === 'combo' && excelFile && pptFile) {
            // 🎯 Mode 3: Integrated Excel + PPT Ingestion
            // First: Import Excel master plan to Google Cloud
            // Second: Once sites are registered, extract PPT photos and sync sequentially to those sites
            const excelSizeMB = excelFile.size / (1024 * 1024);
            const pptSizeMB = pptFile.size / (1024 * 1024);
            const isDesktopApp = Boolean(window.electronAPI && window.electronAPI.isElectron);

            const PPT_HARD_MB = isDesktopApp ? 400 : 60;
            const PPT_WARN_MB = isDesktopApp ? 250 : 40;
            const EXCEL_HARD_MB = isDesktopApp ? 50 : 30;
            const EXCEL_WARN_MB = isDesktopApp ? 30 : 15;

            if (excelSizeMB > EXCEL_HARD_MB || pptSizeMB > PPT_HARD_MB) {
                appToast.error(
                    `File size exceeds limits (${excelSizeMB > EXCEL_HARD_MB ? `Excel: ${excelSizeMB.toFixed(1)}MB > ${EXCEL_HARD_MB}MB` : `PPT: ${pptSizeMB.toFixed(1)}MB > ${PPT_HARD_MB}MB`}). ` +
                    (isDesktopApp ? 'Please split the files into smaller parts.' : 'Data loss ho jayega pls don\'t do! Please use Desktop App for large files.'),
                    { duration: 12000 }
                );
                return;
            }

            if (excelSizeMB > EXCEL_WARN_MB || pptSizeMB > PPT_WARN_MB) {
                const proceed = await appConfirm({
                    title: `Large file warning (Data loss risk!)`,
                    message: isDesktopApp
                        ? `Files total ${(excelSizeMB + pptSizeMB).toFixed(1)} MB. Large uploads may take several minutes.`
                        : `Data loss ho jayega pls don't do! Browser memory is limited for large decks (>40MB). We strongly recommend using the Desktop App.`,
                    bullets: [
                        'Data loss ho sakta hai agar browser memory crash ho jaye.',
                        'Keep this tab open and in the foreground while it processes.',
                        isDesktopApp ? 'If it fails, split the files into smaller parts.' : 'Recommended: Use Desktop App (up to 400 MB PPT supported).'
                    ],
                    confirmText: 'Upload anyway (Risk of data loss)',
                    cancelText: 'Cancel & Use Desktop App',
                    type: 'warning'
                });
                if (!proceed) return;
            }

            uploadInFlightRef.current = true;
            setFileProcessing({
                type: 'combo',
                fileName: `${excelFile.name} + ${pptFile.name}`,
                phase: 'Step 1/2: Reading Excel Master Plan & sending to Google Cloud...',
                progress: 5,
                startedAt: Date.now()
            });
            setUploadNotice({
                status: 'processing',
                type: 'combo',
                fileName: `${excelFile.name} + ${pptFile.name}`,
                estimate: '1-3 minutes',
                message: 'Step 1/2: Importing Excel inventory sites. Step 2/2 will match & sync PPT photos sequentially.'
            });

            try {
                // 1. Read & Validate Excel
                const fileData = await readFileAsDataUrl(excelFile, (progress) => 
                    updateFileProcessing({ phase: `Reading Excel file (${progress}%)...`, progress: Math.round(progress * 0.15) })
                );
                const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                setExcelImportToken(token);
                setExcelImportPreview({ status: 'PROCESSING', fileName: excelFile.name, summary: null });

                updateFileProcessing({ phase: 'Validating Excel headers and rows...', progress: 20 });
                await postToScript({
                    action: 'previewExcelImport',
                    sessionToken: getAdminSession(),
                    token,
                    fileName: excelFile.name,
                    fileData,
                    mimeType: excelFile.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                });

                const preview = await waitForExcelPreview(token);
                setExcelImportPreview(preview);

                if (preview.summary?.blockingErrors?.length) {
                    setIsExcelImportOpen(true);
                    completeBackgroundUpload('ready', 'Excel has validation errors. Please review and approve before PPT sync.');
                    return;
                }

                // 2. Auto-Approve Excel import since user confirmed Combo upload
                updateFileProcessing({ phase: 'Step 1/2: Syncing Excel sites into Master Database...', progress: 30 });
                await postToScript({ action: 'approveExcelImport', sessionToken: getAdminSession(), token });
                const importResult = await waitForExcelPreview(token, ['IMPORTED', 'FAILED']);
                if (importResult.status !== 'IMPORTED') {
                    throw new Error(importResult.error || 'Excel import failed to write to sheet.');
                }

                // 3. Refresh hoardings so PPT matches against fresh, accurate roster
                updateFileProcessing({ phase: 'Step 1/2 complete! Fetching updated sites roster...', progress: 40 });
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested', { detail: { action: 'approveExcelImport' } }));
                await wait(1500);
                const freshSites = await fetchHoardings();
                if (freshSites?.length) {
                    setHoardings(freshSites);
                    localStorage.setItem('hoardings_cache', JSON.stringify(freshSites));
                }

                const candidateRoster = freshSites?.length ? freshSites : hoardings;

                // 4. Run PPT Extraction and Sequential Matching directly against the new sites
                updateFileProcessing({ phase: 'Step 2/2: Extracting photos from PPT slides...', progress: 45 });
                uploadInFlightRef.current = false; // Reset so handleFileUpload can take over PPT phase
                await handleFileUpload(null, 'ppt', pptFile, {
                    pptDestination: pptDestination || 'main',
                    candidateSites: candidateRoster
                });
            } catch (comboErr) {
                console.error('[Combo Upload Error]:', comboErr);
                completeBackgroundUpload('error', `Combo upload failed: ${comboErr.message}`);
            } finally {
                uploadInFlightRef.current = false;
            }
        }
    };

    const handleFileUpload = async (e, type, providedFile = null, options = {}) => {
        const file = providedFile || e?.target?.files?.[0];
        if (!file) return;
        if (uploadInFlightRef.current || fileProcessing) {
            setUploadNotice({ status: 'error', message: 'One upload is already processing. Please wait for it to finish.', fileName: file.name });
            if (e?.target) e.target.value = null;
            return;
        }

        const fileSizeMB = file.size / (1024 * 1024);

        // Parsing happens in the browser: the file is read into an ArrayBuffer and
        // JSZip expands it. The parser now discards every decoded image except the
        // one photo each slide actually uploads, so peak memory is roughly the
        // file itself rather than a multiple of it — but a deck still has to fit
        // in the tab's heap, so keep a ceiling and warn before the risky sizes.
        const isDesktopApp = Boolean(window.electronAPI && window.electronAPI.isElectron);
        const HARD_LIMIT_MB = type === 'ppt'
            ? (isDesktopApp ? 400 : 60)
            : (isDesktopApp ? 50 : 30);
        const WARN_LIMIT_MB = type === 'ppt'
            ? (isDesktopApp ? 250 : 40)
            : (isDesktopApp ? 30 : 15);

        if (fileSizeMB > HARD_LIMIT_MB) {
            appToast.error(
                `File size (${fileSizeMB.toFixed(1)} MB) exceeds the ${HARD_LIMIT_MB} MB limit for ${type === 'ppt' ? 'PPT' : 'Excel'} in ${isDesktopApp ? 'Desktop App' : 'Browser'}. ` +
                (isDesktopApp
                    ? 'Please split the file into smaller parts.'
                    : 'Data loss ho jayega pls don\'t do! Browser memory cannot handle files this large. Please use the Desktop App or split the file into smaller parts.'),
                { duration: 12000 }
            );
            if (e?.target) e.target.value = null;
            return;
        }

        if (fileSizeMB > WARN_LIMIT_MB) {
            const proceed = await appConfirm({
                title: `Large file warning — ${fileSizeMB.toFixed(1)} MB (Data loss risk!)`,
                message: isDesktopApp
                    ? `This file is ${fileSizeMB.toFixed(1)} MB. Large files may take several minutes to process.`
                    : `Data loss ho jayega pls don't do! Browser memory is strictly limited. Processing files over ${WARN_LIMIT_MB} MB can crash browser tab and cause data loss. We strongly recommend using the Desktop App.`,
                bullets: [
                    'Data loss ho sakta hai agar browser memory crash ho jaye.',
                    'Keep this tab open and in the foreground while it processes.',
                    'Close other heavy tabs to free up memory.',
                    isDesktopApp
                        ? 'If it fails, split the file into smaller parts.'
                        : 'Recommended: Use Desktop App (supports up to 400 MB PPT, 50 MB Excel).'
                ],
                confirmText: 'Upload anyway (Risk of data loss)',
                cancelText: 'Cancel & Use Desktop App',
                type: 'warning'
            });
            if (!proceed) {
                if (e?.target) e.target.value = null;
                return;
            }
        }

        uploadInFlightRef.current = true;
        const estimate = estimateUploadDuration(file, type);
        setFileProcessing({
            type,
            fileName: file.name,
            phase: 'Starting...',
            progress: 0,
            startedAt: Date.now()
        });
        setUploadNotice({
            status: 'processing',
            type,
            fileName: file.name,
            estimate,
            message: `Estimated time: ${estimate}. You can continue using the dashboard while processing runs in the background.`
        });
        if (e?.target) e.target.value = null;

        // Awaited so a queued batch (Excel + PPT together) runs one at a time
        // rather than racing — only one upload may be in flight at once.
        await (async () => {
            try {
                if (type === 'excel') {
                    // Excel files are usually small, we can keep the base64 approach
                    const fileData = await readFileAsDataUrl(file, (progress) => updateFileProcessing({ phase: 'Reading Excel file', progress }));
                    updateFileProcessing({ phase: 'Uploading for validation', progress: 100 });
                    const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                    setExcelImportToken(token);
                    setExcelImportPreview({ status: 'PROCESSING', fileName: file.name, summary: null });
                    await postToScript({
                        action: 'previewExcelImport',
                        sessionToken: getAdminSession(),
                        token,
                        fileName: file.name,
                        fileData,
                        mimeType: file.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
                    });
                    updateFileProcessing({ phase: 'Validating rows and matching headers' });
                    const preview = await waitForExcelPreview(token);
                    setExcelImportPreview(preview);
                    setIsExcelImportOpen(true);
                    completeBackgroundUpload('ready', 'Excel preview is ready. Review it and approve the import when you are ready.');
                    return;
                }

                // PPT Upload — High-Speed Native Desktop Engine with Fast Web Fallback
                let slides = [];
                const isElectron = Boolean(window.electronAPI && window.electronAPI.isElectron && typeof window.electronAPI.extractPptxNative === 'function');
                const candidateRoster = (options && options.candidateSites && options.candidateSites.length > 0) ? options.candidateSites : (hoardings || []);

                if (isElectron) {
                    updateFileProcessing({ phase: `Desktop Slide Engine: Processing PPT (${fileSizeMB.toFixed(1)}MB)...`, progress: 10 });
                    const removeListener = window.electronAPI.onPptxProgress 
                        ? window.electronAPI.onPptxProgress((p) => {
                            if (p && p.phase) {
                                updateFileProcessing({ phase: p.phase, progress: p.progress || 25 });
                            }
                        })
                        : null;

                    try {
                        const arrayBuffer = await file.arrayBuffer();
                        const nativeRes = await window.electronAPI.extractPptxNative({
                            filePath: file.path || '',
                            fileBuffer: arrayBuffer,
                            sites: candidateRoster,
                            groqApiKey: localStorage.getItem('adh_groq_api_key') || ''
                        });

                        if (removeListener) removeListener();
                        if (!nativeRes || !nativeRes.success || !nativeRes.slides) {
                            throw new Error(nativeRes?.error || 'Native extraction error');
                        }
                        slides = nativeRes.slides;
                    } catch (nativeErr) {
                        if (removeListener) removeListener();
                        console.warn('[Desktop Native Fallback to Web Engine]:', nativeErr);
                        updateFileProcessing({ phase: `Reading PPT file (${fileSizeMB.toFixed(1)}MB)...`, progress: 15 });
                        const arrayBuffer = await file.arrayBuffer();
                        slides = await parsePptx(arrayBuffer, candidateRoster, (progress, phase) => updateFileProcessing({ phase, progress }));
                    }
                } else {
                    updateFileProcessing({ phase: `Reading PPT file (${fileSizeMB.toFixed(1)}MB)...`, progress: 15 });
                    const arrayBuffer = await file.arrayBuffer();

                    updateFileProcessing({ phase: 'Analyzing slides and extracting high-res photos...', progress: 35 });
                    slides = await parsePptx(arrayBuffer, candidateRoster, (progress, phase) => updateFileProcessing({ phase, progress }));
                }

                if (!slides || slides.length === 0) {
                    throw new Error('No valid slides could be found in the PPT.');
                }

                const processableSlides = slides.filter(s => s.photoCandidates && s.photoCandidates.length > 0);
                if (processableSlides.length === 0) {
                    throw new Error('No photos could be found in this PPT presentation.');
                }

                updateFileProcessing({ 
                    phase: `Extracted ${processableSlides.length} slides! Syncing photos to Google Cloud Server...`,
                    progress: 45 
                });

                let completed = 0;
                let syncedCount = 0;
                const failedSlidesList = [];
                const batchUpdates = [];
                
                // 🚀 OPTION B: High-Speed Concurrency Worker Pool (8 Parallel Workers with Zero Image Loss)
                const CONCURRENCY = 8;
                const queue = [...processableSlides];

                const processSlideTask = async (slide) => {
                    const photoCandidate = slide.photoCandidates?.[0];
                    if (!photoCandidate || (!photoCandidate.blob && !photoCandidate.base64)) {
                        completed++;
                        return;
                    }

                    const ai = slide.aiData || {};
                    const matchedSite = candidateRoster.find(h => h._SiteID === slide.suggestedSiteId || h.UniqueID === slide.suggestedSiteId || h.ID === slide.suggestedSiteId) || slide.matchedSite || slide.candidates?.[0]?.site || ai.matchedSite;
                    
                    let fallbackName = `Slide_${slide.number}`;
                    if (ai.locationName) {
                        fallbackName = ai.locationName;
                    } else if (slide.text && slide.text.trim().length > 0) {
                        fallbackName = slide.text.trim().replace(/\s+/g, ' ').substring(0, 100);
                    }
                    const siteName = matchedSite ? (matchedSite['Locality Site Location'] || matchedSite['Location '] || matchedSite.Location || matchedSite._SiteID) : fallbackName;

                    // 🏷️ Clean Sanitize Helper (Preserves clean words, eliminates invalid characters)
                    const sanitizeNamePart = (val) => String(val || '').replace(/[/[\\]?%*:|"<>_]/g, ' ').replace(/\s+/g, ' ').trim();

                    // 🏷️ Rich File Name EXACT FORMAT: Meerut_Begum Bridge_Facing_Delhi Road_28.998107_77.705821.jpg
                    const city = sanitizeNamePart(matchedSite?.City || ai.city || 'Meerut') || 'Meerut';
                    const loc = sanitizeNamePart(matchedSite?.Location || matchedSite?.['Locality Site Location'] || matchedSite?.['Location '] || ai.locationName || fallbackName);
                    
                    const facingValue = matchedSite?.Facing || ai.facing || '';
                    const facingClean = sanitizeNamePart(facingValue);
                    const facingPart = facingClean ? `Facing_${facingClean}` : 'Facing_NA';

                    let lat = matchedSite?.Latitude || matchedSite?.['Lat.'] || ai.latitude;
                    let lng = matchedSite?.Longitude || matchedSite?.['Long.'] || ai.longitude;
                    if ((!lat || !lng) && ai.gpsStamp) {
                        const parts = String(ai.gpsStamp).split(/[,/\s|]+/).map(s => s.trim()).filter(Boolean);
                        if (parts.length >= 2) {
                            lat = lat || parts[0];
                            lng = lng || parts[1];
                        }
                    }

                    let coordPart = '';
                    if (lat && lng) {
                        const cleanLat = String(lat).replace(/[^0-9.-]/g, '').trim();
                        const cleanLng = String(lng).replace(/[^0-9.-]/g, '').trim();
                        if (cleanLat && cleanLng) {
                            coordPart = `${cleanLat}_${cleanLng}`;
                        }
                    }
                    if (!coordPart) {
                        coordPart = `Slide_${slide.number}`;
                    }
                    const fileTimestamp = Date.now();
                    const descriptiveFileName = `${city}_${loc}_${facingPart}_${coordPart}_${fileTimestamp}.jpg`;

                    const brackets = photoCandidate.brackets || slide.brackets || null;
                    let pureBase64 = '';

                    // 1. If photo has a Blob, compress and burn authentic red corner target brackets (┌ ┘)
                    if (photoCandidate.blob) {
                        try {
                            const compressedDataUrl = await compressImage(photoCandidate.blob, 1440, 0.82, brackets);
                            pureBase64 = compressedDataUrl ? compressedDataUrl.replace(/^data:image\/[a-z0-9+-]+;base64,/, '') : '';
                        } catch (compErr) {
                            console.warn(`[Compression Fallback] Slide ${slide.number}:`, compErr);
                        }

                        if (!pureBase64) {
                            try {
                                const directBase64 = await blobToBase64(photoCandidate.blob);
                                if (directBase64) {
                                    pureBase64 = directBase64.replace(/^data:image\/[a-z0-9+-]+;base64,/, '');
                                }
                            } catch (fallbackErr) {
                                console.warn(`[Direct Base64 Fallback] Slide ${slide.number}:`, fallbackErr);
                            }
                        }
                    } else if (photoCandidate.base64) {
                        // 2. Native Electron base64: if brackets exist, burn them onto canvas
                        const cleanRawB64 = photoCandidate.base64.replace(/^data:image\/[a-z0-9+-]+;base64,/, '');
                        if (brackets) {
                            try {
                                const byteCharacters = atob(cleanRawB64);
                                const byteNumbers = new Uint8Array(byteCharacters.length);
                                for (let bi = 0; bi < byteCharacters.length; bi++) {
                                    byteNumbers[bi] = byteCharacters.charCodeAt(bi);
                                }
                                const blobFromB64 = new Blob([byteNumbers], { type: photoCandidate.mimeType || 'image/jpeg' });
                                const compressedDataUrl = await compressImage(blobFromB64, 1440, 0.82, brackets);
                                pureBase64 = compressedDataUrl ? compressedDataUrl.replace(/^data:image\/[a-z0-9+-]+;base64,/, '') : cleanRawB64;
                            } catch (b64BracketErr) {
                                console.warn(`[Base64 Bracket Stamping Notice] Slide ${slide.number}:`, b64BracketErr);
                                pureBase64 = cleanRawB64;
                            }
                        } else {
                            pureBase64 = cleanRawB64;
                        }
                    }

                    let success = false;
                    for (let attempt = 1; attempt <= 2 && !success; attempt++) {
                        try {
                            // 🚀 Phase 1: Fast Direct Cloud Upload (Zero Lock Contention)
                            const res = await postDirect({
                                action: 'pureUpload',
                                sessionToken: getAdminSession(),
                                fileName: descriptiveFileName,
                                fileData: pureBase64,
                                mimeType: photoCandidate.mimeType || 'image/jpeg',
                                overwrite: true
                            });

                            if (res && res.success && res.url) {
                                const hasNoMainImage = !matchedSite || (!matchedSite.ImageURL && !matchedSite['IMAGE 1'] && !matchedSite['Image URL']);
                                const isSaveToHistoryOnly = (options?.pptDestination === 'history') && !hasNoMainImage;

                                // 🏛️ Generate permanent physical Visual Landmark description for this site photo
                                let landmarkDesc = (matchedSite?.Visual_Landmarks || matchedSite?.['Visual Landmarks'] || '').trim();
                                if (!landmarkDesc && pureBase64) {
                                    try {
                                        landmarkDesc = await generateVisualLandmarksWithGemini(pureBase64, matchedSite || {
                                            siteName,
                                            facing: facingValue,
                                            Media: matchedSite?.Media || matchedSite?.['Type of Site (Unipole/Billboard)'] || 'Unipole'
                                        });
                                    } catch (lErr) {
                                        console.warn(`[PPT Slide ${slide.number} Landmark Error]:`, lErr);
                                    }
                                }

                                if (isSaveToHistoryOnly) {
                                    const stamped = `${res.url}|${Date.now()}${coordPart ? `|${coordPart.replace(/_/g, ' ')}` : ''}`;
                                    batchUpdates.push({
                                        siteId: matchedSite?._SiteID || '',
                                        sl: matchedSite?.SL || '',
                                        siteName: siteName,
                                        facing: facingValue,
                                        status: ai.status || matchedSite?.STATUS || 'Available',
                                        fields: {
                                            ExecutionHistory: stamped,
                                            ...(landmarkDesc ? { Visual_Landmarks: landmarkDesc, 'Visual Landmarks': landmarkDesc } : {}),
                                            ...(brackets ? { Bounding_Brackets: JSON.stringify(brackets) } : {})
                                        },
                                        newSiteData: !matchedSite ? {
                                            siteName: siteName,
                                            facing: facingValue,
                                            latLong: lat && lng ? `${lat},${lng}` : (ai.gpsStamp || ''),
                                            ...(landmarkDesc ? { Visual_Landmarks: landmarkDesc, 'Visual Landmarks': landmarkDesc } : {}),
                                            ...(brackets ? { Bounding_Brackets: JSON.stringify(brackets) } : {})
                                        } : undefined
                                    });
                                    if (matchedSite) {
                                        if (brackets && !matchedSite.boundingBrackets) {
                                            matchedSite.boundingBrackets = brackets;
                                        }
                                        if (landmarkDesc && !matchedSite.Visual_Landmarks) {
                                            matchedSite.Visual_Landmarks = landmarkDesc;
                                            matchedSite['Visual Landmarks'] = landmarkDesc;
                                        }
                                        recordSiteHistory(matchedSite, {
                                            url: res.url,
                                            preview: res.url,
                                            timestamp: Date.now(),
                                            date: new Date().toISOString(),
                                            source: 'PPT Slide Upload'
                                        });
                                    }
                                } else {
                                    // As Main Image (and also record in history)
                                    const stamped = `${res.url}|${Date.now()}${coordPart ? `|${coordPart.replace(/_/g, ' ')}` : ''}`;
                                    batchUpdates.push({
                                        siteId: matchedSite?._SiteID || '',
                                        sl: matchedSite?.SL || '',
                                        siteName: siteName,
                                        facing: facingValue,
                                        url: res.url,
                                        status: ai.status || matchedSite?.STATUS || 'Available',
                                        fields: {
                                            ImageURL: res.url,
                                            'IMAGE 1': res.url,
                                            ExecutionHistory: stamped,
                                            ...(landmarkDesc ? { Visual_Landmarks: landmarkDesc, 'Visual Landmarks': landmarkDesc } : {}),
                                            ...(brackets ? { Bounding_Brackets: JSON.stringify(brackets) } : {})
                                        },
                                        newSiteData: !matchedSite ? {
                                            siteName: siteName,
                                            facing: facingValue,
                                            latLong: lat && lng ? `${lat},${lng}` : (ai.gpsStamp || ''),
                                            ...(landmarkDesc ? { Visual_Landmarks: landmarkDesc, 'Visual Landmarks': landmarkDesc } : {}),
                                            ...(brackets ? { Bounding_Brackets: JSON.stringify(brackets) } : {})
                                        } : undefined
                                    });
                                    if (matchedSite) {
                                        if (brackets && !matchedSite.boundingBrackets) {
                                            matchedSite.boundingBrackets = brackets;
                                        }
                                        if (landmarkDesc && !matchedSite.Visual_Landmarks) {
                                            matchedSite.Visual_Landmarks = landmarkDesc;
                                            matchedSite['Visual Landmarks'] = landmarkDesc;
                                        }
                                        const oldMaster = matchedSite.ImageURL || matchedSite["IMAGE 1"] || matchedSite["Image URL"] || '';
                                        if (oldMaster && !oldMaster.includes('unsplash.com')) {
                                            recordSiteHistory(matchedSite, {
                                                url: oldMaster,
                                                preview: oldMaster,
                                                timestamp: Date.now() - 1000,
                                                date: new Date().toISOString(),
                                                source: 'Previous Master Photo'
                                            });
                                        }
                                        matchedSite.ImageURL = res.url;
                                        matchedSite["IMAGE 1"] = res.url;
                                    }
                                }
                                syncedCount++;
                                success = true;
                            } else {
                                throw new Error(res?.error || 'Upload failed');
                            }
                        } catch (uploadErr) {
                            if (attempt < 2) {
                                await wait(1000);
                            } else {
                                console.warn(`[Slide Sync] Failed pure upload for slide ${slide.number}:`, uploadErr);
                                failedSlidesList.push({
                                    slide,
                                    descriptiveFileName,
                                    pureBase64,
                                    mimeType: photoCandidate.mimeType || 'image/jpeg',
                                    siteName,
                                    matchedSiteId: matchedSite?._SiteID || '',
                                    facing: facingValue,
                                    status: ai.status || matchedSite?.STATUS || 'Available',
                                    newSiteData: !matchedSite ? {
                                        siteName: siteName,
                                        facing: facingValue,
                                        latLong: lat && lng ? `${lat},${lng}` : (ai.gpsStamp || '')
                                    } : undefined
                                });
                            }
                        }
                    }

                    completed++;
                    const percent = Math.round(45 + (completed / processableSlides.length) * 50);
                    updateFileProcessing({
                        phase: `Slide Sync: ${completed}/${processableSlides.length} slides (${syncedCount} photos synced to Google Cloud Server)...`,
                        progress: percent
                    });
                };

                // Launch 8 concurrent parallel workers
                const workerThreads = Array.from({ length: Math.min(CONCURRENCY, processableSlides.length) }, async () => {
                    while (queue.length > 0) {
                        const item = queue.shift();
                        if (item) await processSlideTask(item);
                    }
                });

                await Promise.all(workerThreads);

                // 🚀 Phase 2: Atomic Batch Sync to Google Cloud
                if (batchUpdates.length > 0) {
                    updateFileProcessing({ phase: 'Phase 2: Atomic Batch Syncing to Google Cloud (1 sec)...', progress: 95 });
                    try {
                        const batchRes = await postDirect({
                            action: 'batchUpdateSheet',
                            sessionToken: getAdminSession(),
                            updates: batchUpdates
                        });
                        console.log('[Batch Sync Result]:', batchRes);
                        if (!batchRes || batchRes.success !== true) {
                            console.warn('[Batch Sync Incomplete/Failed, running parallel individual sync]:', batchRes?.error);
                            const chunkSize = 5;
                            for (let i = 0; i < batchUpdates.length; i += chunkSize) {
                                const chunk = batchUpdates.slice(i, i + chunkSize);
                                await Promise.allSettled(chunk.map(up => postDirect({
                                    action: 'updateHoarding',
                                    sessionToken: getAdminSession(),
                                    siteName: up.siteName,
                                    sl: up.sl,
                                    siteId: up.siteId,
                                    facing: up.facing,
                                    status: up.status,
                                    fields: up.fields
                                })));
                            }
                        }
                    } catch (batchErr) {
                        console.error('[Batch Sync Failed, running parallel individual sync]:', batchErr);
                        const chunkSize = 5;
                        for (let i = 0; i < batchUpdates.length; i += chunkSize) {
                            const chunk = batchUpdates.slice(i, i + chunkSize);
                            await Promise.allSettled(chunk.map(up => postDirect({
                                action: 'updateHoarding',
                                sessionToken: getAdminSession(),
                                siteName: up.siteName,
                                sl: up.sl,
                                siteId: up.siteId,
                                facing: up.facing,
                                status: up.status,
                                fields: up.fields
                            })));
                        }
                    }
                }

                releasePptxPreviews(slides);
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested', { detail: { action: 'pptUpload', fileName: file.name } }));
                await wait(1000);
                const freshData = await fetchHoardings();
                if (freshData?.length) setHoardings(freshData);

                if (failedSlidesList.length > 0) {
                    setMissedPptSlides(failedSlidesList);
                    completeBackgroundUpload('completed', `Processed ${syncedCount} of ${processableSlides.length} photos. ${failedSlidesList.length} photos require re-sync.`);
                } else {
                    setMissedPptSlides([]);
                    completeBackgroundUpload('completed', `Slide processing complete! All ${syncedCount} slide photos uploaded and synced to Google Cloud Server.`);
                }
            } catch (error) {
                completeBackgroundUpload('error', type === 'excel' ? `Excel preview failed: ${error.message}` : `PPT failed: ${error.message}`);
            }
        })();
    };

    const approveExcelImport = () => {
        if (!excelImportToken) return;
        setIsExcelApproving(true);
        setIsExcelImportOpen(false);
        setFileProcessing({ type: 'excel', fileName: excelImportPreview?.fileName || 'Excel import', phase: 'Importing approved rows to Google Cloud', progress: 100, startedAt: Date.now() });
        setUploadNotice({ status: 'processing', type: 'excel', fileName: excelImportPreview?.fileName || 'Excel import', estimate: '30-90 seconds', message: 'Estimated time: 30-90 seconds. Your Google Cloud import is running in the background.' });
        void (async () => {
            try {
                await postToScript({ action: 'approveExcelImport', sessionToken: getAdminSession(), token: excelImportToken });
                const result = await waitForExcelPreview(excelImportToken, ['IMPORTED', 'FAILED']);
                setExcelImportPreview(result);
                if (result.status !== 'IMPORTED') throw new Error(result.error || 'Import failed.');
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested', { detail: { action: 'approveExcelImport' } }));
                await wait(1800);
                const [freshData, grid] = await Promise.all([fetchHoardings(), fetchSheetGrid().catch(() => null)]);
                if (freshData && freshData.length > 0) {
                    setHoardings(freshData);
                    localStorage.setItem('hoardings_cache', JSON.stringify(freshData));
                }
                if (grid) {
                    setSheetHeaders(grid.headers);
                    setSheetRows(grid.rows);
                    setSheetLastSync(grid.updatedAt);
                    setSheetDirty(false);
                }
                completeBackgroundUpload('completed', 'Excel import is complete and the website data has been refreshed.');
            } catch (error) {
                completeBackgroundUpload('error', `Excel import failed: ${error.message}`);
            } finally {
                setIsExcelApproving(false);
            }
        })();
    };

    // ------------------------------------------------------------------
    // 🤖 AI DAILY UPDATE HANDLERS (GPS AUTOMATIC MATCH & HISTORY SYNC)
    // ------------------------------------------------------------------

    const handleDailyImageSelect = (e) => {
        const rawFiles = Array.from(e.target.files || e.dataTransfer?.files || []);
        if (e.target) e.target.value = '';

        // Accept image MIME or common camera extensions
        const imageFiles = rawFiles.filter(file => 
            (file.type && file.type.startsWith('image/')) || 
            /\.(jpe?g|jfif|png|webp|heic|heif|bmp|tiff?)$/i.test(file.name)
        );

        if (imageFiles.length === 0) return;

        const now = Date.now();
        const newImages = imageFiles.map((file, idx) => ({
            file,
            id: `proof_${now}_${idx}_${Math.random().toString(36).substr(2, 6)}`,
            fileName: file.name,
            fileSize: file.size,
            preview: URL.createObjectURL(file),
            persistentPreview: null,
            uploadedUrl: null,
            uploadMode: dailyUploadMode,
            matchedLocation: null,
            status: 'Unknown',
            confidence: 0,
            reasoning: '',
            analysis: null,
            gpsCoord: null,
            distanceM: null,
            aiLoading: true,
            uploaded: false,
            uploading: false,
            matchFailed: false,
            timestamp: now
        }));

        setDailyImages(prev => {
            const existing = Array.isArray(prev) ? prev : [];
            const incomingKeys = new Set(newImages.map(n => `${n.fileName}_${n.fileSize}`));
            // Keep existing cards visible (only replace exact duplicate fileName+fileSize re-uploads)
            // so adding new images never temporarily wipes existing cards from screen!
            const keptExisting = existing.filter(img => {
                const key = `${img.fileName || img.file?.name}_${img.fileSize || img.file?.size}`;
                return !incomingKeys.has(key);
            });
            return [...newImages, ...keptExisting];
        });

        // Kick off matching outside the React state updater callback
        setTimeout(() => processImagesWithAI(newImages), 30);

        // ⚡ Asynchronously generate persistent data URLs so refresh retains the photo
        newImages.forEach(async (item) => {
            try {
                const persistentDataUrl = await compressImage(item.file, 640, 0.65);
                setDailyImages(prev => prev.map(img => {
                    if (img.id === item.id) {
                        return {
                            ...img,
                            persistentPreview: img.uploadedUrl || persistentDataUrl,
                            preview: img.uploadedUrl || persistentDataUrl
                        };
                    }
                    return img;
                }));
            } catch (err) {
                console.warn('Persistent preview generation warning:', err);
            }
        });
    };

    const onDragOver = (e) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const onDragLeave = () => {
        setIsDragging(false);
    };

    const onDrop = (e) => {
        e.preventDefault();
        setIsDragging(false);
        handleDailyImageSelect(e);
    };

    const processImagesWithAI = async (currentBatch = null) => {
        const targetList = Array.isArray(currentBatch) ? currentBatch : dailyImages;
        const itemsToProcess = targetList.filter(img => 
            img && (!img.matchedLocation || img.matchFailed) && !img.uploaded && !img.uploading
        );

        if (itemsToProcess.length === 0) return;

        const targetIds = itemsToProcess.map(img => img.id);

        // Immediately flag all pending images as loading in the UI
        setDailyImages(prev => prev.map(img => 
            targetIds.includes(img.id) ? { ...img, aiLoading: true, matchFailed: false } : img
        ));

        const processSingleItem = async (itemId) => {
            try {
                const currentItem = itemsToProcess.find(img => img.id === itemId);
                if (!currentItem) return;

                setDailyImages(prev => prev.map(img => img.id === itemId ? { ...img, aiLoading: true } : img));

                // Convert file to base64 for AI & OCR
                const base64Data = await new Promise((resolve, reject) => {
                    if (!currentItem.file) {
                        const fallbackUrl = currentItem.persistentPreview || currentItem.uploadedUrl || currentItem.preview;
                        if (fallbackUrl) return resolve(fallbackUrl);
                        return reject(new Error('No file or data found for image ' + itemId));
                    }
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(currentItem.file);
                });

                // 🧠 Run deep GPS extraction & multi-tier matching (EXIF -> OCR GPS -> Vision AI -> OCR Text)
                const aiResult = await analyzeHoardingImage(base64Data, hoardings, currentItem.file);

                // 🎯 Resolve Target Hoarding Site with strict index & twin-facing awareness
                const normStr = (v) => String(v || '').trim().toLowerCase();
                const getSiteLoc = (h) => String(h?.["Locality Site Location"] || h?.["Location "] || h?.Location || '').trim();
                const getSiteFacing = (h) => String(h?.Facing || h?.['Traffic View'] || h?.facing || '').trim();
                const getSiteSL = (h) => String(h?.SL || h?.['S. No.'] || h?.['SL NO'] || '').trim();
                const facingMatches = (h, targetFacing) => {
                    if (!targetFacing) return true;
                    const hf = normStr(getSiteFacing(h));
                    const tf = normStr(targetFacing);
                    return hf === tf || (hf && tf && (hf.includes(tf) || tf.includes(hf)));
                };

                let matchedData = null;
                const idx = parseInt(aiResult.matchedIndex, 10);

                // 1. Highest priority: exact hoarding object/index returned by aiService
                if (aiResult.site && hoardings.includes(aiResult.site)) {
                    matchedData = aiResult.site;
                } else if (!isNaN(idx) && idx >= 0 && idx < hoardings.length) {
                    const byIdx = hoardings[idx];
                    const idxLoc = normStr(getSiteLoc(byIdx));
                    const aiLoc = normStr(aiResult.matchedLocation);
                    if (!aiLoc || idxLoc === aiLoc || idxLoc.includes(aiLoc) || aiLoc.includes(idxLoc)) {
                        matchedData = byIdx;
                    }
                }

                // 2. Fallback by _SiteID (disambiguated by facing if twin rows share ID)
                if (!matchedData && aiResult.matchedSiteId) {
                    const idMatches = hoardings.filter(h => (h._SiteID === aiResult.matchedSiteId || h.UniqueID === aiResult.matchedSiteId || h['Unique ID'] === aiResult.matchedSiteId));
                    if (idMatches.length === 1) {
                        matchedData = idMatches[0];
                    } else if (idMatches.length > 1) {
                        matchedData = idMatches.find(h => facingMatches(h, aiResult.facing)) || idMatches[0];
                    }
                }

                // 3. Fallback by SL + Facing (never pick wrong twin row when two sites share SL!)
                const targetSL = aiResult.sl || aiResult.site?.SL || aiResult.site?.['S. No.'] || aiResult.site?.['SL NO'];
                if (!matchedData && targetSL) {
                    const slMatches = hoardings.filter(h => getSiteSL(h) === String(targetSL).trim());
                    if (slMatches.length === 1) {
                        matchedData = slMatches[0];
                    } else if (slMatches.length > 1) {
                        matchedData = slMatches.find(h => facingMatches(h, aiResult.facing)) || slMatches[0];
                    }
                }

                // 4. Fallback by Location + Facing
                if (!matchedData && aiResult.matchedLocation) {
                    const aiLoc = normStr(aiResult.matchedLocation);
                    const locMatches = hoardings.filter(h => {
                        const name1 = normStr(h["Locality Site Location"]);
                        const name2 = normStr(h["Location "]);
                        const name3 = normStr(h.Location);
                        return name1 === aiLoc || name2 === aiLoc || name3 === aiLoc ||
                               (aiLoc.length > 5 && (name1.includes(aiLoc) || aiLoc.includes(name1)));
                    });
                    if (locMatches.length > 0) {
                        matchedData = (aiResult.facing && locMatches.find(h => facingMatches(h, aiResult.facing))) || locMatches[0];
                    }
                }

                const resolvedSL = matchedData ? getSiteSL(matchedData) : (aiResult.sl || '');
                const finalLocation = matchedData ? getSiteLoc(matchedData) : null;
                // Always lock resolvedFacing to the chosen hoarding row's canonical facing when present!
                const resolvedFacing = (matchedData ? getSiteFacing(matchedData) : '') || aiResult.facing || '';
                const resolvedSiteId = matchedData?._SiteID || matchedData?.UniqueID || matchedData?.['Unique ID'] || matchedData?.ID || '';
                const resolvedIndex = matchedData ? hoardings.indexOf(matchedData) : (!isNaN(idx) && idx >= 0 ? idx : -1);

                const matchUpdates = {
                    sl: resolvedSL,
                    matchedIndex: resolvedIndex,
                    matchedLocation: finalLocation,
                    matchedSiteId: resolvedSiteId,
                    facing: resolvedFacing,
                    twinCandidates: aiResult.twinCandidates || null,
                    clusterMatches: aiResult.clusterMatches || null,
                    visibleCount: aiResult.visibleCount || 1,
                    status: (matchedData?.STATUS || 'Available'),
                    confidence: aiResult.confidence || 0,
                    reasoning: aiResult.reasoning || '',
                    analysis: aiResult.analysis || '',
                    gpsCoord: aiResult.gpsCoord || null,
                    distanceM: aiResult.distanceM != null ? aiResult.distanceM : null,
                    aiLoading: false,
                    matchFailed: !finalLocation
                };

                // Update state cleanly while preserving any async persistentPreview generated concurrently
                setDailyImages(prev => prev.map(img => 
                    img.id === itemId ? { 
                        ...img, 
                        ...matchUpdates, 
                        preview: img.uploadedUrl || img.persistentPreview || img.preview,
                        aiLoading: false 
                    } : img
                ));

                // 🚀 AUTO-SYNC: If matched, upload image & save directly to hoarding history in background
                if (finalLocation) {
                    triggerAutoUpload(itemId, { ...currentItem, ...matchUpdates }).catch(err => {
                        console.error(`Auto-upload background error for ${itemId}:`, err);
                    });
                }

            } catch (error) {
                console.error(`AI Image Processing Error for item ${itemId}:`, error);
                setDailyImages(prev => prev.map(img => 
                    img.id === itemId ? { ...img, aiLoading: false, matchFailed: true } : img
                ));
            }
        };

        // ⚡ Concurrency pool: run up to 4 image matching workers in parallel for rapid detection
        const CONCURRENCY_LIMIT = 4;
        let cursor = 0;
        const workerCount = Math.min(CONCURRENCY_LIMIT, targetIds.length);
        const workers = Array.from({ length: workerCount }, async () => {
            while (cursor < targetIds.length) {
                const targetId = targetIds[cursor++];
                await processSingleItem(targetId);
                await new Promise(r => setTimeout(r, 200));
            }
        });

        await Promise.all(workers);
    };

    const triggerAutoUpload = async (itemIdOrIndex, imageData) => {
        setDailyImages(prev => prev.map(img => 
            (img.id === itemIdOrIndex || (typeof itemIdOrIndex === 'number' && prev.indexOf(img) === itemIdOrIndex))
                ? { ...img, uploading: true }
                : img
        ));

        try {
            let base64 = '';
            if (imageData.file) {
                base64 = await compressImage(imageData.file);
            } else if (imageData.persistentPreview || imageData.uploadedUrl || imageData.preview) {
                base64 = imageData.persistentPreview || imageData.uploadedUrl || imageData.preview;
            } else {
                setDailyImages(prev => prev.map(img => 
                    (img.id === itemIdOrIndex || (typeof itemIdOrIndex === 'number' && prev.indexOf(img) === itemIdOrIndex))
                        ? { ...img, uploading: false }
                        : img
                ));
                return;
            }

            // Find exact target site in hoardings list (Index + Facing + SiteID + SL aligned!)
            const normV = (v) => String(v || '').trim().toLowerCase();
            const getHLoc = (h) => normV(h?.["Locality Site Location"] || h?.["Location "] || h?.Location);
            const getHFac = (h) => normV(h?.Facing || h?.['Traffic View'] || h?.facing);
            const getHSL = (h) => String(h?.SL || h?.['S. No.'] || h?.['SL NO'] || '').trim();
            const sameFacing = (h) => {
                if (!imageData.facing) return true;
                const hf = getHFac(h);
                const df = normV(imageData.facing);
                return hf === df || (hf && df && (hf.includes(df) || df.includes(hf)));
            };

            let targetHoarding = null;
            // 1. Exact index when verified against location/facing
            if (imageData.matchedIndex != null && imageData.matchedIndex >= 0 && imageData.matchedIndex < hoardings.length) {
                const byIdx = hoardings[imageData.matchedIndex];
                const idxLoc = getHLoc(byIdx);
                const imgLoc = normV(imageData.matchedLocation);
                if ((!imgLoc || idxLoc === imgLoc || idxLoc.includes(imgLoc) || imgLoc.includes(idxLoc)) && sameFacing(byIdx)) {
                    targetHoarding = byIdx;
                }
            }
            // 2. SiteID + Facing (handles rows with copied _SiteID)
            if (!targetHoarding && imageData.matchedSiteId) {
                const idMatches = hoardings.filter(h => (h._SiteID === imageData.matchedSiteId || h.UniqueID === imageData.matchedSiteId || h['Unique ID'] === imageData.matchedSiteId));
                targetHoarding = idMatches.find(sameFacing) || idMatches[0] || null;
            }
            // 3. SL + Facing (handles twin rows sharing duplicate SL)
            if (!targetHoarding && imageData.sl) {
                const slMatches = hoardings.filter(h => getHSL(h) === String(imageData.sl).trim());
                targetHoarding = slMatches.find(sameFacing) || slMatches[0] || null;
            }
            // 4. Location + Facing
            if (!targetHoarding && imageData.matchedLocation) {
                const targetLoc = normV(imageData.matchedLocation);
                const locMatches = hoardings.filter(h => {
                    const l1 = normV(h["Locality Site Location"]);
                    const l2 = normV(h["Location "]);
                    const l3 = normV(h.Location);
                    return l1 === targetLoc || l2 === targetLoc || l3 === targetLoc;
                });
                targetHoarding = locMatches.find(sameFacing) || locMatches[0] || null;
            }

            const targetHoardingIdx = targetHoarding ? hoardings.indexOf(targetHoarding) : (imageData.matchedIndex ?? -1);

            const hasExistingMaster = targetHoarding && targetHoarding.ImageURL &&
                targetHoarding.ImageURL.trim() !== "" &&
                !targetHoarding.ImageURL.includes("unsplash.com");

            // Format coordinates string if present
            const gpsString = imageData.gpsCoord 
                ? `${imageData.gpsCoord.lat.toFixed(6)}, ${imageData.gpsCoord.lng.toFixed(6)}` 
                : '';

            const targetSL = targetHoarding ? (targetHoarding.SL || targetHoarding['S. No.'] || targetHoarding['SL NO'] || '') : (imageData.sl || '');
            const siteNameResolved = targetHoarding ? (targetHoarding["Locality Site Location"] || targetHoarding["Location "] || targetHoarding.Location) : imageData.matchedLocation;
            const siteIdResolved = targetHoarding ? (targetHoarding._SiteID || targetHoarding.UniqueID || targetHoarding["Unique ID"] || targetHoarding.ID || '') : (imageData.matchedSiteId || '');
            const facingResolved = (targetHoarding ? (targetHoarding.Facing || targetHoarding['Traffic View']) : '') || imageData.facing || '';
            const effectiveMode = imageData.uploadMode || dailyUploadMode || 'history_only';

            // 🏛️ Check or generate permanent Visual Landmark Fingerprint
            let landmarkDesc = (targetHoarding?.Visual_Landmarks || targetHoarding?.['Visual Landmarks'] || '').trim();
            if (!landmarkDesc && base64) {
                try {
                    landmarkDesc = await generateVisualLandmarksWithGemini(base64, targetHoarding || { siteName: siteNameResolved, facing: facingResolved });
                } catch (lErr) {
                    console.warn('[Visual Landmark Fingerprint Warning]:', lErr);
                }
            }

            // ☁️ Sync directly to Google Drive & Google Sheets ExecutionHistory via Google Apps Script
            // mode: 'archive' = New file -> History only (master image unchanged)
            // mode: 'archive_existing' = Current Master -> History, New file -> Master Image in inventory
            const syncRes = await syncToGoogleSheet({
                action: 'updateHoarding',
                sl: targetSL,
                siteName: siteNameResolved,
                siteId: siteIdResolved,
                facing: facingResolved,
                fields: { 
                    "SL": targetSL,
                    Facing: facingResolved,
                    ...(landmarkDesc ? { "Visual_Landmarks": landmarkDesc } : {})
                },
                fileData: base64,
                mimeType: 'image/jpeg',
                mode: effectiveMode === 'replace_master' ? 'archive_existing' : 'archive',
                gps: gpsString,
                isDailyProof: true
            });

            // Extract Google Drive URL from Apps Script response (or fall back to active preview)
            const driveUrl = syncRes?.imageUrl || syncRes?.fileUrl || syncRes?.result?.imageUrl || syncRes?.data?.imageUrl || '';
            const finalProofUrl = driveUrl ? getDirectDriveLink(driveUrl) : (imageData.uploadedUrl || imageData.persistentPreview || imageData.preview || '');
            console.log("☁️ [Daily Proof] Uploaded to Google Drive & Sheet ExecutionHistory:", driveUrl || finalProofUrl, "Mode:", effectiveMode);

            // 🛡️ Post-Sync In-Flight Guard: Check if user rejected/dismissed this card while upload was in progress!
            let wasRejectedOrDismissed = false;
            try {
                const rawDismissed = localStorage.getItem('adh_dismissed_daily_proofs');
                if (rawDismissed) {
                    const parsedD = JSON.parse(rawDismissed);
                    if (Array.isArray(parsedD)) {
                        wasRejectedOrDismissed = parsedD.some(d => 
                            d.id === itemIdOrIndex ||
                            (d.url && (d.url === imageData.preview || d.url === imageData.persistentPreview || d.url === imageData.uploadedUrl))
                        );
                    }
                }
            } catch {}

            if (wasRejectedOrDismissed) {
                console.warn(`[Daily Proof] Aborting post-upload: card ${itemIdOrIndex} was rejected while sync was in flight.`);
                // Clean up newly created photo from cloud so it does not linger or resurrect
                if (driveUrl) {
                    syncToGoogleSheet({
                        action: 'deleteHistoryPhoto',
                        sl: targetSL,
                        photoUrl: driveUrl,
                        fileId: extractDriveId(driveUrl)
                    }).catch(e => console.warn('Rollback rejected in-flight upload notice:', e));
                }
                return;
            }

            // Mark uploaded in UI with verified URL (fallback to in-memory preview during upload)
            setDailyImages(prev => prev.map(img => {
                const matches = img.id === itemIdOrIndex || (typeof itemIdOrIndex === 'number' && prev.indexOf(img) === itemIdOrIndex);
                if (matches) {
                    return {
                        ...img,
                        uploaded: true,
                        uploading: false,
                        timestamp: Date.now(),
                        uploadedUrl: finalProofUrl,
                        persistentPreview: finalProofUrl,
                        preview: finalProofUrl,
                        driveSaved: !!driveUrl,
                        lastSyncedSl: targetSL,
                        lastSyncedIndex: targetHoardingIdx,
                        lastSyncedFacing: facingResolved,
                        visualLandmarks: landmarkDesc || img.visualLandmarks || ''
                    };
                }
                return img;
            }));

            // Construct new history entry with verified URL (Google Drive URL or clean preview)
            const newHistoryItem = {
                url: finalProofUrl,
                preview: finalProofUrl,
                timestamp: Date.now(),
                date: new Date().toISOString(),
                gps: gpsString,
                source: effectiveMode === 'replace_master' ? 'New Campaign Banner' : 'Daily Execution Proof (GPS Auto-Match)',
                facing: facingResolved,
                status: targetHoarding?.STATUS || 'Available',
                confidence: imageData.confidence,
                reasoning: imageData.reasoning
            };

            const siteTargetForHistory = targetHoarding || {
                SL: targetSL,
                'S. No.': targetSL,
                _SiteID: siteIdResolved,
                UniqueID: siteIdResolved,
                'Location ': siteNameResolved,
                Location: siteNameResolved,
                Facing: facingResolved
            };
            // 💾 Record to local verification history
            recordSiteHistory(siteTargetForHistory, newHistoryItem);

            // 🛡️ Record local site edit so stale GViz CSV caches or version reloads never revert the newly synced master image or landmarks
            const allImageAliasFields = (effectiveMode === 'replace_master' || !hasExistingMaster) && finalProofUrl ? {
                ImageURL: finalProofUrl,
                imageurl: finalProofUrl,
                "Image URL": finalProofUrl,
                "Site Photo": finalProofUrl,
                "IMAGE 1": finalProofUrl,
                Picture: finalProofUrl,
                "Image Link": finalProofUrl,
                imageLink: finalProofUrl,
                Image: finalProofUrl,
                image: finalProofUrl,
                Photo: finalProofUrl,
                photo: finalProofUrl
            } : {};

            recordLocalSiteEdit(siteTargetForHistory, {
                ...allImageAliasFields,
                ...(facingResolved ? { Facing: facingResolved } : {}),
                ...(landmarkDesc ? {
                    Visual_Landmarks: landmarkDesc,
                    "Visual Landmarks": landmarkDesc,
                    Structure_Notes: landmarkDesc
                } : {})
            });

            // 💾 Update Hoarding state in React (strictly targeting ONLY the single resolved row)
            setHoardings(prev => {
                const nextList = prev.map((h, hIdx) => {
                    const isTarget = targetHoarding
                        ? (h === targetHoarding || (targetHoardingIdx >= 0 && hIdx === targetHoardingIdx))
                        : ((targetHoardingIdx >= 0 && hIdx === targetHoardingIdx) ||
                           (siteIdResolved && (h._SiteID === siteIdResolved || h.UniqueID === siteIdResolved) && sameFacing(h)) ||
                           (targetSL && getHSL(h) === String(targetSL).trim() && sameFacing(h)));

                    if (isTarget) {
                        const currentHist = Array.isArray(h.History) ? h.History : parseHistoryString(h.ExecutionHistory || h.History || '');

                        if (effectiveMode === 'replace_master') {
                            const oldMaster = h.ImageURL || h["IMAGE 1"] || h["Image URL"] || h.image || '';
                            const hasValidOldMaster = oldMaster && oldMaster.trim() !== "" && !oldMaster.includes("unsplash.com") && !oldMaster.startsWith("data:image/");
                            
                            let updatedHist = [...currentHist];
                            let histEntryString = '';

                            if (hasValidOldMaster) {
                                const oldMasterHistoryItem = {
                                    url: oldMaster,
                                    preview: oldMaster,
                                    timestamp: Date.now(),
                                    date: new Date().toISOString(),
                                    gps: gpsString || h.Coordinates || '',
                                    source: 'Archived Campaign Banner',
                                    facing: facingResolved || h.Facing,
                                    status: h.STATUS || 'Available'
                                };
                                recordSiteHistory(siteTargetForHistory, oldMasterHistoryItem);
                                updatedHist = [oldMasterHistoryItem, ...currentHist.filter(item => {
                                    const u = typeof item === 'object' ? (item.url || item.preview || '') : item;
                                    return u !== oldMaster;
                                })];
                                histEntryString = `${oldMaster}|${Date.now()}${gpsString ? '|' + gpsString : ''}`;
                            }

                            const updatedExecutionHistory = histEntryString
                                ? (h.ExecutionHistory ? `${h.ExecutionHistory},${histEntryString}` : histEntryString)
                                : (h.ExecutionHistory || '');

                            return {
                                ...h,
                                STATUS: h.STATUS || 'Available',
                                Facing: facingResolved || h.Facing,
                                ...allImageAliasFields,
                                History: updatedHist,
                                ExecutionHistory: updatedExecutionHistory,
                                Visual_Landmarks: landmarkDesc || h.Visual_Landmarks || '',
                                "Visual Landmarks": landmarkDesc || h['Visual Landmarks'] || '',
                                Structure_Notes: landmarkDesc || h.Structure_Notes || ''
                            };
                        } else {
                            // history_only (Default)
                            const hasValidOldImage = h.ImageURL && h.ImageURL.trim() !== "" && !h.ImageURL.includes("unsplash.com") && !h.ImageURL.startsWith("data:image/");
                            const newHist = finalProofUrl
                                ? [newHistoryItem, ...currentHist.filter(item => {
                                    const u = typeof item === 'object' ? (item.url || item.preview || '') : item;
                                    return u !== finalProofUrl && typeof u === 'string';
                                })]
                                : currentHist;

                            const histEntryString = `${finalProofUrl}|${Date.now()}${gpsString ? '|' + gpsString : ''}`;
                            const updatedExecutionHistory = finalProofUrl
                                ? (h.ExecutionHistory ? `${h.ExecutionHistory},${histEntryString}` : histEntryString)
                                : (h.ExecutionHistory || '');

                            return {
                                ...h,
                                STATUS: h.STATUS || 'Available',
                                Facing: facingResolved || h.Facing,
                                ...(!hasValidOldImage && finalProofUrl ? allImageAliasFields : {}),
                                ImageURL: (hasValidOldImage || !finalProofUrl) ? h.ImageURL : finalProofUrl,
                                History: newHist,
                                ExecutionHistory: updatedExecutionHistory,
                                Visual_Landmarks: landmarkDesc || h.Visual_Landmarks || '',
                                "Visual Landmarks": landmarkDesc || h['Visual Landmarks'] || '',
                                Structure_Notes: landmarkDesc || h.Structure_Notes || ''
                            };
                        }
                    }
                    return h;
                });

                try {
                    localStorage.setItem('hoardings_cache', JSON.stringify(nextList));
                } catch (cacheErr) {}
                return nextList;
            });

            // 🎯 SYNC COMPANION ADJACENT SITES (If 2 or 3 adjacent hoardings matched in single shot)
            if (imageData.clusterMatches && imageData.clusterMatches.length > 1) {
                const companionSites = imageData.clusterMatches.filter(c => {
                    const cIdx = c.index != null ? c.index : c.candidateIndex;
                    const cSL = String(c.sl || c.site?.SL || '').trim();
                    const cSiteId = String(c.siteId || c.site?._SiteID || c.site?.UniqueID || '').trim();
                    if (targetHoardingIdx >= 0 && cIdx != null && cIdx >= 0) {
                        return cIdx !== targetHoardingIdx;
                    }
                    if (siteIdResolved && cSiteId) return cSiteId !== String(siteIdResolved).trim();
                    if (targetSL && cSL) return cSL !== String(targetSL).trim();
                    return false;
                });

                for (const comp of companionSites) {
                    const compSL = comp.sl || comp.site?.SL || comp.site?.['S. No.'] || '';
                    const compSiteName = comp.siteName || comp.site?.["Locality Site Location"] || comp.site?.["Location "] || comp.site?.Location || '';
                    const compFacing = comp.facing || comp.site?.Facing || '';
                    const compSiteId = comp.site?._SiteID || comp.site?.UniqueID || comp.site?.['Unique ID'] || comp.siteId || '';

                    // 1. Sync to Google Sheets ExecutionHistory
                    syncToGoogleSheet({
                        action: 'updateHoarding',
                        sl: compSL,
                        siteName: compSiteName,
                        siteId: compSiteId,
                        facing: compFacing,
                        fields: {
                            "SL": compSL,
                            Facing: compFacing
                        },
                        fileData: base64,
                        mimeType: 'image/jpeg',
                        mode: 'archive',
                        gps: gpsString,
                        isDailyProof: true
                    }).catch(e => console.warn(`[Companion Auto-Sync Notice] Site SL #${compSL}:`, e));

                    // 2. Record in local history
                    const compTargetForHistory = comp.site || {
                        SL: compSL,
                        'S. No.': compSL,
                        _SiteID: compSiteId,
                        'Location ': compSiteName,
                        Location: compSiteName,
                        Facing: compFacing
                    };
                    recordSiteHistory(compTargetForHistory, newHistoryItem);

                    // 3. Update React state & ExecutionHistory for companion site
                    setHoardings(prev => {
                        const nextList = prev.map(h => {
                            const isComp = (compSL && String(h.SL || h['S. No.'] || '').trim() === String(compSL).trim()) ||
                                           (compSiteId && (h._SiteID === compSiteId || h.UniqueID === compSiteId));
                            if (isComp) {
                                const currentHist = Array.isArray(h.History) ? h.History : parseHistoryString(h.ExecutionHistory || h.History || '');
                                const newHist = finalProofUrl ? [newHistoryItem, ...currentHist.filter(i => (typeof i === 'object' ? i.url : i) !== finalProofUrl)] : currentHist;
                                const histEntryString = `${finalProofUrl}|${Date.now()}${gpsString ? '|' + gpsString : ''}`;
                                const updatedExecHist = finalProofUrl ? (h.ExecutionHistory ? `${h.ExecutionHistory},${histEntryString}` : histEntryString) : (h.ExecutionHistory || '');
                                return {
                                    ...h,
                                    History: newHist,
                                    ExecutionHistory: updatedExecHist
                                };
                            }
                            return h;
                        });
                        try { localStorage.setItem('hoardings_cache', JSON.stringify(nextList)); } catch {}
                        return nextList;
                    });
                }
            }

            // ⚡ Broadcast sync event so other devices & listeners refresh instantly
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
            }
        } catch (error) {
            console.error("Auto-sync failed with error:", error);
            setDailyImages(prev => prev.map((img, idx) => 
                (img.id === itemIdOrIndex || idx === itemIdOrIndex) ? { ...img, uploading: false } : img
            ));
        }
    };

    const handleBatchGenerateVisualLandmarks = async () => {
        const sitesNeeding = hoardings.filter(h => {
            const hasLandmark = Boolean((h.Visual_Landmarks || h['Visual Landmarks'] || h.Structure_Notes || '').trim());
            const hasPhoto = Boolean(h.ImageURL || h['IMAGE 1'] || h['Image URL']);
            return !hasLandmark && hasPhoto;
        });

        if (sitesNeeding.length === 0) {
            showToast('All inventory sites with photos already have Visual Landmarks!', 'info');
            return;
        }

        const confirmed = await appConfirm({
            title: 'Auto-Generate Visual Landmarks?',
            message: `Visual Landmark Scanner will inspect site photos and generate civil engineering landmarks for ${sitesNeeding.length} sites.`,
            bullets: [
                'Identifies mounting type, road carriage-way, traffic grade, and permanent civil anchors.',
                'Updates both your local dashboard and Google Cloud database.',
                'Strictly preserves neutral OOH physical features without brand names.'
            ],
            confirmText: `Generate for ${sitesNeeding.length} Sites`,
            cancelText: 'Cancel',
            type: 'info'
        });
        if (!confirmed) return;

        setIsGeneratingLandmarks(true);
        setLandmarkProgress({ current: 0, total: sitesNeeding.length });
        showToast(`Starting visual landmark scan for ${sitesNeeding.length} sites...`, 'info');

        let successCount = 0;
        try {
            for (let i = 0; i < sitesNeeding.length; i++) {
                const site = sitesNeeding[i];
                setLandmarkProgress({ current: i + 1, total: sitesNeeding.length });
                const photoUrl = site.ImageURL || site['IMAGE 1'] || site['Image URL'];
                const siteName = site['Locality Site Location'] || site['Location '] || site.Location || `Site #${site.SL}`;
                
                try {
                    const landmarkDesc = await generateVisualLandmarksWithGemini(photoUrl, site);
                    if (landmarkDesc) {
                        site.Visual_Landmarks = landmarkDesc;
                        site['Visual Landmarks'] = landmarkDesc;
                        await postDirect({
                            action: 'updateHoarding',
                            sessionToken: getAdminSession(),
                            siteName: siteName,
                            sl: site.SL,
                            siteId: site._SiteID,
                            fields: { Visual_Landmarks: landmarkDesc }
                        });
                        successCount++;
                    }
                } catch (e) {
                    console.warn(`[Landmark generation failed for SL #${site.SL}]:`, e);
                }
            }
            showToast(`✅ Generated Visual Landmarks for ${successCount} sites!`, 'success');
            const fresh = await fetchHoardings(true);
            if (fresh?.length) setHoardings(fresh);
        } catch (err) {
            showToast(`Visual Landmark generation stopped: ${err.message}`, 'error');
        } finally {
            setIsGeneratingLandmarks(false);
            setLandmarkProgress({ current: 0, total: 0 });
        }
    };

    const dumpUnmatchedImages = async () => {
        const unmatched = dailyImages.filter(img => img.matchFailed && !img.uploaded && !img.uploading);
        if (unmatched.length === 0) {
            showToast("No unmatched images to dump.", "info");
            return;
        }

        const confirmed = await appConfirm({
            title: "Dump Unmatched Images?",
            message: `Are you sure you want to dump ${unmatched.length} unmatched images?`,
            bullets: [
                "They will be saved to the Dumping log for audit records.",
                "They will be removed from the active Daily Updates view."
            ],
            confirmText: "Dump Images",
            cancelText: "Cancel",
            type: "warning"
        });
        if (!confirmed) return;

        // Process each unmatched image one by one using item.id
        for (const imgData of unmatched) {
            setDailyImages(prev => prev.map(img => img.id === imgData.id ? { ...img, uploading: true } : img));

            try {
                const base64 = await new Promise((resolve) => {
                    if (!imgData.file) {
                        return resolve(imgData.persistentPreview || imgData.uploadedUrl || imgData.preview || '');
                    }
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.readAsDataURL(imgData.file);
                });

                await postToScript({
                    action: 'dumpImage',
                    siteName: 'UNIDENTIFIED',
                    fileData: base64,
                    mimeType: imgData.file?.type || 'image/jpeg',
                    reasoning: imgData.reasoning || "Location could not be auto-matched"
                });

                // Remove from list after success by ID
                setDailyImages(prev => prev.filter(img => img.id !== imgData.id));
            } catch (err) {
                console.error("Dumping failed for item", imgData.id, err);
                setDailyImages(prev => prev.map(img => img.id === imgData.id ? { ...img, uploading: false } : img));
            }
        }
    };

    const uploadDailyUpdate = async (itemIdOrIndex) => {
        const img = typeof itemIdOrIndex === 'string'
            ? dailyImages.find(i => i.id === itemIdOrIndex)
            : dailyImages[itemIdOrIndex];
        if (!img) return;
        if (!img.matchedLocation) return showToast("Please select a location first.", "warning");

        // Direct call to the unified triggerAutoUpload engine
        await triggerAutoUpload(img.id || itemIdOrIndex, img);
    };

    const handleConfirmAndSync = async (itemIdOrIndex) => {
        const img = typeof itemIdOrIndex === 'string'
            ? dailyImages.find(i => i.id === itemIdOrIndex)
            : dailyImages[itemIdOrIndex];
        if (!img) return;
        if (!img.matchedLocation) return showToast("Please select a location first.", "warning");

        const targetSL = img.sl ? String(img.sl).trim() : '';
        const targetIdx = img.matchedIndex != null ? img.matchedIndex : -1;
        const lastSyncedSL = img.lastSyncedSl ? String(img.lastSyncedSl).trim() : '';
        const lastSyncedIdx = img.lastSyncedIndex != null ? img.lastSyncedIndex : -1;
        const lastSyncedFacing = img.lastSyncedFacing ? String(img.lastSyncedFacing).trim().toLowerCase() : '';
        const finalProofUrl = img.uploadedUrl || img.preview || img.persistentPreview;

        // If previously synced to a different site/facing, cleanly remove from the old site first
        const changedSite = (lastSyncedIdx >= 0 && targetIdx >= 0 && lastSyncedIdx !== targetIdx) ||
                            (lastSyncedSL && lastSyncedSL !== targetSL) ||
                            (lastSyncedFacing && img.facing && lastSyncedFacing !== String(img.facing).trim().toLowerCase());
        if (changedSite && finalProofUrl) {
            const oldSite = (lastSyncedIdx >= 0 && hoardings[lastSyncedIdx]) ||
                            (lastSyncedSL && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === lastSyncedSL && (!lastSyncedFacing || String(h.Facing || h['Traffic View'] || '').trim().toLowerCase() === lastSyncedFacing))) ||
                            (lastSyncedSL && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === lastSyncedSL));
            if (oldSite) {
                removeSiteHistory(oldSite, finalProofUrl);
                const oldLocName = oldSite["Locality Site Location"] || oldSite["Location "] || oldSite.Location || '';
                syncToGoogleSheet({
                    action: 'deleteHistoryItem',
                    siteName: oldLocName,
                    sl: oldSite.SL || lastSyncedSL,
                    siteId: oldSite._SiteID || oldSite.UniqueID || '',
                    facing: oldSite.Facing || oldSite['Traffic View'] || '',
                    imageUrl: finalProofUrl
                }, 0).catch(err => console.warn('Clean previous site sync notice:', err));
            }
        }

        setDailyImages(prev => prev.map(item => item.id === (img.id || itemIdOrIndex) ? { ...item, uploading: true, lastSyncedSl: targetSL, lastSyncedIndex: targetIdx, lastSyncedFacing: img.facing || '' } : item));
        try {
            await triggerAutoUpload(img.id || itemIdOrIndex, { ...img, lastSyncedSl: targetSL, lastSyncedIndex: targetIdx, lastSyncedFacing: img.facing || '' });
            showToast(`Confirmed & Synced to #${targetSL || (targetIdx >= 0 ? targetIdx + 1 : '')} (Facing: ${img.facing || 'Site'})!`, "success");
        } catch (err) {
            console.error("Confirm sync error:", err);
            showToast(`Sync error: ${err.message || 'Check connection'}`, "error");
            setDailyImages(prev => prev.map(item => item.id === (img.id || itemIdOrIndex) ? { ...item, uploading: false } : item));
        }
    };

    const reMatchMultiFacingCard = async (itemIdOrIndex, explicitImg = null, autoSyncAfter = true) => {
        const img = explicitImg || (typeof itemIdOrIndex === 'string'
            ? dailyImages.find(i => i.id === itemIdOrIndex)
            : dailyImages[itemIdOrIndex]);
        if (!img) return;
        const cardKey = img.id || itemIdOrIndex;

        setDailyImages(prev => prev.map(item => (item.id === cardKey) ? { ...item, aiLoading: true } : item));
        try {
            const base64Data = await new Promise((resolve, reject) => {
                if (img.file) {
                    const reader = new FileReader();
                    reader.onload = () => resolve(reader.result);
                    reader.onerror = reject;
                    reader.readAsDataURL(img.file);
                    return;
                }
                const fallbackUrl = img.persistentPreview || img.uploadedUrl || img.preview;
                if (fallbackUrl) return resolve(fallbackUrl);
                reject(new Error('No image data available to re-match.'));
            });

            // Collect 280m row / adjacent candidates for full reference photo visual comparison
            const normStr = (v) => String(v || '').trim().toLowerCase();
            const getLoc = (h) => String(h?.["Locality Site Location"] || h?.["Location "] || h?.Location || '').trim();
            const getFac = (h) => String(h?.Facing || h?.['Traffic View'] || h?.facing || '').trim();
            const getSL = (h) => String(h?.SL || h?.['S. No.'] || h?.['SL NO'] || '').trim();

            let rowCandidates = [];
            if (Array.isArray(img.twinCandidates) && img.twinCandidates.length > 1) {
                rowCandidates = img.twinCandidates.slice(0, 10).map(t => {
                    const siteObj = hoardings[t.index] || hoardings.find(h => getSL(h) === String(t.sl || '').trim());
                    if (!siteObj) return null;
                    const siteCoord = extractSiteCoordinates(siteObj);
                    return {
                        index: hoardings.indexOf(siteObj),
                        site: siteObj,
                        siteName: getLoc(siteObj),
                        facing: getFac(siteObj) || t.facing,
                        mediaType: siteObj['Type of Site (Unipole/Billboard)'] || siteObj.Media || t.mediaType || 'Unipole',
                        distanceM: t.distanceM ?? img.distanceM ?? 0,
                        cameraBearing: (img.gpsCoord && siteCoord) ? calculateSiteBearing(img.gpsCoord, siteCoord) : null
                    };
                }).filter(Boolean);
            }

            if (rowCandidates.length < 2) {
                const curSite = (img.matchedIndex != null && hoardings[img.matchedIndex]) ||
                    (img.sl && hoardings.find(h => getSL(h) === String(img.sl).trim()));
                const origin = img.gpsCoord || extractSiteCoordinates(curSite);
                if (origin) {
                    rowCandidates = hoardings.map((h, i) => {
                        const c = extractSiteCoordinates(h);
                        if (!c) return null;
                        const d = calculateDistance({ lat: origin.lat, lng: origin.lng }, { lat: c.lat, lng: c.lng }, 'meters');
                        if (d == null || d > 280) return null;
                        return {
                            index: i,
                            site: h,
                            siteName: getLoc(h),
                            facing: getFac(h),
                            mediaType: h['Type of Site (Unipole/Billboard)'] || h.Media || 'Unipole',
                            distanceM: Math.round(d),
                            cameraBearing: calculateSiteBearing(origin, c)
                        };
                    }).filter(Boolean).sort((a, b) => a.distanceM - b.distanceM).slice(0, 10);
                }
            }

            let updatedSite = null;
            let resolvedReasoning = '';
            let resolvedConfidence = img.confidence || 96;
            let resolvedFacing = img.facing || '';
            let resolvedDist = img.distanceM;

            if (rowCandidates.length >= 2) {
                const resolved = await resolveTwinSiteFacingWithGemini(base64Data, rowCandidates, { rowVerification: true });
                if (resolved && resolved.isHoardingPhoto === false) {
                    setDailyImages(prev => prev.map(item => (item.id === cardKey) ? {
                        ...item,
                        aiLoading: false,
                        matchFailed: true,
                        matchedLocation: null,
                        reasoning: resolved.reasoning || 'No outdoor hoarding visible.'
                    } : item));
                    return;
                }
                if (resolved) {
                    const matchedCand =
                        resolved.matchedCandidate ||
                        (resolved.candidateIndex != null && rowCandidates.find(c => c.index === resolved.candidateIndex)) ||
                        (resolved.matchedIndex != null && rowCandidates[resolved.matchedIndex]) ||
                        (resolved.sl && rowCandidates.find(c => getSL(c.site) === String(resolved.sl).trim())) ||
                        null;
                    if (matchedCand?.site) {
                        updatedSite = matchedCand.site;
                        resolvedFacing = getFac(updatedSite) || resolved.facing || matchedCand.facing;
                        resolvedDist = matchedCand.distanceM ?? img.distanceM;
                        resolvedConfidence = Math.round((resolved.confidence || 0.96) * 100);
                        resolvedReasoning = `🎯 Multi-Facing Re-Matched against Ref Photos: SL #${getSL(updatedSite)} · ${resolvedFacing} (${resolved.reasoning || 'Visual structure & surroundings verified'})`;
                    }
                }
            }

            // Full pipeline fallback if no row candidate was resolved above
            if (!updatedSite) {
                const fullRes = await analyzeHoardingImage(base64Data, hoardings, img.file || null, img.gpsCoord ? { liveGps: { latitude: img.gpsCoord.lat, longitude: img.gpsCoord.lng }, facing: img.facing } : {});
                if (fullRes?.site) {
                    updatedSite = fullRes.site;
                    resolvedFacing = fullRes.facing || getFac(updatedSite);
                    resolvedDist = fullRes.distanceM ?? img.distanceM;
                    resolvedConfidence = fullRes.confidence || 92;
                    resolvedReasoning = fullRes.reasoning || 'Re-matched via 280m GPS & Ref Photo verification.';
                }
            }

            if (!updatedSite) {
                setDailyImages(prev => prev.map(item => (item.id === cardKey) ? { ...item, aiLoading: false } : item));
                showToast('Re-match check completed — existing selection kept.', 'info');
                return;
            }

            const newIdx = hoardings.indexOf(updatedSite);
            const newSL = getSL(updatedSite);
            const newLoc = getLoc(updatedSite);
            const newSiteId = updatedSite._SiteID || updatedSite.UniqueID || updatedSite['Unique ID'] || '';
            const wasChanged =
                (img.matchedIndex != null && newIdx !== img.matchedIndex) ||
                (img.sl && newSL && String(img.sl).trim() !== String(newSL).trim()) ||
                (img.facing && resolvedFacing && normStr(img.facing) !== normStr(resolvedFacing));

            const updates = {
                matchedIndex: newIdx,
                sl: newSL,
                matchedSiteId: newSiteId,
                matchedLocation: newLoc,
                facing: resolvedFacing,
                distanceM: resolvedDist,
                confidence: resolvedConfidence,
                reasoning: resolvedReasoning,
                aiLoading: false,
                matchFailed: false
            };

            setDailyImages(prev => prev.map(item => (item.id === cardKey) ? { ...item, ...updates } : item));

            if (autoSyncAfter && (wasChanged || !img.uploaded)) {
                await handleConfirmAndSync(cardKey, { ...img, ...updates });
            } else {
                showToast(`Verified: #${newSL} · ${newLoc} (${resolvedFacing})`, 'success');
            }
        } catch (err) {
            console.warn('Multi-facing re-match notice:', err);
            setDailyImages(prev => prev.map(item => (item.id === cardKey) ? { ...item, aiLoading: false } : item));
            showToast(`Re-match notice: ${err.message || 'Check connection'}`, 'warning');
        }
    };

    const reMatchAllMultiFacingCards = async () => {
        const targets = dailyImages.filter(img => {
            if (!img || img.aiLoading || img.uploading) return false;
            if (Array.isArray(img.twinCandidates) && img.twinCandidates.length > 1) return true;
            const curSite = (img.matchedIndex != null && hoardings[img.matchedIndex]) || null;
            const origin = img.gpsCoord || extractSiteCoordinates(curSite);
            if (!origin) return false;
            let count = 0;
            for (const h of hoardings) {
                const c = extractSiteCoordinates(h);
                if (!c) continue;
                const d = calculateDistance({ lat: origin.lat, lng: origin.lng }, { lat: c.lat, lng: c.lng }, 'meters');
                if (d != null && d <= 280) {
                    count++;
                    if (count > 1) return true;
                }
            }
            return false;
        });

        if (targets.length === 0) {
            showToast('No multi-facing or adjacent row cards found to re-match.', 'info');
            return;
        }

        setIsBatchRematchingDaily(true);
        try {
            for (const card of targets) {
                await reMatchMultiFacingCard(card.id, card, true);
            }
            showToast(`Completed reference-photo verification across ${targets.length} multi-facing card(s)!`, 'success');
        } finally {
            setIsBatchRematchingDaily(false);
        }
    };

    const runReviewItemAiMatch = async (upload, silent = false) => {
        if (!upload || !upload.UploadId) return null;
        const uploadId = upload.UploadId;
        const uploadLat = parseFloat(upload.Latitude);
        const uploadLng = parseFloat(upload.Longitude);
        const hasGps = !isNaN(uploadLat) && !isNaN(uploadLng);
        const imgSrc = staffImagePreviews[uploadId]?.previewUrl || upload.ImageURL;
        if (!imgSrc && !hasGps) return null;

        setReviewAiState(prev => ({
            ...prev,
            [uploadId]: { ...(prev[uploadId] || {}), loading: true }
        }));

        try {
            const matchRes = await analyzeHoardingImage(
                imgSrc,
                hoardings,
                null,
                {
                    liveGps: hasGps ? { latitude: uploadLat, longitude: uploadLng } : null,
                    facing: upload.CompassHeading || upload.SiteFacing || upload.Facing || ''
                }
            );

            const resolvedSite = matchRes?.site ||
                (matchRes?.matchedIndex >= 0 ? hoardings[matchRes.matchedIndex] : null) ||
                null;
            const resolvedName = matchRes?.matchedLocation ||
                (resolvedSite ? (resolvedSite["Locality Site Location"] || resolvedSite["Location "] || resolvedSite.Location) : '') ||
                upload.SuggestedSite || '';
            const resolvedSL = String(matchRes?.sl || resolvedSite?.SL || resolvedSite?.['S. No.'] || upload.SL || '').trim();
            const resolvedSiteId = String(matchRes?.matchedSiteId || resolvedSite?._SiteID || resolvedSite?.UniqueID || upload.SiteId || '').trim();
            const resolvedFacing = String(matchRes?.facing || resolvedSite?.Facing || resolvedSite?.['Traffic View'] || upload.SiteFacing || '').trim();

            if (resolvedName) {
                setReviewSelections(prev => ({ ...prev, [uploadId]: resolvedName }));
                setReviewSelectionDetails(prev => ({
                    ...prev,
                    [uploadId]: {
                        siteName: resolvedName,
                        sl: resolvedSL,
                        siteId: resolvedSiteId,
                        facing: resolvedFacing
                    }
                }));
            }

            setReviewAiState(prev => ({
                ...prev,
                [uploadId]: {
                    loading: false,
                    matched: Boolean(matchRes?.matchedLocation),
                    confidence: matchRes?.confidence || upload.MatchConfidence || 0,
                    reasoning: matchRes?.reasoning || '280m GPS & Visual Reference Matching complete',
                    distanceM: matchRes?.distanceM ?? null,
                    twinCandidates: matchRes?.twinCandidates || null,
                    matchedSiteObj: resolvedSite
                }
            }));

            if (!silent && resolvedName) {
                showToast(`Matched Review Photo -> #${resolvedSL || '?'} ${resolvedName} (${resolvedFacing || 'Standard'})`, 'success');
            }
            return matchRes;
        } catch (err) {
            setReviewAiState(prev => ({
                ...prev,
                [uploadId]: {
                    ...(prev[uploadId] || {}),
                    loading: false,
                    reasoning: err.message || 'Auto-match notice'
                }
            }));
            if (!silent) showToast(`Review AI Match notice: ${err.message}`, 'warning');
            return null;
        }
    };

    // ------------------------------------------------------------------
    // 🖥️ UI COMPONENTS & QUICK BOOKING
    // ------------------------------------------------------------------

    const handleStatusClick = (h) => {
        if (!h) return;
        const today = new Date().toISOString().split('T')[0];
        const nextMonth = new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0];
        setQuickBookingTarget({
            site: h,
            clientName: '',
            startDate: today,
            endDate: nextMonth
        });
    };

    const handleRemoveSlot = (targetSite, slotId) => {
        if (!targetSite || !slotId) return;
        const currentSlots = getSiteBookingSlots(targetSite);
        const updatedSlots = currentSlots.filter(s => s.id !== slotId);
        
        saveSiteBookingSlots(targetSite, updatedSlots);

        const isNowEmpty = updatedSlots.length === 0;
        let liveStatus = null;
        let primarySlot = null;

        if (!isNowEmpty) {
            liveStatus = resolveSiteLiveStatus({ ...targetSite, BookingSchedule: updatedSlots });
            primarySlot = liveStatus.slot || updatedSlots[0];
        }

        const bookingUpdates = isNowEmpty ? {
            STATUS: 'Available',
            status: 'Available',
            Status: 'Available',
            BookedBy: '',
            BookingStart: '',
            BookingEnd: '',
            BookingSchedule: []
        } : {
            STATUS: liveStatus?.status === 'Available' ? 'Available' : 'Booked',
            status: liveStatus?.status === 'Available' ? 'Available' : 'Booked',
            Status: liveStatus?.status === 'Available' ? 'Available' : 'Booked',
            BookedBy: primarySlot ? primarySlot.client : '',
            BookingStart: primarySlot ? primarySlot.start : '',
            BookingEnd: primarySlot ? primarySlot.end : '',
            BookingSchedule: updatedSlots
        };

        if (isNowEmpty) {
            removeSiteBooking(targetSite);
        }

        const targetSL = targetSite.SL || targetSite["S. No."] || targetSite["SL NO"];
        const targetId = targetSite.UniqueID || targetSite["Unique ID"] || targetSite.ID || targetSite._SiteID;

        setHoardings(prev => {
            const next = prev.map(h => {
                let isMatch = (h === targetSite);
                if (!isMatch && targetId && (h.UniqueID || h["Unique ID"] || h.ID || h._SiteID)) {
                    isMatch = String(h.UniqueID || h["Unique ID"] || h.ID || h._SiteID).trim().toLowerCase() === String(targetId).trim().toLowerCase();
                }
                if (!isMatch && targetSL && (h.SL || h["S. No."] || h["SL NO"])) {
                    isMatch = String(h.SL || h["S. No."] || h["SL NO"]).trim() === String(targetSL).trim();
                }
                return isMatch ? { ...h, ...bookingUpdates } : h;
            });
            try {
                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                localStorage.setItem('last_hoardings_update', Date.now().toString());
            } catch {}
            return next;
        });

        if (quickBookingTarget && (quickBookingTarget.site === targetSite || String(quickBookingTarget.site.SL) === String(targetSite.SL))) {
            setQuickBookingTarget({
                ...quickBookingTarget,
                site: { ...targetSite, ...bookingUpdates }
            });
        }

        showToast(isNowEmpty ? "Site released to Available!" : "Booking slot released!", "info");

        syncToGoogleSheet({
            action: 'updateHoarding',
            siteName: targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location,
            siteId: targetId || '',
            sl: targetSL || '',
            fields: {
                ...targetSite,
                ...bookingUpdates,
                BookingSchedule: JSON.stringify(updatedSlots),
                SL: targetSL || targetSite.SL || '',
                _SiteID: targetId || targetSite._SiteID || '',
                status: bookingUpdates.STATUS,
                Status: bookingUpdates.STATUS,
                STATUS: bookingUpdates.STATUS,
                BookedBy: bookingUpdates.BookedBy,
                BookingStart: bookingUpdates.BookingStart,
                BookingEnd: bookingUpdates.BookingEnd
            }
        }).then(() => {
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
            }
        }).catch(err => console.warn("Remove slot background sync:", err));
    };

    const handleRestoreDisplacedSlot = (site, slotId) => {
        if (!site || !slotId) return;
        const res = restoreOverriddenSlot(site, slotId);
        if (res.success) {
            setHoardings(prev => prev.map(h => (h === site || h._SiteID === site._SiteID) ? { ...h, BookingSchedule: res.updatedSlots } : h));
            showToast("Overridden slot restored to schedule!", "success");
        } else {
            showToast(res.error || "Could not restore slot", "error");
        }
    };

    const handleDismissDisplacedSlot = (slotId) => {
        if (!slotId) return;
        removeDisplacedSlot(slotId);
        showToast("Displaced booking dismissed", "info");
        setHoardings(prev => [...prev]);
    };

    const commitSiteBooking = async (targetSite, {
        clientName = 'Valued Client',
        startDate,
        endDate,
        isOverride = false,
        overrideMode = 'trim',
        overrideReason = 'Quick Booking'
    } = {}) => {
        if (!targetSite) return { success: false, error: 'No site provided' };
        const client = String(clientName || 'Valued Client').trim();
        const start = startDate || new Date().toISOString().split('T')[0];
        const end = endDate || (() => {
            const d = new Date(start);
            d.setDate(d.getDate() + 30);
            return d.toISOString().split('T')[0];
        })();

        const existingSlots = getSiteBookingSlots(targetSite);
        const conflict = checkBookingConflict(existingSlots, start, end);
        if (conflict.conflict && !isOverride) {
            showToast(`Cannot book: ${conflict.reason}. Enable Override to proceed.`, "error");
            return { success: false, error: conflict.reason, conflict: true };
        }

        const targetSL = targetSite.SL || targetSite["S. No."] || targetSite["SL NO"];
        const targetId = targetSite.UniqueID || targetSite["Unique ID"] || targetSite.ID || targetSite._SiteID;
        const targetLoc = String(targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location || '').trim().toLowerCase();
        const targetFacing = String(targetSite.Facing || targetSite["Traffic View"] || '').trim().toLowerCase();
        const targetLat = String(targetSite.Latitude || '').trim();
        const targetLng = String(targetSite.Longitude || '').trim();

        let updatedSlots = [];
        let bookingUpdates = null;

        if (conflict.conflict && isOverride) {
            const overrideRes = overrideSiteBookingSlot(
                targetSite,
                {
                    client,
                    start,
                    end,
                    monthlyRent: targetSite['Rental Per Month'] || targetSite['Avg Monthly Cost (INR)'] || 0
                },
                overrideMode || 'trim',
                overrideReason || 'Booking Override'
            );
            updatedSlots = overrideRes.updatedSlots;
            bookingUpdates = {
                STATUS: overrideRes.updatedSite.STATUS,
                status: overrideRes.updatedSite.STATUS,
                Status: overrideRes.updatedSite.STATUS,
                BookedBy: overrideRes.updatedSite.BookedBy,
                BookingStart: overrideRes.updatedSite.BookingStart,
                BookingEnd: overrideRes.updatedSite.BookingEnd,
                BookingSchedule: updatedSlots
            };
        } else {
            const proRata = calculateProRataRental(targetSite['Rental Per Month'] || targetSite['Avg Monthly Cost (INR)'] || 0, start, end);
            const newSlot = {
                id: 'slot-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
                client,
                start,
                end,
                days: proRata.days,
                amount: proRata.total,
                status: 'Booked',
                createdAt: new Date().toISOString()
            };

            updatedSlots = [...existingSlots, newSlot].sort((a, b) => a.start.localeCompare(b.start));
            saveSiteBookingSlots(targetSite, updatedSlots);

            const liveStatus = resolveSiteLiveStatus({ ...targetSite, BookingSchedule: updatedSlots });
            const primarySlot = liveStatus.slot || updatedSlots[0];

            bookingUpdates = {
                STATUS: liveStatus.status === 'Available' ? 'Available' : 'Booked',
                status: liveStatus.status === 'Available' ? 'Available' : 'Booked',
                Status: liveStatus.status === 'Available' ? 'Available' : 'Booked',
                BookedBy: primarySlot ? primarySlot.client : '',
                BookingStart: primarySlot ? primarySlot.start : '',
                BookingEnd: primarySlot ? primarySlot.end : '',
                BookingSchedule: updatedSlots
            };
        }

        // Authoritatively save local booking so background sheet refreshes never overwrite it
        if (bookingUpdates) {
            saveLocalBooking(targetSite, {
                STATUS: bookingUpdates.STATUS || 'Booked',
                BookedBy: bookingUpdates.BookedBy || client,
                BookingStart: bookingUpdates.BookingStart || start,
                BookingEnd: bookingUpdates.BookingEnd || end,
                BookingSchedule: updatedSlots
            });
        }

        // 1. Instantly update React state & cache with precision targeting
        setHoardings(prev => {
            const next = prev.map(h => {
                let isMatch = (h === targetSite);
                if (!isMatch && targetId && (h.UniqueID || h["Unique ID"] || h.ID || h._SiteID)) {
                    isMatch = String(h.UniqueID || h["Unique ID"] || h.ID || h._SiteID).trim().toLowerCase() === String(targetId).trim().toLowerCase();
                }
                if (!isMatch && targetSL && (h.SL || h["S. No."] || h["SL NO"])) {
                    isMatch = String(h.SL || h["S. No."] || h["SL NO"]).trim() === String(targetSL).trim();
                }
                if (!isMatch && targetLoc && targetFacing) {
                    const hLoc = String(h["Locality Site Location"] || h["Location "] || h.Location || '').trim().toLowerCase();
                    const hFacing = String(h.Facing || h["Traffic View"] || '').trim().toLowerCase();
                    const hLat = String(h.Latitude || '').trim();
                    const hLng = String(h.Longitude || '').trim();
                    
                    isMatch = (hLoc === targetLoc) && 
                              (hFacing === targetFacing) && 
                              (!targetLat || hLat === targetLat) && 
                              (!targetLng || hLng === targetLng);
                }

                return isMatch ? { ...h, ...bookingUpdates } : h;
            });

            try {
                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                localStorage.setItem('last_hoardings_update', Date.now().toString());
            } catch {}
            return next;
        });

        // 2. Background sync to Google Sheet
        syncToGoogleSheet({
            action: 'updateHoarding',
            siteName: targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location,
            siteId: targetId || '',
            sl: targetSL || '',
            fields: {
                ...targetSite,
                ...bookingUpdates,
                BookingSchedule: JSON.stringify(updatedSlots),
                SL: targetSL || targetSite.SL || '',
                _SiteID: targetId || targetSite._SiteID || '',
                status: bookingUpdates.STATUS,
                Status: bookingUpdates.STATUS,
                STATUS: bookingUpdates.STATUS
            }
        }).then(() => {
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
            }
        }).catch(err => console.warn("Booking background sync:", err));

        const loc = targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location || 'Site';
        showToast(`Booked ${loc} for ${client}! (${start} → ${end})`, "success");
        return { success: true, siteId: targetId, location: loc, startDate: start, endDate: end, clientName: client };
    };

    const handleConfirmQuickBooking = async (e) => {
        e.preventDefault();
        if (!quickBookingTarget) return;

        const { site, clientName, startDate, endDate, isOverride, overrideMode, overrideReason } = quickBookingTarget;
        if (!clientName?.trim()) {
            showToast("Please enter client name", "error");
            return;
        }
        if (!startDate || !endDate) {
            showToast("Please enter booking start and end dates", "error");
            return;
        }

        const res = await commitSiteBooking(site, {
            clientName,
            startDate,
            endDate,
            isOverride,
            overrideMode,
            overrideReason
        });

        if (res?.success) {
            setQuickBookingTarget(null);
        }
    };

    const toggleStatusToAvailable = (targetSite) => {
        const targetSL = targetSite.SL || targetSite["S. No."] || targetSite["SL NO"];
        const targetId = targetSite.UniqueID || targetSite["Unique ID"] || targetSite.ID || targetSite._SiteID;
        const targetLoc = String(targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location || '').trim().toLowerCase();
        const targetFacing = String(targetSite.Facing || targetSite["Traffic View"] || '').trim().toLowerCase();
        const targetLat = String(targetSite.Latitude || '').trim();
        const targetLng = String(targetSite.Longitude || '').trim();

        saveSiteBookingSlots(targetSite, []);
        removeSiteBooking(targetSite);

        const availableUpdates = {
            STATUS: 'Available',
            status: 'Available',
            Status: 'Available',
            BookedBy: '',
            BookingStart: '',
            BookingEnd: '',
            BookingSchedule: []
        };

        setHoardings(prev => {
            const next = prev.map(h => {
                let isMatch = (h === targetSite);
                if (!isMatch && targetId && (h.UniqueID || h["Unique ID"] || h.ID || h._SiteID)) {
                    isMatch = String(h.UniqueID || h["Unique ID"] || h.ID || h._SiteID).trim().toLowerCase() === String(targetId).trim().toLowerCase();
                }
                if (!isMatch && targetSL && (h.SL || h["S. No."] || h["SL NO"])) {
                    isMatch = String(h.SL || h["S. No."] || h["SL NO"]).trim() === String(targetSL).trim();
                }
                if (!isMatch && targetLoc && targetFacing) {
                    const hLoc = String(h["Locality Site Location"] || h["Location "] || h.Location || '').trim().toLowerCase();
                    const hFacing = String(h.Facing || h["Traffic View"] || '').trim().toLowerCase();
                    const hLat = String(h.Latitude || '').trim();
                    const hLng = String(h.Longitude || '').trim();
                    
                    isMatch = (hLoc === targetLoc) && 
                              (hFacing === targetFacing) && 
                              (!targetLat || hLat === targetLat) && 
                              (!targetLng || hLng === targetLng);
                }

                return isMatch ? { ...h, ...availableUpdates } : h;
            });

            try {
                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                localStorage.setItem('last_hoardings_update', Date.now().toString());
            } catch {}
            return next;
        });

        showToast("Site released to Available!", "info");

        const cleanFields = {
            ...targetSite,
            ...availableUpdates,
            BookingSchedule: '[]',
            SL: targetSL || targetSite.SL || '',
            _SiteID: targetId || targetSite._SiteID || '',
            status: 'Available',
            Status: 'Available',
            STATUS: 'Available',
            BookedBy: '',
            BookingStart: '',
            BookingEnd: ''
        };
        // 🛡️ CRITICAL: Never pass History array as an object to prevent corrupting ExecutionHistory with [object Object]
        delete cleanFields.History;
        if (!cleanFields.ExecutionHistory || typeof cleanFields.ExecutionHistory !== 'string') {
            delete cleanFields.ExecutionHistory;
        }

        syncToGoogleSheet({
            action: 'updateHoarding',
            siteName: targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location,
            siteId: targetId || '',
            sl: targetSL || '',
            fields: cleanFields
        }).then(() => {
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
            }
        }).catch(err => console.warn("Reset available background sync:", err));
    };

    const handleSyncAllBookingsToCloud = async () => {
        if (isSyncingBookingsToCloud) return;
        setIsSyncingBookingsToCloud(true);
        try {
            const bookedSites = hoardings.filter(h => {
                const slots = getSiteBookingSlots(h);
                const status = String(h.status || h.STATUS || h.Status || '').toLowerCase();
                return status === 'booked' || slots.length > 0;
            });

            if (bookedSites.length === 0) {
                showToast("No active bookings found in inventory to sync.", "info");
                return;
            }

            showToast(`Syncing ${bookedSites.length} booking(s) to Google Cloud...`, "info");
            let synced = 0;
            for (const site of bookedSites) {
                const targetLoc = site["Locality Site Location"] || site["Location "] || site.Location || '';
                const targetSL = site.SL || site["S. No."] || site["SL NO"] || '';
                const targetFacing = site.Facing || site["Traffic View"] || '';
                const targetId = site.UniqueID || site["Unique ID"] || site.ID || site._SiteID || '';
                const slots = getSiteBookingSlots(site);
                const primarySlot = slots[0];

                const cleanFields = {
                    ...site,
                    SL: targetSL || site.SL || '',
                    _SiteID: targetId || site._SiteID || '',
                    STATUS: 'Booked',
                    status: 'Booked',
                    Status: 'Booked',
                    BookedBy: primarySlot?.client || site.BookedBy || 'Booked Client',
                    BookingStart: primarySlot?.start || site.BookingStart || '',
                    BookingEnd: primarySlot?.end || site.BookingEnd || '',
                    BookingSchedule: JSON.stringify(slots)
                };
                delete cleanFields.History;

                try {
                    await syncToGoogleSheet({
                        action: 'updateHoarding',
                        siteName: targetLoc,
                        siteId: targetId,
                        sl: targetSL || '',
                        facing: targetFacing,
                        fields: cleanFields
                    });
                    synced++;
                } catch (err) {
                    console.warn(`Sync failed for site ${targetLoc}:`, err);
                }
            }

            showToast(`🎉 Successfully synced ${synced} booking(s) to Google Cloud & Web!`, "success");
            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
            }
        } catch (err) {
            showToast("Sync error: " + err.message, "error");
        } finally {
            setIsSyncingBookingsToCloud(false);
        }
    };

    const handleAddAsset = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        try {
            let fileData = null;
            let mimeType = null;
            let previewUrl = "https://images.unsplash.com/photo-1626785774573-4b799315345d?w=800";

            if (selectedAssetFile) {
                fileData = await compressImage(selectedAssetFile);
                mimeType = 'image/jpeg';
                previewUrl = fileData;
            }

            // Prepare History for backend persistence
            const historyArray = formData.History || [];
            const historyString = historyArray.map(item => {
                if (typeof item === 'string') return `${item}|${Date.now()}`;
                return `${item.url || item}|${item.timestamp || Date.now()}`;
            }).join(',');
            
            const cleanFields = { 
                ...formData,
                "ExecutionHistory": historyString
            };
            
            const imageKeys = ['ImageURL', 'imageurl', 'Image URL', 'Site Photo', 'Photo', 'IMAGE 1', 'Picture', 'Image Link', 'imageLink', 'Image', 'image', 'photo'];
            
            // Remove the property 'History' as it's an object/array (not suitable for simple sheet column)
            // But KEEP 'ExecutionHistory' which is the string version.
            delete cleanFields.History;
            
            if (selectedAssetFile) {
                imageKeys.forEach(key => delete cleanFields[key]);
            } else if (cleanFields.ImageURL && typeof cleanFields.ImageURL === 'string' && (cleanFields.ImageURL.startsWith('blob:') || cleanFields.ImageURL.includes('localhost'))) {
                delete cleanFields.ImageURL;
            }

            let siteLocationName = String(formData["Location "] || formData.Location || formData["Locality Site Location"] || '').trim();
            const siteCityName = String(formData.City || formData.city || '').trim();
            const siteLocalityName = String(formData.Locality || formData.Area || formData["Area"] || '').trim();
            const price = String(formData["Avg Monthly Cost (INR)"] ?? formData["Rental Per Month"] ?? formData["Avg. monthly Cost"] ?? formData.Price ?? '0').trim();
            const size = String(formData["Size (Large/Medium/Small)"] ?? formData["Size (Large/ Medium/ Small)"] ?? formData.Size ?? '').trim();
            const mediaFormat = String(formData["Media Format (Front Lit / Back Lit / Non Lit)"] ?? formData["Media Format"] ?? formData["Media Type"] ?? '').trim();

            // Auto-generate Site Name if left blank
            if (!siteLocationName) {
                if (siteLocalityName && siteCityName) {
                    siteLocationName = `${siteLocalityName} Site (${siteCityName})`;
                } else if (siteLocalityName) {
                    siteLocationName = `${siteLocalityName} Site`;
                } else if (siteCityName) {
                    siteLocationName = `${siteCityName} Site ${Date.now().toString().slice(-4)}`;
                } else {
                    siteLocationName = `Hoarding Site ${Date.now().toString().slice(-4)}`;
                }
            }

            // Auto-generate Unique ID
            const autoUniqueId = String(formData.UniqueID || formData["Unique ID"] || formData.ID || `ADH-${Date.now().toString().slice(-6)}`);

            // 🏛️ Auto-generate Visual Landmark description if photo is uploaded
            let landmarkDesc = (formData.Visual_Landmarks || formData["Visual Landmarks"] || '').trim();
            if (!landmarkDesc && fileData) {
                try {
                    landmarkDesc = await generateVisualLandmarksWithGemini(fileData, {
                        siteName: siteLocationName,
                        facing: formData.Facing,
                        Media: formData.Media || mediaFormat
                    });
                } catch (lErr) {
                    console.warn('[Add Asset Landmark Warning]:', lErr);
                }
            }

            const fullCleanFields = { 
                ...cleanFields,
                UniqueID: autoUniqueId,
                "Unique ID": autoUniqueId,
                ID: autoUniqueId,
                _SiteID: autoUniqueId,
                "Locality Site Location": siteLocationName,
                "Location ": siteLocationName,
                Location: siteLocationName,
                City: siteCityName,
                city: siteCityName,
                Locality: siteLocalityName,
                Area: siteLocalityName,
                "Avg Monthly Cost (INR)": price,
                "Rental Per Month": price,
                "Avg. monthly Cost": price,
                Price: price,
                "Size (Large/Medium/Small)": size,
                "Size (Large/ Medium/ Small)": size,
                Size: size,
                "Media Format (Front Lit / Back Lit / Non Lit)": mediaFormat,
                "Media Format": mediaFormat,
                "Media Type": mediaFormat,
                STATUS: formData.STATUS || 'Available',
                Latitude: formData.Latitude || '',
                Longitude: formData.Longitude || '',
                BookedBy: formData.BookedBy || '',
                BookingStart: formData.BookingStart || '',
                BookingEnd: formData.BookingEnd || '',
                "ExecutionHistory": historyString,
                ImageURL: previewUrl,
                Visual_Landmarks: landmarkDesc,
                "Visual Landmarks": landmarkDesc,
                Structure_Notes: landmarkDesc
            };

            recordLocalSiteEdit(fullCleanFields, fullCleanFields);
            publishRealtimeMutation({
                action: 'ADD_HOARDING',
                siteId: autoUniqueId,
                keys: getSiteBookingKeys(fullCleanFields),
                fields: fullCleanFields
            }).catch(() => {});

            // 1. Instantly update UI state & cache
            setHoardings(prev => {
                const next = [...prev, fullCleanFields];
                try {
                    localStorage.setItem('hoardings_cache', JSON.stringify(next));
                    localStorage.setItem('last_hoardings_update', Date.now().toString());
                    
                    const localRaw = localStorage.getItem('local_added_sites_cache');
                    const localList = localRaw ? JSON.parse(localRaw) : [];
                    // Stamped so the entry can expire if the write to the sheet
                    // never lands, instead of living in this browser forever.
                    localList.push({ ...fullCleanFields, _LocalAddedAt: Date.now() });
                    localStorage.setItem('local_added_sites_cache', JSON.stringify(localList));
                } catch {}
                return next;
            });
            showToast("Asset Added Successfully!", "success");
            setIsAddModalOpen(false);
            setFormData({});
            setSelectedAssetFile(null);

            // 2. Background sync to Google Sheet & Google Drive (via pureUpload for instant Drive URL)
            (async () => {
                try {
                    const syncPayloadFields = { ...fullCleanFields };
                    let resolvedDriveUrl = '';
                    if (selectedAssetFile && fileData) {
                        imageKeys.forEach(k => delete syncPayloadFields[k]);
                        try {
                            const pureRes = await syncToGoogleSheet({
                                action: 'pureUpload',
                                fileData: fileData,
                                mimeType: mimeType || 'image/jpeg',
                                siteName: siteLocationName,
                                city: siteCityName,
                                locality: siteLocalityName
                            });
                            resolvedDriveUrl = pureRes?.url || pureRes?.imageUrl || pureRes?.result?.url || '';
                        } catch {}
                    }
                    if (resolvedDriveUrl) {
                        const directUrl = getDirectDriveLink(resolvedDriveUrl);
                        const imgUpdates = {};
                        imageKeys.forEach(k => {
                            imgUpdates[k] = directUrl;
                            syncPayloadFields[k] = directUrl;
                        });
                        recordLocalSiteEdit(fullCleanFields, { ...fullCleanFields, ...imgUpdates });
                        setHoardings(prev => {
                            const next = prev.map(h =>
                                (h.UniqueID === autoUniqueId || h._SiteID === autoUniqueId)
                                    ? { ...h, ...imgUpdates }
                                    : h
                            );
                            try {
                                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                                localStorage.setItem('last_hoardings_update', Date.now().toString());
                            } catch {}
                            return next;
                        });
                    }
                    const syncRes = await syncToGoogleSheet({
                        action: 'addHoarding',
                        fields: syncPayloadFields,
                        siteName: siteLocationName,
                        fileData: resolvedDriveUrl ? null : fileData,
                        mimeType: mimeType
                    });
                    const driveUrl = resolvedDriveUrl || syncRes?.imageUrl || syncRes?.fileUrl || syncRes?.result?.imageUrl || syncRes?.data?.imageUrl || '';
                    if (driveUrl) {
                        const directUrl = getDirectDriveLink(driveUrl);
                        const imgUpdates = {};
                        imageKeys.forEach(k => { imgUpdates[k] = directUrl; });
                        recordLocalSiteEdit(fullCleanFields, { ...fullCleanFields, ...imgUpdates });
                        setHoardings(prev => {
                            const next = prev.map(h =>
                                (h.UniqueID === autoUniqueId || h._SiteID === autoUniqueId)
                                    ? { ...h, ...imgUpdates }
                                    : h
                            );
                            try {
                                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                                localStorage.setItem('last_hoardings_update', Date.now().toString());
                            } catch {}
                            return next;
                        });
                    }
                } catch (err) {
                    console.warn("Add background sync notice:", err);
                }
            })();
        } catch (err) {
            showToast("Error adding asset: " + err.message, "error");
        } finally {
            setIsLoading(false);
        }
    };

    const handleEditAsset = async (e) => {
        e.preventDefault();
        try {
            let fileData = null;
            let mimeType = null;
            let updatedImageURL = formData.ImageURL;

            if (selectedAssetFile) {
                fileData = await compressImage(selectedAssetFile);
                mimeType = 'image/jpeg';
                updatedImageURL = fileData;
            }

            // Prepare History for backend persistence
            const historyArray = formData.History || [];
            const historyString = historyArray.map(item => {
                if (typeof item === 'string') return `${item}|${Date.now()}`;
                return `${item.url || item}|${item.timestamp || Date.now()}`;
            }).filter(part => !part.startsWith('data:image/') && !part.startsWith('blob:')).join(',');
            
            const cleanFields = { 
                ...formData,
                ...(historyString ? { "ExecutionHistory": historyString } : {})
            };
            
            const imageKeys = ['ImageURL', 'imageurl', 'Image URL', 'Site Photo', 'Photo', 'IMAGE 1', 'Picture', 'Image Link', 'imageLink', 'Image', 'image', 'photo'];
            delete cleanFields.History;
            if (!cleanFields.ExecutionHistory || typeof cleanFields.ExecutionHistory !== 'string') {
                delete cleanFields.ExecutionHistory;
            }
            
            if (selectedAssetFile) {
                imageKeys.forEach(key => delete cleanFields[key]);
            } else if (cleanFields.ImageURL && typeof cleanFields.ImageURL === 'string' && (cleanFields.ImageURL.startsWith('blob:') || cleanFields.ImageURL.includes('localhost'))) {
                delete cleanFields.ImageURL;
            }

            let siteLocationName = String(formData["Location "] || formData.Location || formData["Locality Site Location"] || selectedHoarding["Location "] || selectedHoarding.Location || '').trim();
            const siteCityName = String(formData.City || formData.city || selectedHoarding.City || '').trim();
            const siteLocalityName = String(formData.Locality || formData.Area || formData["Area"] || selectedHoarding.Locality || '').trim();
            const price = String(formData["Avg Monthly Cost (INR)"] ?? formData["Rental Per Month"] ?? formData["Avg. monthly Cost"] ?? formData.Price ?? '0').trim();
            const size = String(formData["Size (Large/Medium/Small)"] ?? formData["Size (Large/ Medium/ Small)"] ?? formData.Size ?? '').trim();
            const mediaFormat = String(formData["Media Format (Front Lit / Back Lit / Non Lit)"] ?? formData["Media Format"] ?? formData["Media Type"] ?? '').trim();

            if (!siteLocationName) {
                siteLocationName = selectedHoarding["Location "] || selectedHoarding.Location || `${siteLocalityName || 'Hoarding'} Site`;
            }

            // 🏛️ Auto-generate Visual Landmark description if new photo uploaded and landmark is missing
            let landmarkDesc = (formData.Visual_Landmarks || formData["Visual Landmarks"] || selectedHoarding.Visual_Landmarks || '').trim();
            if (!landmarkDesc && fileData) {
                try {
                    landmarkDesc = await generateVisualLandmarksWithGemini(fileData, {
                        siteName: siteLocationName,
                        facing: formData.Facing || selectedHoarding.Facing,
                        Media: formData.Media || mediaFormat || selectedHoarding.Media
                    });
                } catch (lErr) {
                    console.warn('[Edit Asset Landmark Warning]:', lErr);
                }
            }

            const autoUniqueId = String(formData.UniqueID || formData["Unique ID"] || selectedHoarding.UniqueID || selectedHoarding["Unique ID"] || `ADH-${Date.now().toString().slice(-6)}`);

            const fullUpdatedFields = {
                ...cleanFields,
                UniqueID: autoUniqueId,
                "Unique ID": autoUniqueId,
                ID: autoUniqueId,
                _SiteID: autoUniqueId,
                "Locality Site Location": siteLocationName,
                "Location ": siteLocationName,
                Location: siteLocationName,
                City: siteCityName,
                city: siteCityName,
                Locality: siteLocalityName,
                Area: siteLocalityName,
                "Avg Monthly Cost (INR)": price,
                "Rental Per Month": price,
                "Avg. monthly Cost": price,
                Price: price,
                "Size (Large/Medium/Small)": size,
                "Size (Large/ Medium/ Small)": size,
                Size: size,
                "Media Format (Front Lit / Back Lit / Non Lit)": mediaFormat,
                "Media Format": mediaFormat,
                "Media Type": mediaFormat,
                STATUS: formData.STATUS || 'Available',
                status: formData.STATUS || 'Available',
                Status: formData.STATUS || 'Available',
                Latitude: formData.Latitude || '',
                Longitude: formData.Longitude || '',
                BookedBy: (formData.STATUS === 'Booked' || formData.STATUS === 'Occupied') ? (formData.BookedBy || '') : '',
                BookingStart: (formData.STATUS === 'Booked' || formData.STATUS === 'Occupied') ? (formData.BookingStart || '') : '',
                BookingEnd: (formData.STATUS === 'Booked' || formData.STATUS === 'Occupied') ? (formData.BookingEnd || '') : '',
                ...(updatedImageURL ? {
                    ImageURL: updatedImageURL,
                    imageurl: updatedImageURL,
                    "Image URL": updatedImageURL,
                    "Site Photo": updatedImageURL,
                    "IMAGE 1": updatedImageURL,
                    Picture: updatedImageURL,
                    "Image Link": updatedImageURL,
                    imageLink: updatedImageURL,
                    Image: updatedImageURL,
                    image: updatedImageURL,
                    Photo: updatedImageURL,
                    photo: updatedImageURL
                } : {}),
                Visual_Landmarks: landmarkDesc,
                "Visual Landmarks": landmarkDesc,
                Structure_Notes: landmarkDesc
            };

            const targetSite = selectedHoarding;
            const targetKey = String(targetSite["Location "] || targetSite.Location || targetSite["Locality Site Location"] || '').trim().toLowerCase();
            const targetId = String(targetSite.UniqueID || targetSite["Unique ID"] || targetSite.ID || targetSite._SiteID || '').trim().toLowerCase();

            // 1. Instantly update UI state & cache with precision targeting (matching SL, Facing, Lat-Long)
            const targetSL = targetSite.SL || targetSite["S. No."] || targetSite["SL NO"] || formData.SL;
            const targetFacing = String(targetSite.Facing || targetSite["Traffic View"] || '').trim().toLowerCase();
            const targetLat = String(targetSite.Latitude || '').trim();
            const targetLng = String(targetSite.Longitude || '').trim();

            // Preserve existing multi-slot schedules
            let existingSlots = getSiteBookingSlots(targetSite);
            if (formData.STATUS === 'Available') {
                existingSlots = [];
                saveSiteBookingSlots(targetSite, []);
                removeSiteBooking(targetSite);
            } else if (formData.BookedBy && formData.BookingStart && formData.BookingEnd) {
                // If a slot with these dates doesn't already exist, merge it
                const alreadyExists = existingSlots.some(s => s.client === formData.BookedBy && s.start === formData.BookingStart && s.end === formData.BookingEnd);
                if (!alreadyExists) {
                    const conflict = checkBookingConflict(existingSlots, formData.BookingStart, formData.BookingEnd);
                    if (!conflict.conflict) {
                        existingSlots = [...existingSlots, {
                            id: 'slot-' + Date.now(),
                            client: formData.BookedBy.trim(),
                            start: formData.BookingStart,
                            end: formData.BookingEnd,
                            status: 'Booked'
                        }].sort((a, b) => a.start.localeCompare(b.start));
                        saveSiteBookingSlots(targetSite, existingSlots);
                    } else if (formData.isOverride) {
                        // ⚡ Execute Override for Single Site
                        const overrideRes = overrideSiteBookingSlot(
                            targetSite,
                            {
                                client: formData.BookedBy.trim(),
                                start: formData.BookingStart,
                                end: formData.BookingEnd,
                                monthlyRent: formData['Rental Per Month'] || targetSite['Rental Per Month']
                            },
                            formData.overrideMode || 'trim',
                            formData.overrideReason || 'Admin Edit Modal Override'
                        );
                        existingSlots = overrideRes.updatedSlots;
                    }
                }
                recordSiteBooking(targetSite, fullUpdatedFields);
            }
            fullUpdatedFields.BookingSchedule = existingSlots;

            recordLocalSiteEdit(targetSite, fullUpdatedFields);

            const isMatchingSite = (h) =>
                (h === targetSite) ||
                (targetId && String(h.UniqueID || h["Unique ID"] || h.ID || h._SiteID || '').trim().toLowerCase() === targetId) ||
                (targetSL && String(h.SL || h["S. No."] || h["SL NO"]).trim() === String(targetSL).trim() && (!targetFacing || !String(h.Facing || h["Traffic View"] || '').trim() || String(h.Facing || h["Traffic View"] || '').trim().toLowerCase() === targetFacing)) ||
                (
                    targetKey && targetFacing && String(h["Location "] || h.Location || h["Locality Site Location"] || '').trim().toLowerCase() === targetKey &&
                    String(h.Facing || h["Traffic View"] || '').trim().toLowerCase() === targetFacing &&
                    (!targetLat || String(h.Latitude || '').trim() === targetLat) &&
                    (!targetLng || String(h.Longitude || '').trim() === targetLng)
                );

            setHoardings(prev => {
                const next = prev.map(h => isMatchingSite(h) ? { ...h, ...fullUpdatedFields } : h);
                try {
                    localStorage.setItem('hoardings_cache', JSON.stringify(next));
                    localStorage.setItem('last_hoardings_update', Date.now().toString());
                } catch {}
                return next;
            });

            showToast("Asset Updated Successfully!", "success");
            setIsEditModalOpen(false);
            setSelectedHoarding(null);
            setFormData({});
            setSelectedAssetFile(null);

            // 2. Background sync to Google Sheet & Google Drive (via pureUpload for instant Drive URL)
            (async () => {
                try {
                    const syncPayloadFields = {
                        ...fullUpdatedFields,
                        BookingSchedule: JSON.stringify(existingSlots),
                        SL: targetSL || fullUpdatedFields.SL || '',
                        _SiteID: targetId || fullUpdatedFields._SiteID || '',
                        status: fullUpdatedFields.STATUS,
                        Status: fullUpdatedFields.STATUS,
                        STATUS: fullUpdatedFields.STATUS,
                        BookedBy: fullUpdatedFields.BookedBy || '',
                        BookingStart: fullUpdatedFields.BookingStart || '',
                        BookingEnd: fullUpdatedFields.BookingEnd || ''
                    };
                    let resolvedDriveUrl = '';
                    if (selectedAssetFile && fileData) {
                        imageKeys.forEach(k => delete syncPayloadFields[k]);
                        try {
                            const pureRes = await syncToGoogleSheet({
                                action: 'pureUpload',
                                fileData: fileData,
                                mimeType: mimeType || 'image/jpeg',
                                siteName: targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location || siteLocationName,
                                city: siteCityName,
                                locality: siteLocalityName
                            });
                            resolvedDriveUrl = pureRes?.url || pureRes?.imageUrl || pureRes?.result?.url || '';
                        } catch {}
                    }
                    if (resolvedDriveUrl) {
                        const directUrl = getDirectDriveLink(resolvedDriveUrl);
                        const imgUpdates = {};
                        imageKeys.forEach(k => {
                            imgUpdates[k] = directUrl;
                            syncPayloadFields[k] = directUrl;
                        });
                        recordLocalSiteEdit(targetSite, { ...fullUpdatedFields, ...imgUpdates });
                        setHoardings(prev => {
                            const next = prev.map(h => isMatchingSite(h) ? { ...h, ...imgUpdates } : h);
                            try {
                                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                                localStorage.setItem('last_hoardings_update', Date.now().toString());
                            } catch {}
                            return next;
                        });
                    }

                    const syncRes = await syncToGoogleSheet({
                        action: 'updateHoarding',
                        siteName: targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location,
                        siteId: targetSite.UniqueID || targetSite["Unique ID"] || targetSite.ID || targetSite._SiteID || '',
                        sl: targetSL || '',
                        facing: formData.Facing || targetSite.Facing || '',
                        fields: syncPayloadFields,
                        fileData: resolvedDriveUrl ? null : fileData,
                        mimeType: mimeType
                    });

                    const driveUrl = resolvedDriveUrl || syncRes?.imageUrl || syncRes?.fileUrl || syncRes?.result?.imageUrl || syncRes?.data?.imageUrl || '';
                    if (driveUrl) {
                        const directUrl = getDirectDriveLink(driveUrl);
                        const imgUpdates = {};
                        imageKeys.forEach(k => { imgUpdates[k] = directUrl; });
                        recordLocalSiteEdit(targetSite, { ...fullUpdatedFields, ...imgUpdates });
                        setHoardings(prev => {
                            const next = prev.map(h => isMatchingSite(h) ? { ...h, ...imgUpdates } : h);
                            try {
                                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                                localStorage.setItem('last_hoardings_update', Date.now().toString());
                            } catch {}
                            return next;
                        });
                    }
                    if (typeof window !== 'undefined') {
                        window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
                    }
                } catch (err) {
                    console.warn("Update background sync notice:", err);
                }
            })();
        } catch (err) {
            showToast("Error updating asset: " + err.message, "error");
        } finally {
            setIsLoading(false);
        }
    };

    const handleDeleteAsset = async (target) => {
        if (!target) return;
        const targetSiteObj = typeof target === 'object' ? target.site : null;
        const siteName = typeof target === 'object' ? target.name : String(target).trim();
        const targetClean = siteName ? siteName.trim().toLowerCase() : '';
        const targetCity = typeof target === 'object' ? String(target.city || '').trim().toLowerCase() : (targetSiteObj ? String(targetSiteObj.City || targetSiteObj.city || '').trim().toLowerCase() : '');
        const targetLocality = typeof target === 'object' ? String(target.locality || '').trim().toLowerCase() : (targetSiteObj ? String(targetSiteObj.Locality || targetSiteObj.Area || '').trim().toLowerCase() : '');
        const targetId = targetSiteObj ? String(targetSiteObj.UniqueID || targetSiteObj["Unique ID"] || targetSiteObj.ID || targetSiteObj._SiteID || '').trim().toLowerCase() : '';
        const targetSL = targetSiteObj ? String(targetSiteObj.SL || targetSiteObj['S. No.'] || targetSiteObj['SL NO'] || targetSiteObj.sl || '').trim() : '';
        const targetFacing = targetSiteObj ? String(targetSiteObj.Facing || targetSiteObj['Traffic View'] || targetSiteObj.facing || '').trim().toLowerCase() : '';

        // Record in deleted sites cache so it NEVER returns on refresh (strictly unique keys)
        if (targetId) addDeletedSite(targetId);
        if (targetSL) addDeletedSite(`sl_${targetSL.toLowerCase()}`);
        if (targetCity && targetClean && targetFacing) {
            addDeletedSite(`${targetCity}_${targetClean}_${targetFacing}`);
        }
        if (targetClean && targetFacing) {
            addDeletedSite(`${targetClean}_${targetFacing}`);
        }
        if (!targetId && !targetFacing && targetClean && targetClean !== 'hoarding site') {
            addDeletedSite(targetClean);
        }

        // Clear any local booking or multi-slot schedule stored for this site
        clearLocalBookingsForSite(targetSiteObj || {
            City: targetCity,
            Location: siteName,
            Facing: targetFacing,
            _SiteID: targetId
        });

        // 1. Immediately dismiss modal so UI is fully responsive
        setDeleteTarget(null);

        // 2. Optimistically remove from state immediately
        setHoardings(prev => {
            const next = prev.filter((h) => {
                if (!h) return false;
                if (targetSiteObj && h === targetSiteObj) return false;

                const hId = String(h.UniqueID || h["Unique ID"] || h.ID || h._SiteID || '').trim().toLowerCase();
                if (targetId && hId && hId === targetId) return false;

                const hSL = String(h.SL || h['S. No.'] || h['SL NO'] || h.sl || '').trim();
                if (targetSL && hSL && hSL.toLowerCase() === targetSL.toLowerCase()) return false;

                const hName = String(h["Locality Site Location"] || h["Location "] || h.Location || h.site_name || '').trim().toLowerCase();
                const hFacing = String(h.Facing || h["Traffic View"] || h.facing || '').trim().toLowerCase();
                const hCity = String(h.City || h.city || '').trim().toLowerCase();

                if (targetClean && targetClean !== 'hoarding site' && hName === targetClean) {
                    if (targetFacing && hFacing) {
                        if (hFacing === targetFacing) {
                            if (targetCity && hCity) return hCity !== targetCity;
                            return false;
                        }
                    } else if (!targetFacing) {
                        if (targetCity && hCity) return hCity !== targetCity;
                        return false;
                    }
                }
                return true;
            });

            try {
                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                localStorage.setItem('last_hoardings_update', Date.now().toString());

                const localRaw = localStorage.getItem('local_added_sites_cache');
                if (localRaw) {
                    const localList = JSON.parse(localRaw);
                    const filtered = localList.filter(item => {
                        const id = String(item.UniqueID || item["Unique ID"] || item.ID || '').trim().toLowerCase();
                        const sl = String(item.SL || item['S. No.'] || '').trim().toLowerCase();
                        const name = String(item["Location "] || item.Location || item["Locality Site Location"] || '').trim().toLowerCase();
                        const facing = String(item.Facing || item['Traffic View'] || '').trim().toLowerCase();
                        if (targetId && id === targetId) return false;
                        if (targetSL && sl === targetSL.toLowerCase()) return false;
                        if (targetClean && name === targetClean && targetFacing && facing === targetFacing) return false;
                        return true;
                    });
                    localStorage.setItem('local_added_sites_cache', JSON.stringify(filtered));
                }
            } catch {}
            return next;
        });

        showToast("Asset Deleted Successfully!", "success");

        // 3. Fire-and-forget sync to Google Sheets in background
        syncToGoogleSheet({
            action: 'deleteHoarding',
            siteId: targetId,
            sl: targetSL,
            facing: targetFacing,
            siteName: siteName || targetLocality || 'Hoarding Site',
            city: targetCity,
            locality: targetLocality
        }).catch(err => {
            console.error("Delete background sync warning:", err);
        });
    };

    const handleBulkDelete = async () => {
        if (!bulkDeleteTarget) return;

        const isDeleteAll = bulkDeleteTarget.type === 'all';
        if (isDeleteAll && bulkDeleteConfirmText.trim() && bulkDeleteConfirmText.trim().toUpperCase() !== 'DELETE ALL') {
            showToast('Type DELETE ALL or leave empty to confirm.', 'error');
            return;
        }

        const citiesToDelete = Array.isArray(bulkDeleteTarget.cities)
            ? bulkDeleteTarget.cities.filter(Boolean)
            : [bulkDeleteTarget.city].filter(Boolean);

        setIsLoading(true);
        try {
            if (isDeleteAll) {
                // Tombstone all currently loaded sites so immediate background polls won't restore them
                const allKeys = [];
                hoardings.forEach(h => {
                    const hId = String(h.UniqueID || h["Unique ID"] || h.ID || h._SiteID || '').trim().toLowerCase();
                    const hSL = String(h.SL || h['S. No.'] || h['SL NO'] || h.sl || '').trim();
                    const hCity = String(h.City || h.city || '').trim().toLowerCase();
                    const hName = String(h["Locality Site Location"] || h["Location "] || h.Location || '').trim().toLowerCase();
                    const hFacing = String(h.Facing || h["Traffic View"] || h.facing || '').trim().toLowerCase();
                    if (hId) allKeys.push(hId);
                    if (hSL) allKeys.push(`sl_${hSL.toLowerCase()}`);
                    if (hCity && hName && hFacing) allKeys.push(`${hCity}_${hName}_${hFacing}`);
                    if (hName && hFacing) allKeys.push(`${hName}_${hFacing}`);
                    if (hName && hName !== 'hoarding site') allKeys.push(hName);
                });
                addDeletedSites(allKeys);
                publishRealtimeMutation({
                    action: 'DELETE_ALL_HOARDINGS',
                    deletedKeys: allKeys
                }).catch(() => {});

                await syncToGoogleSheet({ action: 'deleteAllHoardings', confirmation: 'DELETE ALL' });
                setHoardings([]);
                // 🛡️ Set suppression window (30s) so background polls don't restore data
                // before the sheet catches up. clearAllLocalBookingsAndCaches clears the
                // deleted_sites_cache tombstones, so we must re-add them after the clear.
                const savedTombstones = localStorage.getItem('deleted_sites_cache');
                clearAllLocalBookingsAndCaches();
                // Restore tombstones so App.jsx applyFreshHoardings keeps filtering deleted sites
                if (savedTombstones) {
                    try { localStorage.setItem('deleted_sites_cache', savedTombstones); } catch {}
                }
                // Extra safety: suppress ALL incoming refresh data for 30 seconds
                try { localStorage.setItem('deleteAll_until', String(Date.now() + 30000)); } catch {}

            } else {
                const normalizedCities = citiesToDelete.map(c => normalizeCityName(c)).filter(Boolean);
                const citySet = new Set(citiesToDelete.map(c => String(c).trim().toLowerCase()));
                const cityKeys = [];
                hoardings.forEach(h => {
                    const hCityRaw = String(h.City || h.city || '').trim().toLowerCase();
                    const hCityNorm = normalizeCityName(hCityRaw);
                    if (citySet.has(hCityRaw) || normalizedCities.includes(hCityNorm)) {
                        const hId = String(h.UniqueID || h["Unique ID"] || h.ID || h._SiteID || '').trim().toLowerCase();
                        const hSL = String(h.SL || h['S. No.'] || h['SL NO'] || h.sl || '').trim();
                        const hName = String(h["Locality Site Location"] || h["Location "] || h.Location || '').trim().toLowerCase();
                        const hFacing = String(h.Facing || h["Traffic View"] || h.facing || '').trim().toLowerCase();
                        if (hId) cityKeys.push(hId);
                        if (hSL) cityKeys.push(`sl_${hSL.toLowerCase()}`);
                        if (hCityRaw && hName && hFacing) cityKeys.push(`${hCityRaw}_${hName}_${hFacing}`);
                        if (hName && hFacing) cityKeys.push(`${hName}_${hFacing}`);
                        if (hName && hName !== 'hoarding site') cityKeys.push(hName);
                    }
                });
                addDeletedSites(cityKeys);

                for (const c of citiesToDelete) {
                    clearLocalBookingsForCity(c);
                    await syncToGoogleSheet({ action: 'deleteCityHoardings', city: c });
                }
                setHoardings(prev => {
                    const next = prev.filter(h => {
                        const hCityRaw = String(h.City || h.city || '').trim().toLowerCase();
                        const hCityNorm = normalizeCityName(hCityRaw);
                        return !citySet.has(hCityRaw) && !normalizedCities.includes(hCityNorm);
                    });
                    try {
                        localStorage.setItem('hoardings_cache', JSON.stringify(next));
                    } catch {}
                    return next;
                });
            }

            // 🛡️ Do NOT dispatch hoardings:sync-requested here — it would schedule
            // a background re-fetch that restores just-deleted sites before the sheet catches up.
            // The tombstone + deleteAll_until flag in App.jsx handles data suppression instead.


            showToast(isDeleteAll ? 'All site data deleted.' : `${citiesToDelete.join(', ')} city data deleted.`, 'info');
            setBulkDeleteTarget(null);
            setBulkDeleteConfirmText('');
            setInventoryCityFilter(['All']);
        } catch (err) {
            showToast('Error deleting data: ' + err.message, 'error');
        } finally {
            setIsLoading(false);
        }
    };

    const openEditModal = (h) => {
        const siteLocation = h["Locality Site Location"] || h["Location "] || h["Location"] || '';
        const price = h["Avg Monthly Cost (INR)"] ?? h["Rental Per Month"] ?? h["Avg. monthly Cost"] ?? h.Price ?? '';
        const locality = h.Locality || h.Area || h["Area"] || '';
        const size = h["Size (Large/Medium/Small)"] || h["Size (Large/ Medium/ Small)"] || (h.Width && h.Height ? `${h.Width}x${h.Height}` : h.Size) || '';
        const media = h["Media Format (Front Lit / Back Lit / Non Lit)"] || h["Media Format"] || h["Media Type"] || h.Media || h.Type || '';
        const facing = h.Facing || h["Traffic View"] || '';
        const trafficFrom = h["Traffic From"] || '';
        const trafficTo = h["Traffic To"] || '';
        const lat = h.Latitude || h.Lat || (h["Lat-Long"] ? h["Lat-Long"].split(',')[0]?.trim() : '');
        const lng = h.Longitude || h.Long || (h["Lat-Long"] ? h["Lat-Long"].split(',')[1]?.trim() : '');

        setSelectedHoarding(h);
        setFormData({
            ...h,
            "Location ": siteLocation,
            Location: siteLocation,
            "Locality Site Location": siteLocation,
            City: h.City || h.city || '',
            city: h.City || h.city || '',
            Locality: locality,
            Area: locality,
            Facing: facing,
            "Traffic View": facing,
            "Traffic From": trafficFrom,
            "Traffic To": trafficTo,
            Latitude: lat,
            Longitude: lng,
            "Lat-Long": h["Lat-Long"] || (lat && lng ? `${lat}, ${lng}` : ''),
            "Rental Per Month": price,
            "Avg Monthly Cost (INR)": price,
            "Avg. monthly Cost": price,
            Price: price,
            "Size (Large/Medium/Small)": size,
            "Size (Large/ Medium/ Small)": size,
            Size: size,
            "Media Format (Front Lit / Back Lit / Non Lit)": media,
            "Media Format": media,
            "Media Type": media,
            Media: media,
            STATUS: h.STATUS || 'Available'
        });
        setSelectedAssetFile(null);
        setIsEditModalOpen(true);
    };

    const isSiteAvailableForDateRange = (h, startDateStr, endDateStr) => {
        if (!h) return false;
        if (!startDateStr && !endDateStr) return true;

        // 1. Primary: Check multi-slot BookingSchedule with interval collision logic
        const slots = getSiteBookingSlots(h);
        if (slots && slots.length > 0) {
            const s = startDateStr || endDateStr;
            const e = endDateStr || startDateStr;
            const conflict = checkBookingConflict(slots, s, e);
            return !conflict.conflict;
        }

        // 2. Secondary: Fallback for single-slot legacy dates or raw STATUS
        const rawStatus = String(h.STATUS || h.Status || h.status || '').trim().toLowerCase();
        const isBooked = rawStatus === 'booked' || rawStatus === 'occupied';
        if (!isBooked) return true;

        if (!h.BookingStart && !h.BookingEnd) return false;

        const parseD = (dStr) => {
            if (!dStr) return null;
            const d = new Date(dStr);
            return isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
        };

        const reqStart = parseD(startDateStr);
        const reqEnd = parseD(endDateStr);
        const bStart = parseD(h.BookingStart);
        const bEnd = parseD(h.BookingEnd);

        if (bStart && bEnd) {
            const overlaps = (!reqStart || bEnd >= reqStart) && (!reqEnd || bStart <= reqEnd);
            return !overlaps;
        } else if (bStart) {
            if (reqEnd && reqEnd < bStart) return true;
            return false;
        } else if (bEnd) {
            if (reqStart && reqStart > bEnd) return true;
            return false;
        }
        return false;
    };

    const isSiteUpcoming = (site) => {
        if (!site) return false;
        const live = resolveSiteLiveStatus(site);
        if (live.status === 'Upcoming') return true;
        const today = new Date().toISOString().split('T')[0];
        const slots = getSiteBookingSlots(site);
        return slots.some(s => s && s.start && s.start > today);
    };

    const isSiteOperable = (site) => {
        if (!site) return false;
        const statusRaw = String(site.STATUS || site.Status || '').trim().toLowerCase();
        if (statusRaw.includes('offline') || statusRaw.includes('maint') || statusRaw.includes('inactive') || statusRaw.includes('repair') || statusRaw.includes('delete') || statusRaw.includes('remove')) {
            return false;
        }
        return Boolean(site.CODE || site.Code || site.ID || site["Site Code"] || site.Location || site["Location "] || site.Locality || site.Area);
    };

    const filteredInventory = useMemo(() => {
        const cleanSearch = searchTerm.trim().toLowerCase();
        return hoardings.filter(h => {
            if (!h) return false;

            // 🗺️ Turf.js Geospatial Catchment / Radius Filter
            if (geoRadius && geoRadius.isEnabled && geoRadius.centerLat && geoRadius.centerLng) {
                const coordStr = h.Geo_Location || h.Coordinates || (h.Latitude && h.Longitude ? `${h.Latitude},${h.Longitude}` : null);
                if (!coordStr) return false;
                const dist = calculateDistance(`${geoRadius.centerLat},${geoRadius.centerLng}`, coordStr);
                if (dist === null || dist > geoRadius.radiusKm) {
                    return false;
                }
            }

            // 🔍 Category-specific, Universal, or Dimension (e.g. "40*10", "40x10") search
            let matchSearch = true;
            if (cleanSearch) {
                // Check if search contains a dimension pattern like "40*10", "40x10", "40 * 10", "10*40", "40X10", "40×10"
                const dimRegex = /(\d+(?:\.\d+)?)\s*(?:ft|'|foot|feet|mtr|m)?\s*[*xX×]\s*(\d+(?:\.\d+)?)\s*(?:ft|'|foot|feet|mtr|m)?/i;
                const dimMatch = cleanSearch.match(dimRegex);

                if (dimMatch) {
                    const matchedDim = matchSiteDimension(h, dimMatch[1], dimMatch[2]);
                    if (!matchedDim) return false;
                }

                const remainingSearch = dimMatch ? cleanSearch.replace(dimMatch[0], ' ').trim() : cleanSearch;
                if (!remainingSearch) {
                    // Only dimension was typed and it already matched this site!
                    matchSearch = true;
                } else {
                    const searchKeywords = remainingSearch.split(/\s+/).filter(Boolean);
                    const getCategoryFieldText = (cat) => {
                        switch (cat) {
                            case 'location':
                                return String(h["Locality Site Location"] || h["Location "] || h["Location"] || "");
                            case 'city':
                                return String(h.City || "");
                            case 'locality':
                                return String(h["Locality"] || h["Area"] || "");
                            case 'client':
                                return String(h.BookedBy || h.ClientName || h["Client Name"] || h.Customer || "");
                            case 'media':
                                return String(h["Media Format (Front Lit / Back Lit / Non Lit)"] || h["Media Format"] || h["Media Type"] || h.Media || h["Type of Site (Unipole/Billboard)"] || h.Type || "");
                            case 'facing':
                                return `${h.Facing || ''} ${h["Traffic View"] || ''} ${h["Traffic From"] || ''} ${h["Traffic To"] || ''}`;
                            case 'size':
                                return `${h.Width || ''} ${h.Height || ''} ${h["Total SQ.ft"] || ''} ${h["Total Sq. Ft"] || ''} ${h["Size (Large/Medium/Small)"] || ''} ${h.Size || ''}`;
                            case 'price':
                                return String(h["Rental Per Month"] || h["Avg Monthly Cost (INR)"] || "");
                            case 'status':
                                return String(h.STATUS || h.Status || "");
                            case 'sl':
                                return String(h.SL || h["S. No."] || h["SL NO"] || "");
                            default:
                                return "";
                        }
                    };

                    let targetText = '';
                    if (!inventorySearchCategories || inventorySearchCategories.includes('all') || inventorySearchCategories.length === 0) {
                        const siteTitle = String(h["Locality Site Location"] || h["Location "] || h["Location"] || "");
                        const siteLocality = String(h["Locality"] || h["Area"] || "");
                        const city = String(h.City || "");
                        const facing = String(h.Facing || h["Traffic View"] || "");
                        const bookedBy = String(h.BookedBy || h.ClientName || h["Client Name"] || h.Customer || "");
                        const trafficFrom = String(h["Traffic From"] || "");
                        const trafficTo = String(h["Traffic To"] || "");
                        const media = String(h["Media Format (Front Lit / Back Lit / Non Lit)"] || h["Media Format"] || h.Media || h.Type || "");
                        const status = String(h.STATUS || h.Status || "");
                        const sl = String(h.SL || h["S. No."] || h["SL NO"] || "");
                        const dimensions = `${h.Width || ''} ${h.Height || ''} ${h["Total SQ.ft"] || ''} ${h.Size || ''}`;
                        const price = String(h["Rental Per Month"] || h["Avg Monthly Cost (INR)"] || "");

                        targetText = `${siteTitle} ${siteLocality} ${city} ${facing} ${bookedBy} ${trafficFrom} ${trafficTo} ${media} ${status} ${sl} ${dimensions} ${price}`;
                    } else {
                        targetText = inventorySearchCategories.map(cat => getCategoryFieldText(cat)).join(' ');
                    }

                    // 🔍 Fuzzy & Phonetic keyword matching (Begam ⇄ Begum, Dehli ⇄ Delhi, typos)
                    matchSearch = matchesAllKeywordsFuzzy(targetText, searchKeywords);
                }
            }
            if (!matchSearch) return false;

            // City Filter
            const siteCity = String(h.City || "").trim().toLowerCase();
            const isAllCity = !inventoryCityFilter || (Array.isArray(inventoryCityFilter) ? (inventoryCityFilter.includes('All')) : String(inventoryCityFilter).toLowerCase() === 'all');
            if (!isAllCity) {
                if (Array.isArray(inventoryCityFilter) && inventoryCityFilter.length === 0) return false;
                const matchCity = Array.isArray(inventoryCityFilter)
                    ? inventoryCityFilter.some(c => String(c).trim().toLowerCase() === siteCity)
                    : String(inventoryCityFilter).trim().toLowerCase() === siteCity;
                if (!matchCity) return false;
            }

            // Status & Date Range Availability Filter
            let matchStatus = true;
            const live = resolveSiteLiveStatus(h);

            if (filterStartDate || filterEndDate) {
                const isAvailInDates = isSiteAvailableForDateRange(h, filterStartDate, filterEndDate);
                if (inventoryStatusFilter === 'Available') matchStatus = isSiteOperable(h) && isAvailInDates;
                else if (inventoryStatusFilter === 'Booked' || inventoryStatusFilter === 'Active Booked') matchStatus = isSiteOperable(h) && !isAvailInDates;
                else if (inventoryStatusFilter === 'Upcoming (Future Booked)') matchStatus = isSiteOperable(h) && isSiteUpcoming(h);
                else matchStatus = isSiteOperable(h) && isAvailInDates;
            } else {
                if (inventoryStatusFilter === 'Available') matchStatus = isSiteOperable(h) && (live.status === 'Available');
                else if (inventoryStatusFilter === 'Booked' || inventoryStatusFilter === 'Active Booked') matchStatus = isSiteOperable(h) && (live.status === 'Booked');
                else if (inventoryStatusFilter === 'Upcoming (Future Booked)') matchStatus = isSiteOperable(h) && isSiteUpcoming(h);
            }
            if (!matchStatus) return false;

            const siteLocality = String(h["Locality"] || h["Area"] || "").trim().toLowerCase();
            const isAllLocality = !inventoryLocalityFilter || (Array.isArray(inventoryLocalityFilter) ? inventoryLocalityFilter.includes('All') : String(inventoryLocalityFilter).toLowerCase() === 'all');
            if (!isAllLocality) {
                if (Array.isArray(inventoryLocalityFilter) && inventoryLocalityFilter.length === 0) return false;
                const matchLocality = Array.isArray(inventoryLocalityFilter) 
                    ? inventoryLocalityFilter.some(l => String(l).trim().toLowerCase() === siteLocality)
                    : String(inventoryLocalityFilter).trim().toLowerCase() === siteLocality;
                if (!matchLocality) return false;
            }

            const hMedia = String(h["Media Format (Front Lit / Back Lit / Non Lit)"] || h["Media Format"] || h["Media Type"] || h.Media || '').trim().toLowerCase();
            const hSiteType = String(h["Type of Site (Unipole/Billboard)"] || h["Type of Site (Unipole/ Billboard)"] || h["Type of Site"] || h["Media"] || h.Media || h.Type || '').trim().toLowerCase();
            const isAllMedia = !inventoryMediaFilter || (Array.isArray(inventoryMediaFilter) ? inventoryMediaFilter.includes('All') : String(inventoryMediaFilter).toLowerCase() === 'all');
            if (!isAllMedia) {
                if (Array.isArray(inventoryMediaFilter) && inventoryMediaFilter.length === 0) return false;
                const matchMedia = Array.isArray(inventoryMediaFilter) 
                    ? inventoryMediaFilter.some(m => {
                        const mLower = String(m).trim().toLowerCase();
                        return mLower === hMedia || mLower === hSiteType || (hSiteType && hSiteType.includes(mLower)) || (hMedia && hMedia.includes(mLower));
                    })
                    : (String(inventoryMediaFilter).trim().toLowerCase() === hMedia || String(inventoryMediaFilter).trim().toLowerCase() === hSiteType);
                if (!matchMedia) return false;
            }

            const hSize1 = String(h["Size (Large/Medium/Small)"] || h["Size (Large/ Medium/ Small)"] || h["Size"] || '').trim().toLowerCase();
            const hSizeNorm = hSize1.replace(/\s+/g, '').replace(/[*×]/g, 'x');
            const hDim = (h.Width && h.Height ? `${h.Width}x${h.Height}` : '').trim().toLowerCase().replace(/\s+/g, '').replace(/[*×]/g, 'x');
            const isAllSize = !inventorySizeFilter || (Array.isArray(inventorySizeFilter) ? inventorySizeFilter.includes('All') : String(inventorySizeFilter).toLowerCase() === 'all');
            if (!isAllSize) {
                if (Array.isArray(inventorySizeFilter) && inventorySizeFilter.length === 0) return false;
                const matchSize = Array.isArray(inventorySizeFilter) 
                    ? inventorySizeFilter.some(s => {
                        const sClean = String(s).trim().toLowerCase().replace(/\s+/g, '').replace(/[*×]/g, 'x');
                        return sClean === hDim || sClean === hSizeNorm || sClean === hSize1 || (hSizeNorm && hSizeNorm.includes(sClean));
                    })
                    : (() => {
                        const sClean = String(inventorySizeFilter).trim().toLowerCase().replace(/\s+/g, '').replace(/[*×]/g, 'x');
                        return sClean === hDim || sClean === hSizeNorm || sClean === hSize1;
                    })();
                if (!matchSize) return false;
            }

            const hCategory = String(h["Site Category"] || h["Category"] || '').trim().toLowerCase();
            const isAllCategory = !inventoryCategoryFilter || (Array.isArray(inventoryCategoryFilter) ? inventoryCategoryFilter.includes('All') : String(inventoryCategoryFilter).toLowerCase() === 'all');
            if (!isAllCategory) {
                if (Array.isArray(inventoryCategoryFilter) && inventoryCategoryFilter.length === 0) return false;
                const matchCategory = Array.isArray(inventoryCategoryFilter) 
                    ? inventoryCategoryFilter.some(c => String(c).trim().toLowerCase() === hCategory)
                    : String(inventoryCategoryFilter).trim().toLowerCase() === hCategory;
                if (!matchCategory) return false;
            }

            // Price Range Filter
            let matchPrice = true;
            if (inventoryPriceFilter && inventoryPriceFilter !== 'All') {
                const price = parseFloat(String(h["Rental Per Month"] || h["Avg Monthly Cost (INR)"] || 0).replace(/[^0-9.]/g, '')) || 0;
                switch (inventoryPriceFilter) {
                    case '0-25k':
                        matchPrice = (price < 25000);
                        break;
                    case '25k-50k':
                        matchPrice = (price >= 25000 && price <= 50000);
                        break;
                    case '50k-100k':
                        matchPrice = (price > 50000 && price <= 100000);
                        break;
                    case '100k+':
                        matchPrice = (price > 100000);
                        break;
                    default:
                        matchPrice = true;
                }
            }

            // ⭐ Star-Only Filter
            if (showOnlyStarred) {
                const siteKey = String(h.SL || h['S. No.'] || h['SL NO'] || h._SiteID || h.UniqueID || h['Unique ID'] || `${h.City || ''}_${h['Location '] || h.Location || ''}_${h.Facing || ''}`).trim();
                if (!Array.isArray(starredSiteKeys) || !starredSiteKeys.includes(siteKey)) {
                    return false;
                }
            }

            return matchPrice;
        });
    }, [hoardings, searchTerm, inventorySearchCategories, inventoryCityFilter, inventoryStatusFilter, filterStartDate, filterEndDate, inventoryLocalityFilter, inventoryMediaFilter, inventorySizeFilter, inventoryCategoryFilter, inventoryPriceFilter, showOnlyStarred, starredSiteKeys, geoRadius]);

    const getSiteStableKey = useCallback((h) => {
        if (!h) return '';
        return String(h.SL || h['S. No.'] || h['SL NO'] || h._SiteID || h.UniqueID || h['Unique ID'] || `${h.City || ''}_${h['Location '] || h.Location || ''}_${h.Facing || ''}`).trim();
    }, []);

    const resetInventoryFiltersForStarred = useCallback(() => {
        setSearchTerm('');
        setInventoryCityFilter(['All']);
        setInventoryLocalityFilter(['All']);
        setInventoryStatusFilter('All');
        setInventoryMediaFilter(['All']);
        setInventorySizeFilter(['All']);
        setInventoryCategoryFilter(['All']);
        setInventoryPriceFilter('All');
        setFilterStartDate('');
        setFilterEndDate('');
    }, []);

    const isSiteStarred = useCallback((h) => {
        const key = getSiteStableKey(h);
        return Array.isArray(starredSiteKeys) && starredSiteKeys.includes(key);
    }, [starredSiteKeys, getSiteStableKey]);

    const toggleStarSite = useCallback((h) => {
        const key = getSiteStableKey(h);
        setStarredSiteKeys(prev => {
            const list = Array.isArray(prev) ? prev : [];
            return list.includes(key) ? list.filter(k => k !== key) : [...list, key];
        });
    }, [getSiteStableKey, setStarredSiteKeys]);

    const starredSites = useMemo(() => {
        return (Array.isArray(hoardings) ? hoardings : []).filter(h => isSiteStarred(h));
    }, [hoardings, isSiteStarred]);

    const handleStarAllFiltered = () => {
        const filteredKeys = filteredInventory.map(h => getSiteStableKey(h)).filter(Boolean);
        setStarredSiteKeys(prev => [...new Set([...(Array.isArray(prev) ? prev : []), ...filteredKeys])]);
    };

    const handleClearAllStarred = () => {
        setStarredSiteKeys([]);
    };

    const handleDownloadStarredExcel = () => {
        if (starredSites.length === 0) return;
        const dateStr = new Date().toISOString().slice(0, 10);
        exportProposalExcel(starredSites, `Heera_Media_Plan_Shortlisted_${dateStr}.xls`, selectedProposalHeaders);
    };

    const handleDownloadStarredPpt = async () => {
        if (starredSites.length === 0 || isPptGenerating) return;
        setIsPptGenerating(true);
        setPptProgressText(`0/${starredSites.length}`);
        try {
            const dateStr = new Date().toISOString().slice(0, 10);
            await generateMasterMediaPlanPptx(starredSites, {
                fileName: `Heera_Media_Plan_Master_${dateStr}.pptx`,
                onProgress: (curr, total, msg) => {
                    setPptProgressText(`${curr}/${total}`);
                }
            });
        } catch (err) {
            console.error('PPT Generation Failed:', err);
            showToast(`PPT Generation Failed: ${err.message}`, 'error');
        } finally {
            setIsPptGenerating(false);
            setPptProgressText('');
        }
    };

    const getProposalKey = useCallback((h) => {
        return getSiteStableKey(h);
    }, [getSiteStableKey]);

    const filteredInventoryKeys = useMemo(() => {
        return filteredInventory.map(h => getProposalKey(h)).filter(Boolean);
    }, [filteredInventory, getProposalKey]);

    const selectedProposalSites = useMemo(() => {
        return (Array.isArray(hoardings) ? hoardings : []).filter(h =>
            h && Array.isArray(selectedProposalKeys) && selectedProposalKeys.includes(getProposalKey(h))
        );
    }, [hoardings, selectedProposalKeys, getProposalKey]);

    const isAllFilteredSelected = filteredInventoryKeys.length > 0 &&
        filteredInventoryKeys.every(key => Array.isArray(selectedProposalKeys) && selectedProposalKeys.includes(key));

    const toggleProposalSelection = (key) => {
        setSelectedProposalKeys(prev =>
            Array.isArray(prev) ? (prev.includes(key) ? prev.filter(item => item !== key) : [...prev, key]) : [key]
        );
    };

    const toggleAllFilteredSelection = () => {
        setSelectedProposalKeys(prev => {
            const list = Array.isArray(prev) ? prev : [];
            if (isAllFilteredSelected) {
                return list.filter(key => !filteredInventoryKeys.includes(key));
            }
            return [...new Set([...list, ...filteredInventoryKeys])];
        });
    };

    const handleDownloadProposal = () => {
        const cityPart = inventoryCityFilter === 'All' ? 'all-cities' : (Array.isArray(inventoryCityFilter) ? inventoryCityFilter.join('-') : String(inventoryCityFilter));
        const statusPart = inventoryStatusFilter === 'All' ? 'all-status' : String(inventoryStatusFilter);
        exportProposalExcel(selectedProposalSites, `proposal-${cityPart}-${statusPart}-${new Date().toISOString().slice(0, 10)}.xls`, selectedProposalHeaders);
    };

    const handleDownloadProposalPpt = async () => {
        if (selectedProposalSites.length === 0 || isPptGenerating) return;
        setIsPptGenerating(true);
        setPptProgressText(`0/${selectedProposalSites.length}`);
        try {
            const cityPart = inventoryCityFilter === 'All' ? 'all-cities' : (Array.isArray(inventoryCityFilter) ? inventoryCityFilter.join('-') : String(inventoryCityFilter));
            const dateStr = new Date().toISOString().slice(0, 10);
            await generateMasterMediaPlanPptx(selectedProposalSites, {
                fileName: `Heera_Proposal_${cityPart}_${dateStr}.pptx`,
                onProgress: (curr, total, msg) => {
                    setPptProgressText(`${curr}/${total}`);
                }
            });
        } catch (err) {
            console.error('Proposal PPT Generation Failed:', err);
            showToast(`PPT Generation Failed: ${err.message}`, 'error');
        } finally {
            setIsPptGenerating(false);
            setPptProgressText('');
        }
    };

    const toggleProposalHeader = (label) => {
        setSelectedProposalHeaders(prev => {
            const list = Array.isArray(prev) ? prev : [];
            if (list.includes(label)) {
                return list.length === 1 ? list : list.filter(item => item !== label);
            }
            return [...list, label];
        });
    };
    const safeHoardings = Array.isArray(hoardings) ? hoardings : [];
    const safeStaffUploads = Array.isArray(staffUploads) ? staffUploads : [];

    const inventoryCities = ['All', ...new Set(safeHoardings.map(h => {
        const city = String(h?.City || '').trim();
        if (!city) return null;
        return city.charAt(0).toUpperCase() + city.slice(1).toLowerCase();
    }).filter(Boolean))];
    const inventoryStatuses = ['All', 'Available', 'Active Booked', 'Upcoming (Future Booked)'];
    const isAllCityFilter = !inventoryCityFilter || (Array.isArray(inventoryCityFilter) ? (inventoryCityFilter.length === 0 || inventoryCityFilter.includes('All')) : inventoryCityFilter === 'All');
    const inventoryTargetHoardings = isAllCityFilter
        ? safeHoardings
        : safeHoardings.filter(h => {
            const hCity = String(h?.City || '').trim().toLowerCase();
            return Array.isArray(inventoryCityFilter) 
                ? inventoryCityFilter.some(c => String(c).trim().toLowerCase() === hCity)
                : String(inventoryCityFilter).trim().toLowerCase() === hCity;
        });
    const inventoryLocalities = ['All', ...new Set(inventoryTargetHoardings.map(h => String(h["Locality"] || h["Area"] || '').trim()).filter(Boolean))].sort((a, b) => a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b));
    const inventoryMediaFormats = ['All', ...new Set(safeHoardings.flatMap(h => [
        h["Type of Site (Unipole/Billboard)"],
        h["Type of Site (Unipole/ Billboard)"],
        h["Type of Site"],
        h["Media"],
        h["Media Format (Front Lit / Back Lit / Non Lit)"],
        h["Type"]
    ]).filter(Boolean).map(s => String(s).trim()))].sort((a, b) => a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b));
    const inventorySizes = ['All', ...new Set(safeHoardings.map(h => h["Size (Large/Medium/Small)"] || h["Size (Large/ Medium/ Small)"] || h["Size"] || (h.Width && h.Height ? `${h.Width}x${h.Height}` : null)).filter(Boolean).map(s => String(s).trim()))].sort((a, b) => a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b));
    const inventoryCategories = ['All', ...new Set(safeHoardings.map(h => h["Site Category"] || h["Category"]).filter(Boolean).map(s => String(s).trim()))].sort((a, b) => a === 'All' ? -1 : b === 'All' ? 1 : a.localeCompare(b));
    const inventoryPriceRanges = [
        ['All', 'All Prices'],
        ['0-25k', 'Under ₹25k'],
        ['25k-50k', '₹25k - ₹50k'],
        ['50k-100k', '₹50k - ₹1L'],
        ['100k+', 'Above ₹1L']
    ];

    const openInventory = (status = 'All') => {
        setInventoryStatusFilter(status);
        setActiveTab('inventory');
    };

    const reviewQueue = safeStaffUploads.filter(upload => upload && upload.Status === 'REVIEW_REQUIRED' && !pendingStaffReviewIds[upload.UploadId]);

    const runAllReviewAiMatches = async () => {
        if (reviewQueue.length === 0) {
            showToast('Review queue is empty.', 'info');
            return;
        }
        setIsReviewBatchMatching(true);
        try {
            for (const upload of reviewQueue) {
                await runReviewItemAiMatch(upload, true);
            }
            showToast(`AI + 280m Reference Matching complete for ${reviewQueue.length} staff photo(s)!`, 'success');
        } finally {
            setIsReviewBatchMatching(false);
        }
    };

    useEffect(() => {
        if (activeTab !== 'staff-review' || !Array.isArray(hoardings) || hoardings.length === 0 || reviewQueue.length === 0) return;
        const pendingUnanalyzed = reviewQueue.filter(u => u && u.UploadId && !reviewAiState[u.UploadId]);
        if (pendingUnanalyzed.length === 0) return;
        let cancelled = false;
        (async () => {
            for (const u of pendingUnanalyzed.slice(0, 5)) {
                if (cancelled) break;
                await runReviewItemAiMatch(u, true);
            }
        })();
        return () => { cancelled = true; };
    }, [activeTab, reviewQueue.length, hoardings.length]);
    
    // ✅ AI Auto-Matched Photos (Geofenced & Approved with valid site)
    const matchedPhotoUpdates = safeStaffUploads.filter(upload => {
        if (!upload) return false;
        const hasSite = Boolean(upload.ApprovedSite || upload.matchedSite);
        const isMatchedStatus = upload.Status === 'AUTO_APPROVED' || 
                               upload.Decision === 'GEMINI_GPS_AUTO_MATCH' || 
                               upload.Decision === 'GPS_AUTO_MATCH' || 
                               upload.Status === 'APPROVED';
        return hasSite && isMatchedStatus;
    });

    // ⚠️ Unmatched / Out-of-Range Photos (Active, not older than 2 days)
    const unmatchedPhotoUpdates = safeStaffUploads.filter(upload => {
        if (!upload) return false;
        const hasSite = Boolean(upload.ApprovedSite || upload.matchedSite);
        const isMatchedStatus = upload.Status === 'AUTO_APPROVED' || 
                               upload.Decision === 'GEMINI_GPS_AUTO_MATCH' || 
                               upload.Decision === 'GPS_AUTO_MATCH' || 
                               upload.Status === 'APPROVED';
        if (hasSite && isMatchedStatus) return false;
        // Purge if older than 2 days
        return !isOlderThan2Days(upload.CapturedAt || upload.ReviewedAt);
    });

    const purgedUnmatchedCount = safeStaffUploads.filter(upload => {
        if (!upload) return false;
        const isMatched = upload.Status === 'AUTO_APPROVED' || 
                          upload.Decision === 'GEMINI_GPS_AUTO_MATCH' || 
                          upload.Decision === 'GPS_AUTO_MATCH' || 
                          upload.Status === 'APPROVED';
        return !isMatched && isOlderThan2Days(upload.CapturedAt || upload.ReviewedAt);
    }).length;

    // 📅 Today's Live Staff Uploads
    const todayDateString = new Date().toDateString();
    const todayStaffUploads = safeStaffUploads.filter(upload => {
        if (!upload) return false;
        const d = new Date(upload.CapturedAt || upload.ReviewedAt || 0);
        return d.toDateString() === todayDateString;
    });
    const todayAutoApprovedCount = todayStaffUploads.filter(u => u && (u.Status === 'AUTO_APPROVED' || u.Decision === 'GEMINI_GPS_AUTO_MATCH' || u.Decision === 'GPS_AUTO_MATCH')).length;

    // Filter to only recent approved/active uploads from the last 24h
    const recentPhotoUpdates = matchedPhotoUpdates.slice(0, 16);

    // Dynamic Overview Analytics
    const operableHoardings = safeHoardings.filter(isSiteOperable);
    const totalHoardingsCount = operableHoardings.length;
    const bookedCount = operableHoardings.filter(h => resolveSiteLiveStatus(h).status === 'Booked').length;
    const availableCount = operableHoardings.filter(h => resolveSiteLiveStatus(h).status === 'Available').length;
    
    // 📅 Current Month Analytics (1st to Today & 1st to Month-End)
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIdx = now.getMonth();
    const currentDay = now.getDate();
    const totalDaysInMonth = new Date(currentYear, currentMonthIdx + 1, 0).getDate();
    const todayDateStr = `${currentYear}-${String(currentMonthIdx + 1).padStart(2, '0')}-${String(currentDay).padStart(2, '0')}`;
    const monthStartDateStr = `${currentYear}-${String(currentMonthIdx + 1).padStart(2, '0')}-01`;
    const monthEndDateStr = `${currentYear}-${String(currentMonthIdx + 1).padStart(2, '0')}-${String(totalDaysInMonth).padStart(2, '0')}`;

    // 📋 All Site Bookings Analytics across all media locations
    const overviewAllBookings = [];
    safeHoardings.forEach(h => {
        if (!h) return;
        const slots = getSiteBookingSlots(h);
        const monthlyRental = parseFloat(String(h["Rental Per Month"] || h["Avg Monthly Cost (INR)"] || 0).replace(/[^0-9.]/g, '')) || 0;
        slots.forEach(slot => {
            const isCompleted = Boolean(slot.end && slot.end < todayDateStr);
            const isTodayActive = Boolean(slot.start && slot.end && slot.start <= todayDateStr && slot.end >= todayDateStr);
            const isUpcoming = Boolean(slot.start && slot.start > todayDateStr);
            overviewAllBookings.push({
                site: h,
                slot,
                monthlyRental,
                start: slot.start,
                end: slot.end,
                isCompleted,
                isTodayActive,
                isUpcoming
            });
        });
    });

    // 1. Total bookings excluding completed ("sabhi milake completed ko chodke")
    const nonCompletedBookingsCount = overviewAllBookings.filter(b => !b.isCompleted).length;

    // 2. Upcoming sites
    const upcomingSitesCount = safeHoardings.filter(h => isSiteUpcoming(h)).length;

    // 3. Month Revenue: 1st of month till today (so far)
    // 4. Month Revenue: 1st of month till last date of month (full month expected)
    let currentMonthEarnedSoFar = 0;
    let currentMonthFullExpected = 0;

    overviewAllBookings.forEach(b => {
        if (!b.start || !b.end || b.monthlyRental <= 0) return;

        const dayRate = b.monthlyRental / totalDaysInMonth;

        // Overlap with [monthStart, today]
        const mtdStart = b.start > monthStartDateStr ? b.start : monthStartDateStr;
        const mtdEnd = b.end < todayDateStr ? b.end : todayDateStr;
        if (mtdEnd >= mtdStart) {
            const sDate = new Date(mtdStart);
            const eDate = new Date(mtdEnd);
            const elapsedDays = Math.max(1, Math.round((eDate - sDate) / (1000 * 60 * 60 * 24)) + 1);
            currentMonthEarnedSoFar += Math.round(dayRate * elapsedDays);
        }

        // Overlap with [monthStart, monthEnd]
        const fullStart = b.start > monthStartDateStr ? b.start : monthStartDateStr;
        const fullEnd = b.end < monthEndDateStr ? b.end : monthEndDateStr;
        if (fullEnd >= fullStart) {
            const sDate = new Date(fullStart);
            const eDate = new Date(fullEnd);
            const fullDays = Math.max(1, Math.round((eDate - sDate) / (1000 * 60 * 60 * 24)) + 1);
            currentMonthFullExpected += Math.round(dayRate * fullDays);
        }
    });

    const totalMonthlyRevenue = safeHoardings.reduce((sum, h) => {
        if (!h) return sum;
        const v = parseFloat(String(h["Rental Per Month"] || h["Avg Monthly Cost (INR)"] || 0).replace(/[^0-9.]/g, '')) || 0;
        return sum + v;
    }, 0);
    const avgMonthlyRate = totalHoardingsCount > 0 ? Math.round(totalMonthlyRevenue / totalHoardingsCount) : 0;
    
    const totalSqFt = safeHoardings.reduce((sum, h) => {
        if (!h) return sum;
        const sqft = parseFloat(h["Total Sq. Ft"]) || (parseFloat(h["Width"]) * parseFloat(h["Height"])) || 0;
        return sum + sqft;
    }, 0);

    // Prime Corridors / Localities Breakdown (Top 8 from real Meerut data)
    const mediaFormatMap = {};
    safeHoardings.forEach(h => {
        if (!h) return;
        let type = (h["Type of Site (Unipole/Billboard)"] || h["Media Format"] || h["Media Type"] || '').trim();
        if (!type || /^(non\s*lit|front\s*lit|back\s*lit|lit)$/i.test(type)) {
            type = (h["Type of Site"] || h["Media"] || '').trim();
        }
        if (type && !/^(non\s*lit|front\s*lit|back\s*lit|lit)$/i.test(type)) {
            mediaFormatMap[type] = (mediaFormatMap[type] || 0) + 1;
        }
    });
    const mediaFormats = Object.entries(mediaFormatMap)
        .filter(([name]) => name && !/non\s*lit/i.test(name))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([name, count]) => ({
            name,
            count,
            percent: ((count / Math.max(totalHoardingsCount, 1)) * 100).toFixed(1)
        }));

    const zoneMap = {};
    safeHoardings.forEach(h => {
        if (!h) return;
        const z = (h["Locality"] || h["Area"] || 'Meerut Central').trim();
        if (z) zoneMap[z] = (zoneMap[z] || 0) + 1;
    });
    const overviewTopZones = Object.entries(zoneMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, count]) => ({
            name,
            count,
            percent: ((count / Math.max(totalHoardingsCount, 1)) * 100).toFixed(1)
        }));
    const maxZoneCount = Math.max(...overviewTopZones.map(z => z.count), 1);

    // Pricing & Media Distribution Tiers (Vibrant QuickMart donut chart colors)
    const overviewPriceTiers = [
        { label: 'Under ₹25,000 / mo', min: 0, max: 25000, count: 0, color: '#10b981' },
        { label: '₹25,000 - ₹50,000 / mo', min: 25000, max: 50000, count: 0, color: '#0070f3' },
        { label: '₹50,000 - ₹75,000 / mo', min: 50000, max: 75000, count: 0, color: '#f59e0b' },
        { label: '₹75,000 - ₹1,00,000 / mo', min: 75000, max: 100000, count: 0, color: '#6366f1' },
        { label: 'Above ₹1,00,000 / mo', min: 100000, max: Infinity, count: 0, color: '#ef4444' },
    ];
    safeHoardings.forEach(h => {
        if (!h) return;
        const p = parseFloat(String(h["Rental Per Month"] || h["Avg Monthly Cost (INR)"] || 0).replace(/[^0-9.]/g, '')) || 0;
        const tier = overviewPriceTiers.find(t => p >= t.min && p < t.max);
        if (tier) tier.count++;
    });

    // Real Verified Assets Calculation
    const verifiedAssetsCount = safeHoardings.filter(h => Boolean(h && (h.Latitude || h.Lat || h.lat || h["Latitude"] || h.ImageURL || h["IMAGE LINK"] || h["Image"] || h["Photo"]))).length;
    const verifiedPercent = totalHoardingsCount > 0 ? Math.round((verifiedAssetsCount / totalHoardingsCount) * 100) : 0;

    // Recent Sites List for Activity Table (Real computed data)
    const bookedSiteKeys = new Set();
    const sortedRecentBookings = [...overviewAllBookings]
        .filter(b => b.site)
        .sort((a, b) => {
            const score = (x) => x.isTodayActive ? 3 : (x.isUpcoming ? 2 : 1);
            if (score(b) !== score(a)) return score(b) - score(a);
            return (b.start || '').localeCompare(a.start || '');
        });

    const recentSitesList = [];
    sortedRecentBookings.forEach((b, bIdx) => {
        const s = b.site;
        const id = s["CODE"] || s["Code"] || s["ID"] || s["Site Code"] || s.SL || '';
        const key = id || s.Location || (`site_${bIdx}`);
        if (!bookedSiteKeys.has(key) && recentSitesList.length < 6) {
            bookedSiteKeys.add(key);
            const location = s["Location"] || s["Area"] || s["Locality"] || s["City"] || 'Master Site';
            const rate = b.monthlyRental || parseFloat(String(s["Rental Per Month"] || s["Avg Monthly Cost (INR)"] || s["Rate"] || 0).replace(/[^0-9.]/g, '')) || 0;
            const status = b.isTodayActive ? 'Booked' : (b.isUpcoming ? 'Reserved' : (b.isCompleted ? 'Completed' : 'Available'));
            recentSitesList.push({ id: id || 'Site', location, rate, status, raw: s });
        }
    });

    // If fewer than 6, fill with valid operable sites
    if (recentSitesList.length < 6) {
        operableHoardings.forEach(h => {
            const id = h["CODE"] || h["Code"] || h["ID"] || h["Site Code"] || h.SL || '';
            const key = id || h.Location;
            if (!bookedSiteKeys.has(key) && recentSitesList.length < 6) {
                bookedSiteKeys.add(key);
                const location = h["Location"] || h["Area"] || h["Locality"] || h["City"] || 'Master Site';
                const rate = parseFloat(String(h["Rental Per Month"] || h["Avg Monthly Cost (INR)"] || h["Rate"] || 0).replace(/[^0-9.]/g, '')) || 0;
                const live = resolveSiteLiveStatus(h);
                let status = 'Available';
                if (live.status === 'Booked') status = 'Booked';
                else if (live.status === 'Upcoming') status = 'Reserved';
                else {
                    const statusRaw = String(h.STATUS || h["Status"] || h.status || '').trim().toLowerCase();
                    if (statusRaw.includes('book') || statusRaw.includes('sold') || statusRaw.includes('occupied')) status = 'Booked';
                    else if (statusRaw.includes('reserve') || statusRaw.includes('hold')) status = 'Reserved';
                    else if (statusRaw.includes('prime')) status = 'Prime';
                    else status = 'Available';
                }
                recentSitesList.push({ id: id || 'Site', location, rate, status, raw: h });
            }
        });
    }
    const recentSites = recentSitesList;

    useEffect(() => {
        let cancelled = false;
        const updatePreviews = async () => {
            const reviewItems = staffUploads.filter(upload => upload.Status === 'REVIEW_REQUIRED' && upload.ImageURL);
            for (const upload of reviewItems) {
                if (orientationCacheRef.current.has(upload.ImageURL)) continue;
                orientationCacheRef.current.set(upload.ImageURL, { pending: true });
                try {
                    const initial = await prepareImageOrientation(upload.ImageURL);
                    const aiRotation = initial.rotation ? 0 : (await detectStaffPhotoOrientation(upload.ImageURL)).rotation;
                    const legacyRotation = !upload.OrientationNormalized && initial.height > initial.width ? 270 : 0;
                    const selectedRotation = aiRotation || legacyRotation;
                    const corrected = selectedRotation ? await prepareImageOrientation(upload.ImageURL, selectedRotation) : initial;
                    orientationCacheRef.current.set(upload.ImageURL, corrected);
                    if (!cancelled) {
                        setStaffImagePreviews(current => ({ ...current, [upload.UploadId]: corrected }));
                    }
                } catch {
                    orientationCacheRef.current.set(upload.ImageURL, { rotation: 0, previewUrl: upload.ImageURL });
                }
            }
        };
        updatePreviews();
        return () => { cancelled = true; };
    }, [staffUploads]);

    const handleStaffReview = (upload, reviewAction) => {
        const siteName = reviewSelections[upload.UploadId] || upload.SuggestedSite || '';
        const selMeta = reviewSelectionDetails[upload.UploadId] || {};
        if ((reviewAction === 'approve' || reviewAction === 'historyOnly') && !siteName) {
            showToast('Please select a site first.', 'warning');
            return;
        }
        const actionLabel = reviewAction === 'approve' ? 'Approve and update' : reviewAction === 'historyOnly' ? 'Save to history' : 'Reject';
        setPendingStaffReviewIds(current => ({ ...current, [upload.UploadId]: true }));
        setStaffUploads(current => current.filter(item => item.UploadId !== upload.UploadId));
        setReviewNotice({ status: 'processing', title: `${actionLabel} sent`, message: 'Google Cloud sync is completing in the background. You can continue reviewing other photos.' });

        void (async () => {
            try {
                const corrected = staffImagePreviews[upload.UploadId];
                const replacementImage = corrected?.rotation && corrected.blob
                    ? { fileData: await blobToDataUrl(corrected.blob), mimeType: 'image/jpeg' }
                    : {};

                const cleanTargetName = String(siteName).trim().toLowerCase();
                const preferredSiteId = String(selMeta.siteId || upload.SiteId || upload._SiteID || '').trim();
                const preferredSL = String(selMeta.sl || upload.SL || upload.sl || '').trim();
                const preferredFacing = String(selMeta.facing || upload.SiteFacing || upload.Facing || upload.facing || '').trim();
                const preferredFacingLow = preferredFacing.toLowerCase();

                const targetSite =
                    (preferredSiteId && hoardings.find(h => String(h._SiteID || h.UniqueID || '').trim() === preferredSiteId && (!preferredFacingLow || !String(h.Facing || '').trim() || String(h.Facing || '').trim().toLowerCase() === preferredFacingLow))) ||
                    (preferredSL && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === preferredSL && (!preferredFacingLow || !String(h.Facing || '').trim() || String(h.Facing || '').trim().toLowerCase() === preferredFacingLow))) ||
                    (preferredFacingLow && hoardings.find(h => {
                        const hName = String(h["Location "] || h.Location || h["Locality Site Location"] || '').trim().toLowerCase();
                        const hFacing = String(h.Facing || h['Traffic View'] || '').trim().toLowerCase();
                        return hName && hName === cleanTargetName && hFacing && hFacing === preferredFacingLow;
                    })) ||
                    hoardings.find(h => {
                        const hName = String(h["Location "] || h.Location || h["Locality Site Location"] || '').trim().toLowerCase();
                        return hName && hName === cleanTargetName;
                    });

                const resolvedSL = String(selMeta.sl || targetSite?.SL || targetSite?.['S. No.'] || preferredSL || '').trim();
                const resolvedSiteId = String(selMeta.siteId || targetSite?._SiteID || targetSite?.UniqueID || preferredSiteId || '').trim();
                const resolvedFacing = String(selMeta.facing || targetSite?.Facing || targetSite?.['Traffic View'] || preferredFacing || '').trim();

                // 🏛️ If site has no Visual Landmark, auto-generate from the staff verification photo
                let visualLandmarks = '';
                if (reviewAction === 'approve' || reviewAction === 'historyOnly') {
                    if (!targetSite?.Visual_Landmarks) {
                        try {
                            const imgSource = corrected?.blob ? await blobToDataUrl(corrected.blob) : (upload.fileData || upload.ImageURL);
                            if (imgSource) {
                                visualLandmarks = await generateVisualLandmarksWithGemini(imgSource, targetSite || { siteName });
                            }
                        } catch (lErr) {
                            console.warn('[Staff Review Landmark Error]:', lErr);
                        }
                    }
                }

                const fallbackLocalFileData = (!replacementImage.fileData && /^data:image\//i.test(String(upload.ImageURL || '')))
                    ? { fileData: upload.ImageURL, mimeType: 'image/jpeg' }
                    : (!replacementImage.fileData && /^https?:\/\//i.test(String(upload.ImageURL || '')))
                        ? { imageUrl: upload.ImageURL }
                        : {};

                const reviewRes = await reviewStaffPhoto(upload.UploadId, reviewAction, siteName, {
                    ...(upload.CapturedAt ? { capturedAt: upload.CapturedAt } : {}),
                    ...(resolvedSL ? { sl: resolvedSL } : {}),
                    ...(resolvedSiteId ? { siteId: resolvedSiteId } : {}),
                    ...(resolvedFacing ? { facing: resolvedFacing } : {}),
                    ...fallbackLocalFileData,
                    ...replacementImage,
                    ...(visualLandmarks ? { visualLandmarks } : {})
                });

                if (reviewAction === 'approve' || reviewAction === 'historyOnly') {
                    const returnedDriveUrl = reviewRes?.imageUrl || reviewRes?.fileUrl || reviewRes?.result?.imageUrl || upload.ImageURL || '';
                    const cleanApprovedUrl = getDirectDriveLink(returnedDriveUrl) || returnedDriveUrl;
                    const siteTarget = targetSite || {
                        SL: resolvedSL,
                        'S. No.': resolvedSL,
                        _SiteID: resolvedSiteId,
                        UniqueID: resolvedSiteId,
                        'Location ': siteName,
                        Location: siteName,
                        'Locality Site Location': siteName,
                        Facing: resolvedFacing
                    };

                    if (cleanApprovedUrl && !cleanApprovedUrl.startsWith('blob:')) {
                        const gpsStr = (upload.Latitude && upload.Longitude)
                            ? `${Number(upload.Latitude).toFixed(6)}, ${Number(upload.Longitude).toFixed(6)}`
                            : '';
                        recordSiteHistory(siteTarget, {
                            url: cleanApprovedUrl,
                            preview: cleanApprovedUrl,
                            timestamp: Date.now(),
                            date: new Date().toISOString(),
                            gps: gpsStr,
                            source: reviewAction === 'approve' ? 'Staff Verified Capture (Approved)' : 'Staff Verified Capture (History)',
                            facing: resolvedFacing
                        });

                        if (reviewAction === 'approve') {
                            recordLocalSiteEdit(siteTarget, {
                                ImageURL: cleanApprovedUrl,
                                ...(resolvedFacing ? { Facing: resolvedFacing } : {}),
                                ...(visualLandmarks ? { Visual_Landmarks: visualLandmarks } : {})
                            });
                        } else if (visualLandmarks) {
                            recordLocalSiteEdit(siteTarget, {
                                Visual_Landmarks: visualLandmarks
                            });
                        }
                    }
                }

                const [uploads, freshData] = await Promise.all([
                    fetchStaffUploads(),
                    reviewAction === 'reject' ? Promise.resolve(null) : fetchHoardings(true)
                ]);
                setStaffUploads(uploads);
                if (freshData?.length) setHoardings(freshData);
                setPendingStaffReviewIds(current => {
                    const next = { ...current };
                    delete next[upload.UploadId];
                    return next;
                });
                setReviewNotice({ status: 'completed', title: `${actionLabel} complete`, message: 'Google Cloud and live dashboard are updated.' });
            } catch (error) {
                setStaffUploads(current => current.some(item => item.UploadId === upload.UploadId) ? current : [upload, ...current]);
                setPendingStaffReviewIds(current => {
                    const next = { ...current };
                    delete next[upload.UploadId];
                    return next;
                });
                setReviewNotice({ status: 'error', title: `${actionLabel} needs attention`, message: error.message || 'The photo was restored to the review queue.' });
            }
        })();
    };

    const isImageLikeHeader = (header = '') => {
        const clean = String(header).toLowerCase();
        return clean.includes('image') || clean.includes('photo') || clean.includes('pic') || clean.includes('executionhistory') || clean.includes('history');
    };

    const isUrlValue = (value = '') => /^https?:\/\//i.test(String(value).trim());

    const makeSheetSnapshot = () => ({
        headers: [...sheetHeaders],
        rows: sheetRows.map(row => [...row])
    });

    const applySheetSnapshot = (snapshot) => {
        setSheetHeaders(snapshot.headers.map(value => String(value ?? '')));
        setSheetRows(snapshot.rows.map(row => row.map(value => String(value ?? ''))));
        setSheetDirty(true);
    };

    const rememberSheetState = () => {
        setSheetHistory(prev => [...prev.slice(-SHEET_HISTORY_LIMIT + 1), makeSheetSnapshot()]);
        setSheetFuture([]);
    };

    const undoSheetChange = () => {
        setSheetHistory(prev => {
            if (!prev.length) return prev;
            const previous = prev[prev.length - 1];
            setSheetFuture(future => [makeSheetSnapshot(), ...future.slice(0, SHEET_HISTORY_LIMIT - 1)]);
            applySheetSnapshot(previous);
            return prev.slice(0, -1);
        });
    };

    const redoSheetChange = () => {
        setSheetFuture(prev => {
            if (!prev.length) return prev;
            const next = prev[0];
            setSheetHistory(history => [...history.slice(-SHEET_HISTORY_LIMIT + 1), makeSheetSnapshot()]);
            applySheetSnapshot(next);
            return prev.slice(1);
        });
    };

    const markSheetChanged = () => {
        setSheetDirty(true);
    };

    const loadSheetEditor = async () => {
        setSheetLoading(true);
        try {
            const grid = await fetchSheetGrid();
            setSheetHeaders(grid.headers.length ? grid.headers : ['S. No.']);
            setSheetRows(grid.rows);
            setSheetLastSync(grid.updatedAt);
            setSheetDirty(false);
            setSheetHistory([]);
            setSheetFuture([]);
            setSelectedSheetCell({ row: 0, col: 0 });
            setSheetSelection({ type: 'cell', row: 0, col: 0 });
        } catch (error) {
            showToast(`Google Cloud load failed: ${error.message}`, 'error');
        } finally {
            setSheetLoading(false);
        }
    };

    useEffect(() => {
        if (activeTab === 'sheet-editor' && sheetHeaders.length === 0 && !sheetLoading) {
            const timer = setTimeout(() => {
                loadSheetEditor();
            }, 0);
            return () => clearTimeout(timer);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [activeTab]);

    const updateSheetHeader = (colIndex, value) => {
        rememberSheetState();
        setSheetHeaders(prev => prev.map((header, idx) => idx === colIndex ? value : header));
        markSheetChanged();
    };

    const updateSheetCellLive = (rowIndex, colIndex, value) => {
        setSheetRows(prev => prev.map((row, rIdx) => {
            if (rIdx !== rowIndex) return row;
            const nextRow = [...row];
            while (nextRow.length < sheetHeaders.length) nextRow.push('');
            nextRow[colIndex] = value;
            return nextRow;
        }));
        markSheetChanged();
    };

    const selectSheetCell = (rowIndex, colIndex) => {
        setSelectedSheetCell({ row: rowIndex, col: colIndex });
        setSheetSelection({ type: 'cell', row: rowIndex, col: colIndex });
    };

    const selectSheetRow = (rowIndex) => {
        setSelectedSheetCell({ row: rowIndex, col: selectedSheetCell.col });
        setSheetSelection({ type: 'row', row: rowIndex });
    };

    const selectSheetColumn = (colIndex) => {
        setSelectedSheetCell({ row: selectedSheetCell.row, col: colIndex });
        setSheetSelection({ type: 'column', col: colIndex });
    };

    const selectVisibleSheet = () => {
        const firstVisible = visibleSheetColumns[0]?.index || 0;
        setSelectedSheetCell({ row: 0, col: firstVisible });
        setSheetSelection({ type: 'sheet' });
    };

    const addSheetRow = (afterIndex = sheetRows.length - 1, position = 'after') => {
        rememberSheetState();
        const insertAt = position === 'before'
            ? Math.max(0, Math.min(afterIndex, sheetRows.length))
            : Math.max(0, Math.min(afterIndex + 1, sheetRows.length));
        setSheetRows(prev => [
            ...prev.slice(0, insertAt),
            Array(sheetHeaders.length).fill(''),
            ...prev.slice(insertAt)
        ]);
        selectSheetCell(insertAt, selectedSheetCell.col || 0);
        markSheetChanged();
    };

    const deleteSheetRow = (rowIndex) => {
        rememberSheetState();
        setSheetRows(prev => prev.filter((_, idx) => idx !== rowIndex));
        const nextRow = Math.max(0, Math.min(rowIndex, sheetRows.length - 2));
        selectSheetCell(nextRow, selectedSheetCell.col);
        markSheetChanged();
    };

    const addSheetColumn = (afterIndex = sheetHeaders.length - 1, position = 'after') => {
        rememberSheetState();
        const insertAt = position === 'before'
            ? Math.max(0, Math.min(afterIndex, sheetHeaders.length))
            : Math.max(0, Math.min(afterIndex + 1, sheetHeaders.length));
        const name = `New Column ${sheetHeaders.length + 1}`;
        setSheetHeaders(prev => [...prev.slice(0, insertAt), name, ...prev.slice(insertAt)]);
        setSheetRows(prev => prev.map(row => [...row.slice(0, insertAt), '', ...row.slice(insertAt)]));
        selectSheetCell(selectedSheetCell.row || 0, insertAt);
        markSheetChanged();
    };

    const deleteSheetColumn = (colIndex) => {
        if (sheetHeaders.length <= 1) {
            showToast('At least one column is required.', 'warning');
            return;
        }
        rememberSheetState();
        setSheetHeaders(prev => prev.filter((_, idx) => idx !== colIndex));
        setSheetRows(prev => prev.map(row => row.filter((_, idx) => idx !== colIndex)));
        selectSheetCell(selectedSheetCell.row, Math.max(0, Math.min(colIndex, sheetHeaders.length - 2)));
        markSheetChanged();
    };

    const getSelectionColumns = () => {
        if (sheetSelection.type === 'column') return [sheetSelection.col];
        if (sheetSelection.type === 'row' || sheetSelection.type === 'sheet') return visibleSheetColumns.map(column => column.index);
        return [selectedSheetCell.col];
    };

    const getSelectionRows = () => {
        if (sheetSelection.type === 'row') return [sheetSelection.row];
        if (sheetSelection.type === 'column' || sheetSelection.type === 'sheet') return sheetRows.map((_, index) => index);
        return [selectedSheetCell.row];
    };

    const clearSheetSelection = () => {
        rememberSheetState();
        const rowsToClear = getSelectionRows();
        const colsToClear = getSelectionColumns();
        setSheetRows(prev => prev.map((row, rowIndex) => {
            if (!rowsToClear.includes(rowIndex)) return row;
            const nextRow = [...row];
            while (nextRow.length < sheetHeaders.length) nextRow.push('');
            colsToClear.forEach(colIndex => {
                nextRow[colIndex] = '';
            });
            return nextRow;
        }));
        markSheetChanged();
    };

    const deleteSheetSelection = () => {
        if (sheetSelection.type === 'row') {
            deleteSheetRow(sheetSelection.row);
            return;
        }
        if (sheetSelection.type === 'column') {
            deleteSheetColumn(sheetSelection.col);
            return;
        }
        clearSheetSelection();
    };

    const copySheetSelection = async () => {
        const rowsToCopy = getSelectionRows();
        const colsToCopy = getSelectionColumns();
        const lines = rowsToCopy.map(rowIndex => colsToCopy.map(colIndex => sheetRows[rowIndex]?.[colIndex] || '').join('\t'));
        const text = lines.join('\n');
        try {
            await navigator.clipboard.writeText(text);
        } catch {
            const textarea = document.createElement('textarea');
            textarea.value = text;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';
            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            textarea.remove();
        }
    };

    // Cut: Copy + Clear
    const cutSheetSelection = async () => {
        const rowsToCopy = getSelectionRows();
        const colsToCopy = getSelectionColumns();
        const cutData = rowsToCopy.map(r => colsToCopy.map(c => sheetRows[r]?.[c] || ''));
        setCutBuffer({ rows: cutData, selection: { ...sheetSelection }, selectedCell: { ...selectedSheetCell } });
        await copySheetSelection();
        clearSheetSelection();
    };
    const pasteCutBuffer = () => {
        if (!cutBuffer) return; rememberSheetState();
        const tR = selectedSheetCell.row, tC = selectedSheetCell.col;
        setSheetRows(prev => {
            const n = prev.map(row => [...row]);
            while (n.length < tR + cutBuffer.rows.length) n.push(Array(sheetHeaders.length).fill(''));
            cutBuffer.rows.forEach((cr, ro) => cr.forEach((cell, co) => {
                const ti = tR + ro, tj = tC + co;
                if (ti < n.length) { while (n[ti].length <= tj) n[ti].push(''); n[ti][tj] = cell; }
            }));
            return n;
        });
        setCutBuffer(null); markSheetChanged();
    };

    // Find & Replace
    const runFindReplace = (query, mc) => {
        if (!query) { setFindMatches([]); setFindMatchIndex(-1); return; }
        const q = mc ? query : query.toLowerCase(); const m = [];
        sheetRows.forEach((row, ri) => row.forEach((cell, ci) => {
            const v = mc ? String(cell || '') : String(cell || '').toLowerCase();
            if (v.includes(q)) m.push({ row: ri, col: ci });
        }));
        setFindMatches(m); setFindMatchIndex(m.length > 0 ? 0 : -1);
        if (m.length > 0) selectSheetCell(m[0].row, m[0].col);
    };
    const findNext = () => { if (!findMatches.length) return; const n = (findMatchIndex + 1) % findMatches.length; setFindMatchIndex(n); selectSheetCell(findMatches[n].row, findMatches[n].col); };
    const findPrev = () => { if (!findMatches.length) return; const p = (findMatchIndex - 1 + findMatches.length) % findMatches.length; setFindMatchIndex(p); selectSheetCell(findMatches[p].row, findMatches[p].col); };
    const replaceCurrent = () => {
        if (findMatchIndex < 0 || findMatchIndex >= findMatches.length) return; rememberSheetState();
        const { row, col } = findMatches[findMatchIndex];
        setSheetRows(prev => prev.map((r, ri) => { if (ri !== row) return r; const n = [...r]; while (n.length <= col) n.push('');
            const src = String(n[col]); if (findMatchCase) { n[col] = src.split(findQuery).join(replaceQuery); } else { n[col] = src.toLowerCase().split(findQuery.toLowerCase()).join(replaceQuery); }
            return n; }));
        markSheetChanged(); runFindReplace(findQuery, findMatchCase);
    };
    const replaceAllMatches = () => {
        if (!findQuery) return; rememberSheetState(); let c = 0;
        setSheetRows(prev => prev.map(row => row.map(cell => {
            const src = String(cell || ''); const v = findMatchCase ? src : src.toLowerCase(); const q = findMatchCase ? findQuery : findQuery.toLowerCase();
            if (v.includes(q)) { c++; return findMatchCase ? src.split(findQuery).join(replaceQuery) : src.toLowerCase().split(q).join(replaceQuery); } return cell; })));
        markSheetChanged(); runFindReplace(findQuery, findMatchCase); if (c > 0) showToast('Replaced ' + c + ' occurrence(s)', 'success');
    };

    const isSheetCellSelected = (rowIndex, colIndex) => {
        if (sheetSelection.type === 'sheet') return visibleSheetColumns.some(column => column.index === colIndex);
        if (sheetSelection.type === 'row') return sheetSelection.row === rowIndex;
        if (sheetSelection.type === 'column') return sheetSelection.col === colIndex;
        return sheetSelection.row === rowIndex && sheetSelection.col === colIndex;
    };

    const isSheetColumnSelected = (colIndex) => sheetSelection.type === 'column' && sheetSelection.col === colIndex;

    const isSheetRowSelected = (rowIndex) => sheetSelection.type === 'row' && sheetSelection.row === rowIndex;

    const getSheetSelectionLabel = () => {
        if (sheetSelection.type === 'sheet') return 'All';
        if (sheetSelection.type === 'row') return `Row ${sheetSelection.row + 2}`;
        if (sheetSelection.type === 'column') return `Column ${getColumnLabel(sheetSelection.col)}`;
        return `${getColumnLabel(selectedSheetCell.col)}${selectedSheetCell.row + 2}`;
    };

    const handleSheetPaste = (event, rowIndex, colIndex) => {
        const pasted = event.clipboardData?.getData('text/plain') || '';
        if (!pasted.includes('\t') && !pasted.includes('\n')) return;
        event.preventDefault();
        rememberSheetState();
        const matrix = pasted
            .replace(/\r/g, '')
            .split('\n')
            .filter((line, idx, lines) => line !== '' || idx < lines.length - 1)
            .map(line => line.split('\t'));

        setSheetRows(prev => {
            const next = prev.map(row => [...row]);
            const neededRows = rowIndex + matrix.length;
            while (next.length < neededRows) next.push(Array(sheetHeaders.length).fill(''));
            const neededCols = colIndex + Math.max(...matrix.map(row => row.length));
            if (neededCols > sheetHeaders.length) {
                const extra = neededCols - sheetHeaders.length;
                setSheetHeaders(headers => [
                    ...headers,
                    ...Array.from({ length: extra }, (_, idx) => `New Column ${headers.length + idx + 1}`)
                ]);
                next.forEach(row => {
                    while (row.length < neededCols) row.push('');
                });
            }
            matrix.forEach((pasteRow, rOffset) => {
                pasteRow.forEach((cell, cOffset) => {
                    next[rowIndex + rOffset][colIndex + cOffset] = cell;
                });
            });
            return next;
        });
        markSheetChanged();
    };

    const handleSheetKeyDown = (event) => {
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
            event.preventDefault();
            undoSheetChange();
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
            event.preventDefault();
            redoSheetChange();
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
            event.preventDefault();
            selectVisibleSheet();
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'x') {
            event.preventDefault(); cutSheetSelection();
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'h') {
            event.preventDefault(); setFindReplaceOpen(prev => !prev);
        }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
            event.preventDefault(); setFindReplaceOpen(true);
        }
        if (event.key === 'Escape') {
            if (contextMenu) { closeContextMenu(); return; }
            if (findReplaceOpen) { setFindReplaceOpen(false); return; }
        }
        if (event.key === 'Delete' && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
            event.preventDefault(); clearSheetSelection();
        }
    };

    const exportSheetCsv = () => {
        const escapeCsv = (value) => {
            const text = String(value ?? '');
            return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
        };
        const csv = [sheetHeaders, ...sheetRows].map(row => row.map(escapeCsv).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `hoardings-master-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
    };

    const getColumnLabel = (index) => {
        let label = '';
        let num = index + 1;
        while (num > 0) {
            const mod = (num - 1) % 26;
            label = String.fromCharCode(65 + mod) + label;
            num = Math.floor((num - mod) / 26);
        }
        return label;
    };

    const isPrimarySiteColumn = (header = '') => String(header).toLowerCase().replace(/[^a-z0-9]/g, '') === 'localitysitelocation';

    const handleSaveSheetGrid = async () => {
        if (!sheetHeaders.length) return;
        setSheetSaving(true);
        try {
            await saveSheetGrid({ headers: sheetHeaders, rows: sheetRows });
            window.dispatchEvent(new CustomEvent('hoardings:sync-requested', { detail: { action: 'saveSheetGrid' } }));
            await new Promise(resolve => setTimeout(resolve, 2500));
            const [grid, freshData] = await Promise.all([fetchSheetGrid(), fetchHoardings()]);
            setSheetHeaders(grid.headers);
            setSheetRows(grid.rows);
            setSheetLastSync(grid.updatedAt);
            setSheetDirty(false);
            setSheetHistory([]);
            setSheetFuture([]);
            if (freshData && freshData.length > 0) {
                setHoardings(freshData);
                localStorage.setItem('hoardings_cache', JSON.stringify(freshData));
            }
            showToast('Saved to Google Cloud. Website data refreshed.', 'success');
        } catch (error) {
            showToast(`Google Cloud save failed: ${error.message}`, 'error');
        } finally {
            setSheetSaving(false);
        }
    };

    // Column Resize
    const handleColResizeStart = (e, ci) => {
        e.preventDefault(); e.stopPropagation(); const sx = e.clientX, sw = colWidths[ci] || 150;
        document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none';
        const mv = me => setColWidths(p => ({ ...p, [ci]: Math.max(60, sw + me.clientX - sx) }));
        const up = () => { document.body.style.cursor=''; document.body.style.userSelect=''; document.removeEventListener('mousemove',mv); document.removeEventListener('mouseup',up); };
        document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    };
    const handleRowResizeStart = (e, ri) => {
        e.preventDefault(); e.stopPropagation(); const sy = e.clientY, sh = rowHeights[ri] || 32;
        document.body.style.cursor = 'row-resize'; document.body.style.userSelect = 'none';
        const mv = me => setRowHeights(p => ({ ...p, [ri]: Math.max(24, sh + me.clientY - sy) }));
        const up = () => { document.body.style.cursor=''; document.body.style.userSelect=''; document.removeEventListener('mousemove',mv); document.removeEventListener('mouseup',up); };
        document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
    };

    // Context Menu
    const handleContextMenu = (e, ri, ci) => { e.preventDefault(); e.stopPropagation(); selectSheetCell(ri, ci); setContextMenu({ x: e.clientX, y: e.clientY, row: ri, col: ci }); };
    const closeContextMenu = () => setContextMenu(null);
    useEffect(() => { if (!contextMenu) return; const h = () => closeContextMenu(); document.addEventListener('click',h); document.addEventListener('scroll',h,true);
        return () => { document.removeEventListener('click',h); document.removeEventListener('scroll',h,true); }; }, [contextMenu]);

    // Sort & Filter
    const toggleSort = ci => setSortConfig(p => p&&p.col===ci ? (p.direction==='asc'?{col:ci,direction:'desc'}:null) : {col:ci,direction:'asc'});
    const applyFilter = (ci,v) => { setFilterConfig(p => { const n={...p}; if(!v||v==='__ALL__')delete n[ci];else n[ci]=v; return n; }); setFilterDropdownCol(null); };
    const getFilterValues = ci => { const vals=new Set(); sheetRows.forEach(r=>{const v=String(r[ci]||'').trim();if(v)vals.add(v);}); return ['__ALL__',...Array.from(vals).sort()]; };

    const normalizedSheetSearch = sheetSearch.trim().toLowerCase();
    const processedSheetRows = useMemo(() => {
        let res = sheetRows.map((row, index) => ({ row, index }));
        Object.entries(filterConfig).forEach(([ci, fv]) => { res = res.filter(({ row }) => String(row[Number(ci)] || '').trim() === fv); });
        if (normalizedSheetSearch) res = res.filter(({ row }) => row.some(cell => String(cell || '').toLowerCase().includes(normalizedSheetSearch)));
        if (sortConfig) { const { col, direction } = sortConfig; res.sort((a, b) => { const aV = String(a.row[col] || ''), bV = String(b.row[col] || ''); const aN = parseFloat(aV.replace(/[^\d.-]/g, '')), bN = parseFloat(bV.replace(/[^\d.-]/g, '')); if (!isNaN(aN) && !isNaN(bN)) return direction === 'asc' ? aN - bN : bN - aN; return direction === 'asc' ? aV.localeCompare(bV) : bV.localeCompare(aV); }); }
        return res;
    }, [sheetRows, filterConfig, normalizedSheetSearch, sortConfig]);
    const visibleSheetRows = processedSheetRows;
    const visibleSheetColumns = sheetHeaders
        .map((header, index) => ({ header, index, label: getColumnLabel(index), isSite: isPrimarySiteColumn(header) }))
        .filter(column => !HIDDEN_SHEET_COLUMN_LETTERS.has(column.label) && !isInternalHeader(column.header, column.index));
    const hiddenSheetColumnCount = sheetHeaders.length - visibleSheetColumns.length;
    const selectedSheetValue = sheetRows[selectedSheetCell.row]?.[selectedSheetCell.col] || '';
    const selectedSheetAddress = getSheetSelectionLabel();

    return (
        <div className={`admin-dashboard ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
            <ImageLightbox
                imageUrl={previewHoarding ? getImageUrl(previewHoarding) : ''}
                alt={previewHoarding?.["Location "]}
                onClose={() => setPreviewHoarding(null)}
                onDownload={previewHoarding ? () => downloadHoardingImage(previewHoarding) : null}
            />
            {isLoading && (
                <div className="loading-overlay">
                    <div className="loading-card">
                        <div className="spinner"></div>
                        <div className="loading-text">
                            <h3>Syncing Data Pipeline</h3>
                            <p>Uploading and processing your file...</p>
                        </div>
                    </div>
                </div>
            )}

            {isExcelImportOpen && (
                <div className="modal-overlay">
                    <div className="modal-card excel-preview-modal">
                        <div className="modal-header">
                            <h3>Excel Import Preview</h3>
                            <button onClick={() => setIsExcelImportOpen(false)}><X size={20} /></button>
                        </div>
                        <div className="modal-body excel-preview-body">
                            <div className="excel-preview-title">
                                <div>
                                    <strong>{excelImportPreview?.fileName || 'Excel file'}</strong>
                                    <span className={`excel-preview-status ${String(excelImportPreview?.status || '').toLowerCase()}`}>
                                        {excelImportPreview?.status || 'PROCESSING'}
                                    </span>
                                </div>
                                <p>Upload is only a dry run. Google Cloud will change after approval.</p>
                            </div>

                            {!excelImportPreview?.summary ? (
                                <div className="excel-preview-loading">
                                    <div className="spinner"></div>
                                    <span>Checking headers, duplicates, missing fields, and lat/long...</span>
                                </div>
                            ) : (
                                <>
                                    <div className="excel-preview-stats">
                                        <div><strong>{excelImportPreview.summary.totalRows || 0}</strong><span>Total Rows</span></div>
                                        <div><strong>{excelImportPreview.summary.newRows || 0}</strong><span>New Rows</span></div>
                                        <div><strong>{excelImportPreview.summary.updatedRows || 0}</strong><span>Updated Rows</span></div>
                                        <div><strong>{excelImportPreview.summary.skippedRows || 0}</strong><span>Skipped</span></div>
                                        <div><strong>{excelImportPreview.summary.duplicateSites?.length || 0}</strong><span>Duplicates</span></div>
                                        <div><strong>{excelImportPreview.summary.invalidLatLong?.length || 0}</strong><span>Invalid Lat/Long</span></div>
                                    </div>

                                    <div className="excel-preview-grid">
                                        <section>
                                            <h4>Header Mapping</h4>
                                            {excelImportPreview.summary.mappedHeaders?.length ? (
                                                <ul>
                                                    {excelImportPreview.summary.mappedHeaders.slice(0, 10).map((item, idx) => (
                                                        <li key={idx}>{item.incomingHeader} mapped to {item.targetHeader}</li>
                                                    ))}
                                                </ul>
                                            ) : <p>No unusual header mapping needed.</p>}
                                        </section>
                                        <section>
                                            <h4>Unknown Headers</h4>
                                            {excelImportPreview.summary.unknownHeaders?.length ? (
                                                <ul>
                                                    {excelImportPreview.summary.unknownHeaders.slice(0, 12).map((header, idx) => <li key={idx}>{header}</li>)}
                                                </ul>
                                            ) : <p>None.</p>}
                                        </section>
                                        <section>
                                            <h4>Missing Required Fields</h4>
                                            {excelImportPreview.summary.missingRequired?.length ? (
                                                <ul>
                                                    {excelImportPreview.summary.missingRequired.slice(0, 8).map((item, idx) => (
                                                        <li key={idx}>Row {item.row}: {(item.fields || []).join(', ')}</li>
                                                    ))}
                                                </ul>
                                            ) : <p>None.</p>}
                                        </section>
                                        <section>
                                            <h4>Invalid / Duplicate Rows</h4>
                                            {(excelImportPreview.summary.invalidLatLong?.length || excelImportPreview.summary.duplicateSites?.length) ? (
                                                <ul>
                                                    {excelImportPreview.summary.invalidLatLong?.slice(0, 5).map((item, idx) => <li key={`lat-${idx}`}>Row {item.row}: invalid lat/long</li>)}
                                                    {excelImportPreview.summary.duplicateSites?.slice(0, 5).map((item, idx) => <li key={`dup-${idx}`}>Row {item.row}: duplicate of row {item.duplicateOfRow}</li>)}
                                                </ul>
                                            ) : <p>None.</p>}
                                        </section>
                                    </div>

                                    {excelImportPreview.summary.blockingErrors?.length > 0 && (
                                        <div className="excel-preview-warning">
                                            {excelImportPreview.summary.blockingErrors.join(' ')}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                        <div className="modal-footer">
                            <button className="btn-secondary" onClick={() => setIsExcelImportOpen(false)}>Cancel</button>
                            <button
                                className="btn-primary-admin"
                                onClick={approveExcelImport}
                                disabled={!excelImportPreview?.summary || isExcelApproving || excelImportPreview?.status === 'FAILED' || excelImportPreview?.status === 'IMPORTED'}
                            >
                                <CheckCircle size={18} /> {isExcelApproving ? 'Importing...' : excelImportPreview?.status === 'IMPORTED' ? 'Imported' : 'Approve Import'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Settings Modal */}
            <AdminSettingsModal
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                handleCheckForUpdates={handleCheckForUpdates}
                updateCheckStatus={updateCheckStatus}
                handleClearAppCache={handleClearAppCache}
                isClearingCache={isClearingCache}
                staffApkDownloadUrl={staffApkDownloadUrl}
            />

            {/* Add/Edit Asset Modal */}
            {(isAddModalOpen || isEditModalOpen) && (
                <div className="modal-overlay">
                    <div className="modal-card crud-modal">
                        <div className="modal-header">
                            <h3>{isAddModalOpen ? '➕ Add New Media Asset' : '✏️ Edit Asset Details'}</h3>
                            <button onClick={() => { setIsAddModalOpen(false); setIsEditModalOpen(false); setSelectedAssetFile(null); }}><X size={20} /></button>
                        </div>
                        <form onSubmit={isAddModalOpen ? handleAddAsset : handleEditAsset}>
                            <div className="modal-body crud-form">
                                <div className="form-row three-cols">
                                    <div className="form-group span-two">
                                        <label>Site Name / Landmark</label>
                                        <input 
                                            value={formData["Location "] ?? formData.Location ?? formData["Locality Site Location"] ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                "Location ": e.target.value, 
                                                Location: e.target.value, 
                                                "Locality Site Location": e.target.value
                                            })}
                                            placeholder="e.g. Maruti True Value / Clock Tower (Optional)"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>City*</label>
                                        <input 
                                            required 
                                            value={formData.City ?? formData.city ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                City: e.target.value, 
                                                city: e.target.value
                                            })}
                                            placeholder="e.g. Meerut"
                                        />
                                    </div>
                                </div>
                                <div className="form-row three-cols">
                                    <div className="form-group">
                                        <label>Locality / Area</label>
                                        <input 
                                            value={formData.Locality ?? formData.Area ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                Locality: e.target.value, 
                                                Area: e.target.value
                                            })}
                                            placeholder="e.g. Partapur / Begum Bridge"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Facing / Traffic View*</label>
                                        <input 
                                            value={formData.Facing ?? formData["Traffic View"] ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                Facing: e.target.value,
                                                "Traffic View": e.target.value
                                            })}
                                            placeholder="e.g. Modipuram / Delhi Road"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Media Format</label>
                                        <select 
                                            value={formData["Media Format (Front Lit / Back Lit / Non Lit)"] ?? formData["Media Format"] ?? formData["Media Type"] ?? formData.Media ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                "Media Format (Front Lit / Back Lit / Non Lit)": e.target.value,
                                                "Media Format": e.target.value,
                                                "Media Type": e.target.value,
                                                Media: e.target.value
                                            })}
                                        >
                                            <option value="">Select Format</option>
                                            <option value="Front Lit">Front Lit</option>
                                            <option value="Back Lit">Back Lit</option>
                                            <option value="Non Lit">Non Lit</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="form-row three-cols">
                                    <div className="form-group">
                                        <label>Traffic From</label>
                                        <input 
                                            value={formData["Traffic From"] ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                "Traffic From": e.target.value
                                            })}
                                            placeholder="e.g. Delhi"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Traffic To</label>
                                        <input 
                                            value={formData["Traffic To"] ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                "Traffic To": e.target.value
                                            })}
                                            placeholder="e.g. Dehradun / Modipuram"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Size (Dimensions)</label>
                                        <input 
                                            value={formData["Size (Large/Medium/Small)"] ?? formData["Size (Large/ Medium/ Small)"] ?? formData.Size ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                "Size (Large/Medium/Small)": e.target.value,
                                                "Size (Large/ Medium/ Small)": e.target.value,
                                                Size: e.target.value
                                            })}
                                            placeholder="e.g. 40x10 ft"
                                        />
                                    </div>
                                </div>
                                <div className="form-row three-cols">
                                    <div className="form-group">
                                        <label>Monthly Cost / Commercials (INR)</label>
                                        <input 
                                            type="number"
                                            value={formData["Avg Monthly Cost (INR)"] ?? formData["Rental Per Month"] ?? formData["Avg. monthly Cost"] ?? formData.Price ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                "Avg Monthly Cost (INR)": e.target.value,
                                                "Rental Per Month": e.target.value,
                                                "Avg. monthly Cost": e.target.value,
                                                Price: e.target.value
                                            })}
                                            placeholder="e.g. 60000"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Latitude*</label>
                                        <input 
                                            required
                                            value={formData.Latitude ?? ''} 
                                            onChange={e => setFormData({...formData, Latitude: e.target.value})}
                                            placeholder="e.g. 28.9981"
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label>Longitude*</label>
                                        <input 
                                            required
                                            value={formData.Longitude ?? ''} 
                                            onChange={e => setFormData({...formData, Longitude: e.target.value})}
                                            placeholder="e.g. 77.7058"
                                        />
                                    </div>
                                </div>

                                <div className="form-row">
                                    <div className="form-group full-width">
                                        <label>🏛️ Visual Landmarks & Physical Structure</label>
                                        <input 
                                            value={formData.Visual_Landmarks ?? formData["Visual Landmarks"] ?? formData.Structure_Notes ?? ''} 
                                            onChange={e => setFormData({
                                                ...formData, 
                                                Visual_Landmarks: e.target.value,
                                                "Visual Landmarks": e.target.value,
                                                Structure_Notes: e.target.value
                                            })}
                                            placeholder="e.g. Central median unipole under elevated metro track pillars / Curbside pole alongside flyover ramp retaining wall"
                                        />
                                    </div>
                                </div>

                                <div style={{ 
                                    background: 'rgba(108, 93, 211, 0.06)', 
                                    padding: '16px', 
                                    borderRadius: '14px',
                                    border: '1px solid rgba(108, 93, 211, 0.2)',
                                    marginBottom: '20px'
                                }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
                                        <div>
                                            <div style={{ fontWeight: 700, fontSize: '13px', color: '#4338ca', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <Calendar size={15} /> Multi-Slot Date Booking & Schedules
                                            </div>
                                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                                                Manage non-overlapping client campaigns & conflict prevention
                                            </div>
                                        </div>
                                        {selectedHoarding && (
                                            <button 
                                                type="button"
                                                onClick={() => {
                                                    const target = selectedHoarding;
                                                    setIsEditModalOpen(false);
                                                    handleStatusClick(target);
                                                }}
                                                style={{
                                                    background: 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                                                    color: '#fff',
                                                    border: 'none',
                                                    padding: '7px 14px',
                                                    borderRadius: '8px',
                                                    fontSize: '11px',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    boxShadow: '0 2px 6px rgba(99, 102, 241, 0.3)'
                                                }}
                                            >
                                                ⚡ Open Multi-Slot Scheduler
                                            </button>
                                        )}
                                    </div>

                                    <div className="form-row three-cols booking-section animate-in" style={{ padding: 0, margin: 0, border: 'none', background: 'transparent' }}>
                                        <div className="form-group">
                                            <label>STATUS</label>
                                        <select 
                                            value={(formData.STATUS === 'Booked' || formData.STATUS === 'Occupied') ? 'Booked' : 'Available'} 
                                            onChange={e => setFormData({...formData, STATUS: e.target.value})}
                                            style={{ borderColor: (formData.STATUS === 'Booked' || formData.STATUS === 'Occupied') ? '#f87171' : '#4ade80' }}
                                        >
                                            <option value="Available">Available</option>
                                            <option value="Booked">Booked</option>
                                        </select>
                                    </div>
                                    
                                    {(formData.STATUS === 'Booked' || formData.STATUS === 'Occupied') && (
                                        <>
                                            <div className="form-group">
                                                <label>Client Name (BookedBy)</label>
                                                <input 
                                                    value={formData.BookedBy || ''} 
                                                    onChange={e => setFormData({...formData, BookedBy: e.target.value})}
                                                    placeholder="e.g. Samsung India"
                                                    className="animate-in"
                                                />
                                            </div>
                                            <div className="form-group">
                                                <label>Booking Start Date</label>
                                                <input 
                                                    type="date"
                                                    value={formData.BookingStart || ''} 
                                                    onChange={e => setFormData({...formData, BookingStart: e.target.value})}
                                                    className="animate-in"
                                                />
                                            </div>
                                            <div className="form-group">
                                                <label>Booking End Date</label>
                                                <input 
                                                    type="date"
                                                    value={formData.BookingEnd || ''} 
                                                    onChange={e => setFormData({...formData, BookingEnd: e.target.value})}
                                                    className="animate-in"
                                                />
                                            </div>
                                            {(() => {
                                                if (!selectedHoarding || !formData.BookingStart || !formData.BookingEnd) return null;
                                                const siteSlots = getSiteBookingSlots(selectedHoarding);
                                                const editConflict = checkBookingConflict(siteSlots, formData.BookingStart, formData.BookingEnd);
                                                if (!editConflict.conflict) return null;

                                                return (
                                                    <div style={{
                                                        gridColumn: '1 / -1',
                                                        padding: '12px 14px',
                                                        background: '#fffbeb',
                                                        border: '1.5px solid #f59e0b',
                                                        borderRadius: '10px',
                                                        marginTop: '8px',
                                                        marginBottom: '4px'
                                                    }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#b45309', fontWeight: 700, fontSize: '0.84rem' }}>
                                                            <AlertTriangle size={16} />
                                                            <span>Date Collision Detected: {editConflict.reason}</span>
                                                        </div>
                                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginTop: '8px' }}>
                                                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, color: '#92400e' }}>
                                                                <input 
                                                                    type="checkbox"
                                                                    checked={Boolean(formData.isOverride)}
                                                                    onChange={(e) => setFormData({ ...formData, isOverride: e.target.checked, overrideMode: formData.overrideMode || 'trim' })}
                                                                    style={{ accentColor: '#d97706', width: '15px', height: '15px' }}
                                                                />
                                                                <span>⚡ Allow Override Booking</span>
                                                            </label>
                                                            {formData.isOverride && (
                                                                <select
                                                                    value={formData.overrideMode || 'trim'}
                                                                    onChange={(e) => setFormData({ ...formData, overrideMode: e.target.value })}
                                                                    style={{
                                                                        padding: '3px 8px',
                                                                        borderRadius: '6px',
                                                                        border: '1px solid #d97706',
                                                                        background: '#ffffff',
                                                                        color: '#92400e',
                                                                        fontSize: '0.8rem',
                                                                        fontWeight: 700,
                                                                        outline: 'none'
                                                                    }}
                                                                >
                                                                    <option value="trim">✂️ Smart Trim (Adjust Dates)</option>
                                                                    <option value="replace">🔄 Complete Replace (Cancel Existing)</option>
                                                                    <option value="force">⚠️ Force Overlap</option>
                                                                </select>
                                                            )}
                                                        </div>
                                                        {formData.isOverride && (
                                                            <div style={{ marginTop: '8px' }}>
                                                                <input 
                                                                    type="text"
                                                                    placeholder="Reason for override (e.g. VIP client, early exit)..."
                                                                    value={formData.overrideReason || ''}
                                                                    onChange={(e) => setFormData({ ...formData, overrideReason: e.target.value })}
                                                                    style={{
                                                                        width: '100%',
                                                                        padding: '6px 10px',
                                                                        borderRadius: '6px',
                                                                        border: '1px solid #cbd5e1',
                                                                        fontSize: '0.8rem',
                                                                        background: '#ffffff'
                                                                    }}
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })()}
                                        </>
                                    )}
                                    </div>
                                </div>

                                <div className="form-row">
                                    <div className="form-group full-width">
                                        <label>Site Photo / Image (Optional)</label>
                                        <div 
                                            className={`file-drop-zone ${selectedAssetFile ? 'has-file' : ''}`}
                                            onClick={() => document.getElementById('asset-file-input').click()}
                                        >
                                            {selectedAssetFile ? (
                                                <div className="selected-file-preview animate-in">
                                                    <div className="preview-image-wrapper">
                                                        <img src={URL.createObjectURL(selectedAssetFile)} alt="Preview" />
                                                        <div className="upload-badge"><UploadCloud size={14} /> NEW</div>
                                                    </div>
                                                    <div className="file-info">
                                                        <span className="file-name">{selectedAssetFile.name}</span>
                                                        <span className="file-status">Selected & Ready to Sync</span>
                                                    </div>
                                                    <button 
                                                        type="button" 
                                                        className="remove-file-btn"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setSelectedAssetFile(null);
                                                            const input = document.getElementById('asset-file-input');
                                                            if (input) input.value = '';
                                                        }}
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div className="drop-zone-content">
                                                    <UploadCloud size={32} color="#6c5dd3" />
                                                    <p>Click to Upload or Drag Image</p>
                                                    <span className="helper-text">Select a photo for this media asset</span>
                                                    <button 
                                                        type="button" 
                                                        className="btn-select-file" 
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            document.getElementById('asset-file-input')?.click();
                                                        }}
                                                        style={{
                                                            marginTop: '10px',
                                                            padding: '8px 16px',
                                                            background: 'var(--primary-accent)',
                                                            color: 'white',
                                                            border: 'none',
                                                            borderRadius: '8px',
                                                            fontSize: '12px',
                                                            fontWeight: '700',
                                                            cursor: 'pointer'
                                                        }}
                                                    >Choose File / Image</button>
                                                </div>
                                            )}
                                            <input 
                                                id="asset-file-input"
                                                type="file" 
                                                accept="image/*"
                                                onChange={e => setSelectedAssetFile(e.target.files[0])}
                                                style={{ display: 'none' }}
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="modal-footer">
                                {isEditModalOpen && selectedHoarding && (
                                    <button
                                        type="button"
                                        className="btn-delete-asset"
                                        onClick={() => {
                                            const h = selectedHoarding;
                                            const siteTitle = h["Locality Site Location"] || h["Location "] || h.Location || h.site_name || (h.City ? `${h.City} Site` : "Hoarding Site");
                                            setIsEditModalOpen(false);
                                            setSelectedAssetFile(null);
                                            setDeleteTarget({
                                                site: h,
                                                name: siteTitle,
                                                city: h.City || h.city || '',
                                                locality: h.Locality || h.Area || '',
                                                facing: h.Facing || h["Traffic View"] || '',
                                                sl: h.SL || h['S. No.'] || '',
                                                id: h.UniqueID || h["Unique ID"] || h.ID || h._SiteID || ''
                                            });
                                        }}
                                        style={{
                                            marginRight: 'auto',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            padding: '10px 18px',
                                            background: '#fee2e2',
                                            border: '1px solid #fca5a5',
                                            borderRadius: '10px',
                                            color: '#dc2626',
                                            fontWeight: '700',
                                            fontSize: '0.86rem',
                                            cursor: 'pointer',
                                            transition: 'all 0.2s ease'
                                        }}
                                        title="Delete this site from inventory"
                                    >
                                        <Trash2 size={16} /> Delete Site
                                    </button>
                                )}
                                <button type="button" className="btn-secondary" onClick={() => { setIsAddModalOpen(false); setIsEditModalOpen(false); setSelectedAssetFile(null); }}>Cancel</button>
                                <button type="submit" className="btn-primary-admin">{isAddModalOpen ? 'Create Media Asset' : 'Save Changes'}</button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* 🗑️ Custom Premium Glassmorphic Delete Confirmation Modal */}
            {deleteTarget && (
                <div 
                    className="modal-overlay" 
                    style={{ zIndex: 99999 }}
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setDeleteTarget(null);
                    }}
                >
                    <div className="modal-card confirmation-modal animate-in" style={{ 
                        maxWidth: '460px',
                        background: '#1e293b',
                        border: '1px solid rgba(248, 113, 113, 0.3)',
                        borderRadius: '20px',
                        boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.7), 0 0 30px rgba(248, 113, 113, 0.15)',
                        overflow: 'hidden'
                    }}>
                        <div className="modal-header" style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.08)', padding: '20px 24px' }}>
                            <h3 style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#f87171', margin: 0, fontSize: '1.15rem' }}>
                                <Trash2 size={22} color="#f87171" /> Confirm Deletion
                            </h3>
                            <button type="button" onClick={() => setDeleteTarget(null)} style={{ color: '#94a3b8' }}><X size={20} /></button>
                        </div>
                        <div className="modal-body" style={{ padding: '24px' }}>
                            <p style={{ fontSize: '15px', lineHeight: '1.6', color: '#cbd5e1', margin: 0 }}>
                                Are you sure you want to permanently delete <strong style={{ color: '#ffffff', fontWeight: '700' }}>"{typeof deleteTarget === 'object' ? deleteTarget.name : deleteTarget}"</strong>?
                            </p>
                            {typeof deleteTarget === 'object' && (deleteTarget.city || deleteTarget.locality) && (
                                <div style={{ 
                                    marginTop: '12px', 
                                    display: 'inline-flex', 
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: '6px 14px', 
                                    background: 'rgba(255,255,255,0.06)', 
                                    borderRadius: '20px', 
                                    fontSize: '13px', 
                                    color: '#94a3b8' 
                                }}>
                                    📍 {deleteTarget.city} {deleteTarget.locality ? `• ${deleteTarget.locality}` : ''}
                                </div>
                            )}
                            <div className="warning-box" style={{ 
                                marginTop: '20px', 
                                padding: '14px 16px', 
                                background: 'rgba(239, 68, 68, 0.08)', 
                                border: '1px solid rgba(239, 68, 68, 0.25)',
                                borderLeft: '4px solid #ef4444',
                                borderRadius: '10px',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '12px',
                                fontSize: '13px',
                                color: '#fca5a5'
                            }}>
                                <AlertTriangle size={18} style={{ marginTop: '2px', flexShrink: 0, color: '#ef4444' }} />
                                <span>This operation is permanent. It will immediately remove the site from this dashboard and the live website.</span>
                            </div>
                        </div>
                        <div className="modal-footer" style={{ 
                            background: 'rgba(0,0,0,0.25)', 
                            padding: '16px 24px', 
                            display: 'flex', 
                            justifyContent: 'flex-end', 
                            gap: '12px',
                            borderTop: '1px solid rgba(255, 255, 255, 0.06)'
                        }}>
                            <button 
                                type="button" 
                                className="btn-secondary" 
                                style={{ 
                                    padding: '10px 20px',
                                    background: 'rgba(255,255,255,0.06)',
                                    color: '#cbd5e1',
                                    border: '1px solid rgba(255,255,255,0.1)',
                                    borderRadius: '8px',
                                    fontWeight: '600',
                                    cursor: 'pointer'
                                }} 
                                onClick={() => setDeleteTarget(null)}
                            >
                                No, Keep it
                            </button>
                            <button 
                                type="button" 
                                className="btn-primary-admin danger" 
                                style={{ 
                                    padding: '10px 24px', 
                                    background: '#dc2626', 
                                    color: 'white',
                                    fontWeight: '700',
                                    border: 'none',
                                    borderRadius: '8px',
                                    cursor: 'pointer',
                                    boxShadow: '0 2px 8px rgba(220, 38, 38, 0.25)'
                                }} 
                                onClick={() => {
                                    const target = deleteTarget;
                                    setDeleteTarget(null);
                                    if (target) handleDeleteAsset(target);
                                }}
                            >
                                Yes, Delete Site
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {bulkDeleteTarget && (
                <div className="modal-overlay">
                    <div className="modal-card confirmation-modal animate-in" style={{ maxWidth: '480px' }}>
                        <div className="modal-header">
                            <h3 style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <Trash2 size={22} color="#f87171" /> Bulk Delete
                            </h3>
                            <button onClick={() => {
                                setBulkDeleteTarget(null);
                                setBulkDeleteConfirmText('');
                            }}><X size={20} /></button>
                        </div>
                        <div className="modal-body" style={{ padding: '24px' }}>
                            <p style={{ fontSize: '15px', lineHeight: '1.5', color: '#808191' }}>
                                {bulkDeleteTarget.type === 'all' ? (
                                    <>You are deleting <strong style={{ color: '#fff' }}>all sites</strong> from Google Cloud.</>
                                ) : (
                                    <>You are deleting every site in <strong style={{ color: '#fff' }}>{bulkDeleteTarget.city}</strong>.</>
                                )}
                                {' '}This cannot be reversed.
                            </p>
                            <div className="warning-box" style={{
                                marginTop: '20px',
                                padding: '15px',
                                background: 'rgba(249, 115, 22, 0.08)',
                                border: '1px solid rgba(249, 115, 22, 0.2)',
                                borderLeft: '4px solid #f97316',
                                borderRadius: '8px',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '12px',
                                fontSize: '13px',
                                color: '#f97316'
                            }}>
                                <AlertTriangle size={18} style={{ marginTop: '2px', flexShrink: 0 }} />
                                <span>Website inventory will update after the Google Cloud deletion completes.</span>
                            </div>
                            {bulkDeleteTarget.type === 'all' && (
                                <div className="modal-input" style={{ marginTop: '20px' }}>
                                    <label>Type DELETE ALL (optional confirmation)</label>
                                    <input
                                        value={bulkDeleteConfirmText}
                                        onChange={(e) => setBulkDeleteConfirmText(e.target.value)}
                                        placeholder="DELETE ALL"
                                    />
                                </div>
                            )}
                        </div>
                        <div className="modal-footer" style={{ background: 'rgba(255,255,255,0.02)', padding: '16px 24px', justifyContent: 'flex-end', gap: '12px' }}>
                            <button type="button" className="btn-secondary" style={{ padding: '10px 20px' }} onClick={() => {
                                setBulkDeleteTarget(null);
                                setBulkDeleteConfirmText('');
                            }}>Cancel</button>
                            <button
                                type="button"
                                className="btn-primary-admin danger"
                                style={{
                                    padding: '10px 20px',
                                    background: '#f87171',
                                    color: 'white',
                                    fontWeight: '600',
                                    border: 'none',
                                    borderRadius: '8px',
                                    cursor: 'pointer'
                                }}
                                onClick={handleBulkDelete}
                            >
                                Delete Forever
                            </button>
                        </div>
                    </div>
                </div>
            )}


            {/* Mobile Menu Toggle */}
            <button className="mobile-admin-toggle" onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}>
                {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>

            {/* Side Navigation (QuickMart Style with HIRA Logo) */}
            <aside className={`admin-sidebar ${isMobileMenuOpen ? 'mobile-open' : ''}`}>
                <div className="sidebar-logo">
                    <div 
                        className="sidebar-logo-card"
                        onClick={() => {
                            if (isSidebarCollapsed) {
                                toggleSidebar();
                            } else {
                                setActiveTab('dashboard');
                            }
                        }}
                        title={isSidebarCollapsed ? "Expand navigation" : "HIRA Advertising"}
                    >
                        <img src={HIRA_LOGO} alt="HIRA Advertising" className="sidebar-logo-img" />
                    </div>
                    {/* Navigation Collapse / Close Toggle on left black sidebar */}
                    <button className="sidebar-collapse-toggle" onClick={toggleSidebar} title={isSidebarCollapsed ? 'Open navigation' : 'Close navigation'} aria-label={isSidebarCollapsed ? 'Open navigation' : 'Close navigation'}>
                        {isSidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
                    </button>
                </div>

                <div className="sidebar-nav-list">
                    <button className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => setActiveTab('dashboard')}>
                        <LayoutDashboard size={18} />
                        <span>Dashboard</span>
                    </button>
                    <button className={`nav-item ${activeTab === 'inventory' ? 'active' : ''}`} onClick={() => setActiveTab('inventory')}>
                        <Database size={18} />
                        <span>Inventory</span>
                    </button>
                    <button className={`nav-item ${activeTab === 'staff-review' ? 'active' : ''}`} onClick={() => setActiveTab('staff-review')}>
                        <Camera size={18} />
                        <span>Review</span>
                        {reviewQueue.length > 0 && <span className="badge-new badge-count">{reviewQueue.length}</span>}
                    </button>
                    <button className={`nav-item ${activeTab === 'clients' ? 'active' : ''}`} onClick={() => setActiveTab('clients')}>
                        <Users size={18} />
                        <span>Clients & Booking</span>
                        {expiringAlertsCount > 0 && (
                            <span 
                                className="badge-new badge-count" 
                                style={{ 
                                    background: '#f59e0b', 
                                    color: '#0f172a', 
                                    fontWeight: 800,
                                    fontSize: '0.72rem',
                                    padding: '1px 7px'
                                }}
                                title={`${expiringAlertsCount} hoardings expiring within 15 days`}
                            >
                                {expiringAlertsCount} Due
                            </span>
                        )}
                    </button>
                    <button className={`nav-item ${activeTab === 'daily-update' ? 'active' : ''}`} onClick={() => setActiveTab('daily-update')}>
                        <Clock size={18} />
                        <span>Daily Updates</span>
                    </button>

                    <button className={`nav-item ${activeTab === 'download-app' ? 'active' : ''}`} onClick={() => setActiveTab('download-app')} title="Download Official Heera Staff Camera Android APK">
                        <Smartphone size={18} />
                        <span>Download Staff App</span>
                    </button>

                    <button className="nav-item" onClick={() => setIsSettingsOpen(true)}>
                        <Settings size={18} />
                        <span>Settings</span>
                    </button>
                </div>

                <div className="sidebar-bottom">
                    <button className="nav-item logout-nav-item" onClick={handleLogout}>
                        <LogOut size={18} />
                        <span>Logout</span>
                    </button>
                </div>
            </aside>

            {/* Main Content Area */}
            <main className="admin-main-content">
                <header className="admin-top-bar">
                    <div className="top-bar-left">
                        {isSidebarCollapsed && (
                            <button className="sidebar-collapse-toggle-floating" onClick={toggleSidebar} title="Open navigation" aria-label="Open navigation">
                                <PanelLeftOpen size={18} />
                            </button>
                        )}
                        <button 
                            onClick={() => navigate('/')}
                            className="view-storefront-btn"
                            title="Open public website storefront"
                        >
                            <span>View storefront</span>
                            <div className="storefront-icon-box">
                                <ExternalLink size={12} />
                            </div>
                        </button>
                    </div>
                    <div className="top-bar-right">
                        {(activeTab === 'inventory' || activeTab === 'dashboard') && (
                            <div className="action-btns">
                                {fileProcessing && (
                                    <div className="file-processing-timer" role="status" aria-live="polite" title={`${fileProcessing.fileName}: ${fileProcessing.phase}`}>
                                        <Timer size={15} />
                                        <div className="file-processing-copy">
                                            <strong>{formatProcessingTime(processingSeconds)}</strong>
                                            {fileProcessing.type === 'ppt' ? (
                                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                    <Presentation size={14} /> {fileProcessing.phase}
                                                </span>
                                            ) : (
                                                <span>Excel: {fileProcessing.phase}</span>
                                            )}
                                        </div>
                                    </div>
                                )}
                                {missedPptSlides.length > 0 && (
                                    <button 
                                        className="btn-primary-admin" 
                                        style={{ background: '#ef4444', borderColor: '#ef4444', color: 'white', cursor: 'pointer', padding: '7px 14px', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '6px' }}
                                        onClick={handleResyncMissedSlides}
                                        disabled={Boolean(fileProcessing)}
                                        title="Re-upload missed photos directly to Google Cloud Server"
                                    >
                                        <RefreshCw size={15} />
                                        Re-Sync {missedPptSlides.length} Missed
                                    </button>
                                )}

                                <button 
                                    type="button"
                                    className="qm-btn-primary qm-btn-sm" 
                                    style={{ cursor: 'pointer', border: 'none' }} 
                                    title="Upload Sites Inventory via Excel, PPT, or Combined"
                                    disabled={Boolean(fileProcessing)}
                                    onClick={() => setIsHeaderUploadModalOpen(true)}
                                >
                                    <UploadCloud size={14} />
                                    <span>Upload Excel / PPT</span>
                                </button>
                            </div>
                        )}

                        {/* 📱 Direct Download Staff App Button (No Popup) */}
                        <a 
                            href={staffApkDownloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="topbar-icon-btn" 
                            title={`Direct Download Heera Staff Camera (Android APK v${APP_VERSION})`}
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '0 10px', width: 'auto', borderRadius: '10px', textDecoration: 'none' }}
                        >
                            <Download size={15} color="#10b981" />
                            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1e293b' }}>Download Staff App</span>
                        </a>

                        {/* 🔔 Notification Bell */}
                        <button className="topbar-icon-btn" title="Notifications">
                            <Bell size={20} />
                        </button>

                        {/* 👤 Admin Profile (QuickMart Illustrated Persona Style) */}
                        <div className="topbar-user-profile" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div className="topbar-user-avatar" style={{ 
                                width: '38px', 
                                height: '38px', 
                                borderRadius: '50%', 
                                overflow: 'hidden', 
                                background: '#fef3c7', 
                                display: 'flex', 
                                alignItems: 'center', 
                                justifyContent: 'center', 
                                flexShrink: 0,
                                border: '2px solid #ffffff',
                                boxShadow: '0 2px 6px rgba(0, 0, 0, 0.08)'
                            }}>
                                <img 
                                    src={krishnaAvatar} 
                                    alt="Hare Krishna" 
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                            </div>
                            <span className="topbar-user-name" style={{ 
                                fontSize: '0.92rem', 
                                fontWeight: 700, 
                                color: '#111827',
                                letterSpacing: '-0.01em'
                            }}>
                                Hare Krishna
                            </span>
                        </div>
                    </div>
                </header>

                {activeTab === 'dashboard' && (
                    <motion.div 
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                        className="dashboard-view qm-dashboard-view"
                    >
                        <div className="qm-main-container">
                            
                            {/* 🌟 Header Section */}
                            <motion.div 
                                initial={{ opacity: 0, y: -10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                                className="qm-header-section"
                            >
                                <div>
                                    <h2 className="qm-page-title">
                                        Dashboard
                                    </h2>
                                    <p className="qm-page-subtitle">
                                        Live snapshot of your Heera Advertising media network
                                    </p>
                                </div>
                                <div className="qm-header-controls">
                                    <button 
                                        className="qm-btn-secondary" 
                                        onClick={() => setIsBulkBookingOpen(true)} 
                                        title="Open Multi-Client Bulk Campaign Onboarding Wizard"
                                    >
                                        <Layers size={15} /> Bulk Booking
                                    </button>
                                    <button className="qm-btn-secondary" onClick={() => exportProposalExcel(hoardings)} title="Export complete inventory data to Excel">
                                        <FileDown size={15} /> Export Data
                                    </button>
                                    <button className="qm-btn-primary" onClick={() => setIsAddModalOpen(true)}>
                                        <Plus size={16} /> Add Site
                                    </button>
                                </div>
                            </motion.div>

                            {/* 🚨 15-Days Renewal Predictor & Occupancy Alert Radar */}
                            <RenewalAlertRadar
                                hoardings={hoardings}
                                onSelectSite={(site) => {
                                    setSelectedHoarding(site);
                                    setFormData(site);
                                    setIsEditModalOpen(true);
                                }}
                                onOpenBookingModal={(site) => {
                                    handleOpenRenewalBooking(site);
                                }}
                                onReleaseSite={(site) => {
                                    handleStatusClick(site);
                                }}
                            />

                            {/* 📈 4 KPI Stat Cards (Matching Screenshot Proportions) */}
                            <motion.div 
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: false, amount: 0.15 }}
                                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                                className="qm-kpi-grid"
                            >
                                
                                {/* Card 1: No. of Bookings (Excl. Completed) */}
                                <motion.div 
                                    whileHover={{ y: -3, transition: { duration: 0.18 } }}
                                    className="qm-kpi-card clickable"
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => {
                                        setClientStatusFilter('All');
                                        setActiveTab('clients');
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            setClientStatusFilter('All');
                                            setActiveTab('clients');
                                        }
                                    }}
                                    title="View active and scheduled bookings (click to open)"
                                >
                                    <div className="qm-kpi-top">
                                        <span className="qm-kpi-label">No. of bookings</span>
                                        <div className="qm-kpi-icon-box qm-green">
                                            <Layers size={16} />
                                        </div>
                                    </div>
                                    <div className="qm-kpi-value-row">
                                        <span className="qm-kpi-main-val">
                                            <AnimatedCounter value={nonCompletedBookingsCount} duration={800} />
                                        </span>
                                    </div>
                                </motion.div>

                                {/* Card 2: Total sites booking */}
                                <motion.div 
                                    whileHover={{ y: -3, transition: { duration: 0.18 } }}
                                    className="qm-kpi-card clickable" 
                                    role="button" 
                                    tabIndex={0} 
                                    onClick={() => openInventory('Booked')} 
                                    onKeyDown={(e) => e.key === 'Enter' && openInventory('Booked')}
                                    title="View booked sites in inventory"
                                >
                                    <div className="qm-kpi-top">
                                        <span className="qm-kpi-label">Total sites booking</span>
                                        <div className="qm-kpi-icon-box qm-blue">
                                            <Layers size={16} />
                                        </div>
                                    </div>
                                    <div className="qm-kpi-value-row">
                                        <span className="qm-kpi-main-val">
                                            <AnimatedCounter value={bookedCount} duration={800} />
                                        </span>
                                    </div>
                                </motion.div>

                                {/* Card 3: Active Sites */}
                                <motion.div 
                                    whileHover={{ y: -3, transition: { duration: 0.18 } }}
                                    className="qm-kpi-card clickable" 
                                    role="button" 
                                    tabIndex={0} 
                                    onClick={() => openInventory('Available')} 
                                    onKeyDown={(e) => e.key === 'Enter' && openInventory('Available')}
                                >
                                    <div className="qm-kpi-top">
                                        <span className="qm-kpi-label">Active sites</span>
                                        <div className="qm-kpi-icon-box qm-orange">
                                            <Package size={16} />
                                        </div>
                                    </div>
                                    <div className="qm-kpi-value-row">
                                        <span className="qm-kpi-main-val">
                                            <AnimatedCounter value={availableCount} duration={800} />
                                        </span>
                                    </div>
                                </motion.div>

                                {/* Card 4: Upcoming Sites */}
                                <motion.div 
                                    whileHover={{ y: -3, transition: { duration: 0.18 } }}
                                    className="qm-kpi-card clickable"
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => openInventory('Upcoming (Future Booked)')}
                                    onKeyDown={(e) => e.key === 'Enter' && openInventory('Upcoming (Future Booked)')}
                                    title="View upcoming sites in Inventory (click to open)"
                                >
                                    <div className="qm-kpi-top">
                                        <span className="qm-kpi-label">Upcoming sites</span>
                                        <div className="qm-kpi-icon-box qm-purple">
                                            <Compass size={16} />
                                        </div>
                                    </div>
                                    <div className="qm-kpi-value-row">
                                        <span className="qm-kpi-main-val">
                                            <AnimatedCounter value={upcomingSitesCount} duration={800} />
                                        </span>
                                    </div>
                                </motion.div>

                            </motion.div>

                            {/* 📊 Middle Section: Revenue Trend Line Chart & Category Mix Donut (Screenshot 1) */}
                            <motion.div 
                                initial={{ opacity: 0, y: 22 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: false, amount: 0.15 }}
                                transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                                className="qm-bento-grid"
                            >
                                
                                {/* 📈 Left Card: Media Formats (Real Data) */}
                                <motion.div 
                                    whileHover={{ y: -2, transition: { duration: 0.18 } }}
                                    className="qm-card"
                                >
                                    <div className="qm-card-header">
                                        <div>
                                            <h3 className="qm-card-title">Media Formats</h3>
                                        </div>
                                        <span className="qm-header-badge">
                                            {mediaFormats.length} Types
                                        </span>
                                    </div>

                                    <div style={{ padding: '24px 0 0' }}>
                                        <QuickMartTopLocationsChart 
                                            data={mediaFormats} 
                                            onBarClick={(formatName) => {
                                                setInventoryMediaFilter([formatName]);
                                                setActiveTab('inventory');
                                            }}
                                        />
                                    </div>
                                </motion.div>

                                {/* 🍩 Right Card: Category Mix Thick Donut Chart */}
                                <motion.div 
                                    whileHover={{ y: -2, transition: { duration: 0.18 } }}
                                    className="qm-card"
                                >
                                    <div className="qm-card-header">
                                        <div>
                                            <h3 className="qm-card-title">Category mix</h3>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '220px' }}>
                                        <QuickMartDonutChart 
                                            data={overviewPriceTiers.map(t => ({
                                                label: t.label.replace(' / mo', ''),
                                                value: t.count,
                                                color: t.color
                                            }))}
                                            size={185}
                                            strokeWidth={32}
                                        />
                                    </div>
                                </motion.div>

                            </motion.div>

                            {/* 📊 Lower Section: Top Locations Bar Chart & Recent Orders Table (Screenshot 2) */}
                            <motion.div 
                                initial={{ opacity: 0, y: 22 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: false, amount: 0.15 }}
                                transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                                className="qm-bento-grid"
                            >
                                
                                {/* 🗺️ Left Card: Top Locations Horizontal Bars */}
                                <motion.div 
                                    whileHover={{ y: -2, transition: { duration: 0.18 } }}
                                    className="qm-card"
                                >
                                    <div className="qm-card-header">
                                        <div>
                                            <h3 className="qm-card-title">Top locations</h3>
                                        </div>
                                        <span className="qm-header-badge">{overviewTopZones.length} Corridors</span>
                                    </div>

                                    <div style={{ padding: '6px 0 0' }}>
                                        <QuickMartTopLocationsChart 
                                            data={overviewTopZones}
                                            onBarClick={(zoneName) => {
                                                setInventoryLocalityFilter([zoneName]);
                                                setActiveTab('inventory');
                                            }}
                                        />
                                    </div>
                                </motion.div>

                                {/* 📋 Right Card: Recent Bookings / Sites Activity Table */}
                                <motion.div 
                                    whileHover={{ y: -2, transition: { duration: 0.18 } }}
                                    className="qm-card"
                                >
                                    <div className="qm-card-header">
                                        <div>
                                            <h3 className="qm-card-title">Recent site bookings</h3>
                                        </div>
                                        <button 
                                            onClick={() => openInventory('All')} 
                                            style={{
                                                background: 'transparent',
                                                border: 'none',
                                                color: '#16a34a',
                                                fontSize: '0.85rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                padding: '4px 8px',
                                                borderRadius: '6px'
                                            }}
                                        >
                                            View all
                                        </button>
                                    </div>

                                    <div className="qm-recent-table-wrap" style={{ overflowX: 'hidden', width: '100%' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', tableLayout: 'fixed' }}>
                                            <colgroup>
                                                <col style={{ width: '20%' }} />
                                                <col style={{ width: '42%' }} />
                                                <col style={{ width: '20%' }} />
                                                <col style={{ width: '18%' }} />
                                            </colgroup>
                                            <thead>
                                                <tr style={{ borderBottom: '1px solid #f1f5f9' }}>
                                                    <th style={{ padding: '8px 4px', fontSize: '0.72rem', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>SITE</th>
                                                    <th style={{ padding: '8px 4px', fontSize: '0.72rem', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>LOCATION</th>
                                                    <th style={{ padding: '8px 4px', fontSize: '0.72rem', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>TOTAL</th>
                                                    <th style={{ padding: '8px 2px', fontSize: '0.72rem', fontWeight: 800, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase', textAlign: 'right', whiteSpace: 'nowrap' }}>STATUS</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {recentSites.map((site, sIdx) => {
                                                    const statusPillStyles = {
                                                        'Available': { bg: '#ecfdf5', color: '#059669', dot: '#10b981', text: 'Available' },
                                                        'Booked': { bg: '#fee2e2', color: '#dc2626', dot: '#ef4444', text: 'Booked' },
                                                        'Prime': { bg: '#ecfdf5', color: '#047857', dot: '#059669', text: 'Prime' },
                                                        'Reserved': { bg: '#fef3c7', color: '#d97706', dot: '#f59e0b', text: 'Reserved' },
                                                        'Completed': { bg: '#f1f5f9', color: '#475569', dot: '#94a3b8', text: 'Completed' },
                                                        'Maintenance': { bg: '#f1f5f9', color: '#475569', dot: '#64748b', text: 'Maintenance' }
                                                    };
                                                    const style = statusPillStyles[site.status] || statusPillStyles['Available'];

                                                    return (
                                                        <tr 
                                                            key={(site.id || '') + sIdx}
                                                            onClick={() => {
                                                                if (site.raw) {
                                                                    const code = site.raw.CODE || site.raw.Code || site.raw.ID || site.raw["Site Code"] || site.id;
                                                                    if (code && code !== 'Site') {
                                                                        setSearchTerm(code);
                                                                    }
                                                                }
                                                                openInventory('All');
                                                            }}
                                                            style={{ 
                                                                borderBottom: '1px solid #f8fafc',
                                                                cursor: 'pointer',
                                                                transition: 'background 0.15s ease'
                                                            }}
                                                            className="qm-table-row"
                                                        >
                                                            <td style={{ padding: '10px 4px', fontSize: '0.80rem', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={String(site.id)}>
                                                                {site.id}
                                                            </td>
                                                            <td style={{ padding: '10px 4px', fontSize: '0.80rem', fontWeight: 500, color: '#475569', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={site.location}>
                                                                {site.location}
                                                            </td>
                                                            <td style={{ padding: '10px 4px', fontSize: '0.80rem', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                ₹{site.rate.toLocaleString('en-IN')}
                                                            </td>
                                                            <td style={{ padding: '10px 2px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                                <span style={{
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '4px',
                                                                    background: style.bg,
                                                                    color: style.color,
                                                                    padding: '2px 7px',
                                                                    borderRadius: '999px',
                                                                    fontSize: '0.70rem',
                                                                    fontWeight: 700,
                                                                    letterSpacing: '-0.01em'
                                                                }}>
                                                                    <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: style.dot, flexShrink: 0 }}></span>
                                                                    {style.text}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </motion.div>

                            </motion.div>

                            {/* 📊 Bottom Row: Month Revenue (1st to Today) & Expected Month Revenue (Till Month End) */}
                            <motion.div 
                                initial={{ opacity: 0, y: 22 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: false, amount: 0.15 }}
                                transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
                                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '24px' }}
                            >
                                
                                {/* Bottom Card 1: Revenue from 1st of month till today */}
                                <motion.div 
                                    whileHover={{ y: -2, transition: { duration: 0.18 } }}
                                    className="qm-card" 
                                    style={{ padding: '22px 26px' }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <span>💰</span>
                                            <span>Revenue: 1st till Today</span>
                                        </div>
                                        <span style={{ fontSize: '0.72rem', fontWeight: 700, background: '#dcfce7', color: '#15803d', padding: '2px 8px', borderRadius: '12px' }}>
                                            Day 1 - {currentDay}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '2rem', fontWeight: 800, color: '#15803d', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                                        <AnimatedCounter value={currentMonthEarnedSoFar} prefix="₹" duration={1000} />
                                    </div>
                                    <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '6px' }}>
                                        Earned so far this month from active site bookings
                                    </div>
                                </motion.div>

                                {/* Bottom Card 2: Total expected revenue till last date of month */}
                                <motion.div 
                                    whileHover={{ y: -2, transition: { duration: 0.18 } }}
                                    className="qm-card" 
                                    style={{ padding: '22px 26px' }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#475569', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <span>📈</span>
                                            <span>Projected Revenue: Till Month End</span>
                                        </div>
                                        <span style={{ fontSize: '0.72rem', fontWeight: 700, background: '#e0e7ff', color: '#4338ca', padding: '2px 8px', borderRadius: '12px' }}>
                                            Till {new Date(currentYear, currentMonthIdx + 1, 0).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '2rem', fontWeight: 800, color: '#4f46e5', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                                        <AnimatedCounter value={currentMonthFullExpected} prefix="₹" duration={1000} />
                                    </div>
                                    <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '6px' }}>
                                        Expected total by month end from scheduled & active bookings
                                    </div>
                                </motion.div>

                            </motion.div>

                            {/* 📷 Field Audit Feed (Matched & Unmatched Sections) */}
                            <motion.div 
                                initial={{ opacity: 0, y: 24 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: false, amount: 0.12 }}
                                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                                className="qm-card" 
                                style={{ 
                                    padding: isFieldAuditCollapsed ? '18px 24px' : '24px 28px', 
                                    background: '#ffffff', 
                                    borderRadius: '20px', 
                                    border: '1px solid #e2e8f0', 
                                    boxShadow: '0 4px 20px -4px rgba(0, 0, 0, 0.05)',
                                    transition: 'all 0.2s ease'
                                }}
                            >
                                
                                {/* 🌟 Header Section */}
                                <div style={{ 
                                    display: 'flex', 
                                    alignItems: 'flex-start', 
                                    justifyContent: 'space-between', 
                                    flexWrap: 'wrap', 
                                    gap: '16px', 
                                    marginBottom: isFieldAuditCollapsed ? '0px' : '20px', 
                                    borderBottom: isFieldAuditCollapsed ? 'none' : '1px solid #f1f5f9', 
                                    paddingBottom: isFieldAuditCollapsed ? '0px' : '18px' 
                                }}>
                                    <div 
                                        style={{ cursor: 'pointer', flex: 1, minWidth: '260px' }}
                                        onClick={() => setIsFieldAuditCollapsed(prev => !prev)}
                                        title={isFieldAuditCollapsed ? "Click to expand Telemetry details" : "Click to collapse Telemetry"}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
                                            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <span>Live Field Audit & Ground Staff Telemetry</span>
                                            </h3>
                                            
                                            {/* Live Radar Pulse Badge */}
                                            <span style={{ 
                                                display: 'inline-flex', 
                                                alignItems: 'center', 
                                                gap: '6px', 
                                                background: '#ecfdf5', 
                                                color: '#059669', 
                                                border: '1px solid #a7f3d0', 
                                                padding: '3px 10px', 
                                                borderRadius: '20px', 
                                                fontSize: '0.74rem', 
                                                fontWeight: 700 
                                            }}>
                                                <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#10b981', display: 'inline-block', boxShadow: '0 0 0 3px rgba(16, 185, 129, 0.25)' }} />
                                                50m Geofence Radar Active
                                            </span>

                                            {/* Automated OCR + GPS Badge */}
                                            <span style={{ 
                                                display: 'inline-flex', 
                                                alignItems: 'center', 
                                                gap: '5px', 
                                                background: 'rgba(99, 102, 241, 0.1)', 
                                                color: '#4f46e5', 
                                                border: '1px solid rgba(99, 102, 241, 0.25)', 
                                                padding: '3px 10px', 
                                                borderRadius: '20px', 
                                                fontSize: '0.74rem', 
                                                fontWeight: 700 
                                            }}>
                                                <ShieldCheck size={12} />
                                                GPS + Watermark OCR
                                            </span>
                                        </div>
                                        <p style={{ margin: 0, color: '#64748b', fontSize: '0.84rem', lineHeight: '1.4' }}>
                                            Real-time GPS proximity matching, instant high-res billboard verification, and ground staff photo stream.
                                        </p>
                                    </div>

                                    {/* Action Buttons Toolbar */}
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>

                                        <a 
                                            href={staffApkDownloadUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            style={{
                                                background: '#10b981',
                                                color: '#ffffff',
                                                border: '1px solid #059669',
                                                padding: '8px 14px',
                                                borderRadius: '10px',
                                                fontSize: '0.8rem',
                                                fontWeight: 700,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                                textDecoration: 'none',
                                                cursor: 'pointer',
                                                transition: 'all 0.15s ease'
                                            }}
                                            title={`Direct Download Heera Staff Camera Android APK (v${APP_VERSION})`}
                                        >
                                            <Download size={14} />
                                            <span>Download Staff App (v{APP_VERSION})</span>
                                        </a>

                                        <button 
                                            type="button"
                                            onClick={() => {
                                                if (navigator.clipboard) {
                                                    navigator.clipboard.writeText(staffApkDownloadUrl);
                                                    setApkCopied(true);
                                                    setTimeout(() => setApkCopied(false), 2000);
                                                }
                                            }}
                                            style={{
                                                background: apkCopied ? '#ecfdf5' : '#ffffff',
                                                color: apkCopied ? '#059669' : '#334155',
                                                border: `1px solid ${apkCopied ? '#a7f3d0' : '#cbd5e1'}`,
                                                padding: '8px 12px',
                                                borderRadius: '10px',
                                                fontSize: '0.8rem',
                                                fontWeight: 700,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                                cursor: 'pointer',
                                                transition: 'all 0.15s ease'
                                            }}
                                            title="Copy Android APK download link for field staff"
                                        >
                                            {apkCopied ? <Check size={14} /> : <Share2 size={14} />}
                                            <span>{apkCopied ? 'APK Link Copied!' : 'Copy APK Link'}</span>
                                        </button>

                                        <button 
                                            type="button"
                                            onClick={() => setIsFieldAuditCollapsed(prev => !prev)}
                                            style={{
                                                background: '#f8fafc',
                                                color: '#475569',
                                                border: '1px solid #e2e8f0',
                                                padding: '8px 12px',
                                                borderRadius: '10px',
                                                fontSize: '0.8rem',
                                                fontWeight: 700,
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                                cursor: 'pointer'
                                            }}
                                            title={isFieldAuditCollapsed ? "Expand Telemetry details" : "Collapse Telemetry to save vertical screen space"}
                                        >
                                            {isFieldAuditCollapsed ? <ChevronDown size={13} /> : <ChevronUp size={13} />}
                                            <span>{isFieldAuditCollapsed ? 'Expand' : 'Collapse'}</span>
                                        </button>
                                    </div>
                                </div>

                                {!isFieldAuditCollapsed && (
                                    <>

                                {/* 📊 Micro-Telemetry Status Bar */}
                                <div style={{ 
                                    display: 'grid', 
                                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', 
                                    gap: '12px', 
                                    marginBottom: '20px' 
                                }}>
                                    <div style={{ background: '#f8fafc', border: '1px solid #f1f5f9', borderRadius: '14px', padding: '12px 16px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#059669', marginBottom: '4px' }}>
                                            <Crosshair size={15} />
                                            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>Match Accuracy</span>
                                        </div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                                            {matchedPhotoUpdates.length > 0 
                                                ? `${Math.round((matchedPhotoUpdates.length / (matchedPhotoUpdates.length + unmatchedPhotoUpdates.length || 1)) * 100)}% Auto-Matched` 
                                                : '100% 50m Range'}
                                        </div>
                                    </div>

                                    <div style={{ background: '#f8fafc', border: '1px solid #f1f5f9', borderRadius: '14px', padding: '12px 16px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#059669', marginBottom: '4px' }}>
                                            <Camera size={15} />
                                            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>Today's Captures</span>
                                        </div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                                            {todayStaffUploads.length} Photos Today
                                        </div>
                                    </div>

                                    <div style={{ background: '#f8fafc', border: '1px solid #f1f5f9', borderRadius: '14px', padding: '12px 16px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#6366f1', marginBottom: '4px' }}>
                                            <Radio size={15} />
                                            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>Geofence Precision</span>
                                        </div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                                            50m Sub-Meter GPS
                                        </div>
                                    </div>

                                    <div style={{ background: '#f8fafc', border: '1px solid #f1f5f9', borderRadius: '14px', padding: '12px 16px' }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#059669', marginBottom: '4px' }}>
                                            <ShieldCheck size={15} />
                                            <span style={{ fontSize: '0.74rem', fontWeight: 700, color: '#64748b' }}>Verification Engine</span>
                                        </div>
                                        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
                                            Heera Geofence + OCR
                                        </div>
                                    </div>
                                </div>

                                {/* 🎛️ Segmented Sub-Tab Switcher */}
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
                                    <div style={{ 
                                        display: 'inline-flex', 
                                        background: '#f1f5f9', 
                                        padding: '4px', 
                                        borderRadius: '12px', 
                                        gap: '4px' 
                                    }}>
                                        <button 
                                            type="button"
                                            onClick={() => setFieldAuditTab('matched')}
                                            style={{
                                                padding: '7px 16px',
                                                borderRadius: '9px',
                                                border: 'none',
                                                fontSize: '0.8rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                background: fieldAuditTab === 'matched' ? '#ffffff' : 'transparent',
                                                color: fieldAuditTab === 'matched' ? '#0f172a' : '#64748b',
                                                boxShadow: fieldAuditTab === 'matched' ? '0 2px 6px rgba(0, 0, 0, 0.06)' : 'none',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                                transition: 'all 0.15s ease'
                                            }}
                                        >
                                            <CheckCircle size={14} color={fieldAuditTab === 'matched' ? '#10b981' : '#94a3b8'} />
                                            <span>Auto-Matched</span>
                                            <span style={{ 
                                                background: fieldAuditTab === 'matched' ? '#ecfdf5' : '#e2e8f0', 
                                                color: fieldAuditTab === 'matched' ? '#059669' : '#64748b', 
                                                fontSize: '0.72rem', 
                                                padding: '2px 7px', 
                                                borderRadius: '20px',
                                                fontWeight: 800 
                                            }}>
                                                {matchedPhotoUpdates.length}
                                            </span>
                                        </button>

                                        <button 
                                            type="button"
                                            onClick={() => setFieldAuditTab('unmatched')}
                                            style={{
                                                padding: '7px 16px',
                                                borderRadius: '9px',
                                                border: 'none',
                                                fontSize: '0.8rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                background: fieldAuditTab === 'unmatched' ? '#ffffff' : 'transparent',
                                                color: fieldAuditTab === 'unmatched' ? '#0f172a' : '#64748b',
                                                boxShadow: fieldAuditTab === 'unmatched' ? '0 2px 6px rgba(0, 0, 0, 0.06)' : 'none',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '6px',
                                                transition: 'all 0.15s ease'
                                            }}
                                        >
                                            <Clock3 size={14} color={fieldAuditTab === 'unmatched' ? '#f59e0b' : '#94a3b8'} />
                                            <span>Out-of-Range / Unmatched</span>
                                            <span style={{ 
                                                background: fieldAuditTab === 'unmatched' ? '#fef3c7' : '#e2e8f0', 
                                                color: fieldAuditTab === 'unmatched' ? '#d97706' : '#64748b', 
                                                fontSize: '0.72rem', 
                                                padding: '2px 7px', 
                                                borderRadius: '20px',
                                                fontWeight: 800 
                                            }}>
                                                {unmatchedPhotoUpdates.length}
                                            </span>
                                        </button>
                                    </div>

                                    {/* Review Queue Shortcut Pill */}
                                    <button 
                                        type="button"
                                        onClick={() => setActiveTab('staff-review')}
                                        style={{
                                            background: '#f8fafc',
                                            border: '1px solid #e2e8f0',
                                            color: '#475569',
                                            padding: '7px 14px',
                                            borderRadius: '10px',
                                            fontSize: '0.8rem',
                                            fontWeight: 700,
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                            cursor: 'pointer',
                                            transition: 'background 0.15s ease'
                                        }}
                                        onMouseEnter={e => e.currentTarget.style.background = '#f1f5f9'}
                                        onMouseLeave={e => e.currentTarget.style.background = '#f8fafc'}
                                    >
                                        <Camera size={14} color="#6366f1" />
                                        <span>Manual Review Queue</span>
                                        <span style={{ 
                                            background: reviewQueue.length > 0 ? '#fee2e2' : '#e2e8f0', 
                                            color: reviewQueue.length > 0 ? '#dc2626' : '#64748b', 
                                            fontSize: '0.72rem', 
                                            padding: '2px 8px', 
                                            borderRadius: '20px', 
                                            fontWeight: 800 
                                        }}>
                                            {reviewQueue.length}
                                        </span>
                                    </button>
                                </div>

                                {/* ⏳ Unmatched Tab 48h Retention Alert */}
                                {fieldAuditTab === 'unmatched' && (
                                    <div style={{ 
                                        background: '#fffbeb', 
                                        border: '1px solid #fde68a', 
                                        borderRadius: '12px', 
                                        padding: '10px 16px', 
                                        margin: '0 0 16px 0', 
                                        display: 'flex', 
                                        alignItems: 'center', 
                                        justifyContent: 'space-between', 
                                        gap: '12px' 
                                    }}>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: '#92400e', fontWeight: 600 }}>
                                            <Clock3 size={16} color="#d97706" />
                                            <span><strong>48-Hour Auto-Purge Policy:</strong> Unmatched photos not assigned to a site within 48 hours are automatically purged to prevent stale storage.</span>
                                        </div>
                                        {purgedUnmatchedCount > 0 && (
                                            <span style={{ fontSize: '0.74rem', background: '#ffffff', padding: '3px 9px', borderRadius: '8px', color: '#78350f', border: '1px solid #fcd34d', fontWeight: 800 }}>
                                                {purgedUnmatchedCount} purged
                                            </span>
                                        )}
                                    </div>
                                )}

                                {/* 📷 Tab Content: Matched Photos */}
                                {fieldAuditTab === 'matched' ? (
                                    matchedPhotoUpdates.length > 0 ? (
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
                                            {matchedPhotoUpdates.slice(0, 16).map(upload => {
                                                const isAuto = upload.Status === 'AUTO_APPROVED' || upload.Decision === 'GEMINI_GPS_AUTO_MATCH' || upload.Decision === 'GPS_AUTO_MATCH';
                                                return (
                                                    <div 
                                                        key={upload.UploadId} 
                                                        style={{ 
                                                            background: '#ffffff', 
                                                            border: '1px solid #e2e8f0', 
                                                            borderRadius: '16px', 
                                                            overflow: 'hidden', 
                                                            boxShadow: '0 2px 6px rgba(0, 0, 0, 0.03)',
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            transition: 'transform 0.15s ease, box-shadow 0.15s ease'
                                                        }}
                                                    >
                                                        {/* Image Thumbnail Container */}
                                                        <div style={{ position: 'relative', height: '140px', background: '#0f172a', overflow: 'hidden' }}>
                                                            <DriveImage
                                                                src={upload.ImageURL} 
                                                                alt={upload.ApprovedSite || 'Staff capture'} 
                                                                onClick={() => setPreviewHoarding({ ImageURL: upload.ImageURL, City: 'Staff', "Location ": upload.ApprovedSite || 'Staff upload' })} 
                                                                style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in', transition: 'transform 0.2s ease' }}
                                                                onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.05)'}
                                                                onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
                                                            />
                                                            {/* Floating Badges on Image */}
                                                            <div style={{ position: 'absolute', top: '8px', left: '8px', display: 'flex', gap: '6px' }}>
                                                                {(() => {
                                                                    const distRaw = upload.SuggestedDistanceM || upload.DistanceM || upload.distance || upload.Distance;
                                                                    const parsedDist = typeof distRaw === 'number' ? distRaw : parseInt(String(distRaw || '').replace(/\D/g, ''), 10);
                                                                    const label = !isNaN(parsedDist) && parsedDist > 0
                                                                        ? (parsedDist <= 50 ? `${parsedDist}m Auto-Matched` : (parsedDist <= 150 ? `${parsedDist}m Matched` : `${parsedDist > 1000 ? Math.round(parsedDist / 1000) + 'km' : parsedDist + 'm'} Proximity`))
                                                                        : 'GPS Auto-Matched';
                                                                    return (
                                                                        <span style={{ 
                                                                            background: 'rgba(16, 185, 129, 0.9)', 
                                                                            backdropFilter: 'blur(6px)', 
                                                                            color: '#ffffff', 
                                                                            fontSize: '0.68rem', 
                                                                            fontWeight: 800, 
                                                                            padding: '3px 8px', 
                                                                            borderRadius: '8px',
                                                                            display: 'flex',
                                                                            alignItems: 'center',
                                                                            gap: '4px'
                                                                        }}>
                                                                            <Check size={11} /> {label}
                                                                        </span>
                                                                    );
                                                                })()}
                                                            </div>
                                                        </div>

                                                        {/* Metadata Body */}
                                                        <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
                                                            <div>
                                                                <strong style={{ fontSize: '0.88rem', color: '#0f172a', display: 'block', lineHeight: '1.3', marginBottom: '4px' }}>
                                                                    {upload.ApprovedSite || upload.SuggestedSite || 'Hoarding Site'}
                                                                </strong>
                                                                <div style={{ fontSize: '0.74rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                                                                    <Clock3 size={12} />
                                                                    <span>{upload.CapturedAt ? new Date(upload.CapturedAt).toLocaleString('en-IN') : 'Recent capture'}</span>
                                                                </div>
                                                            </div>

                                                            {/* Actions */}
                                                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid #f1f5f9', paddingTop: '10px', marginTop: '4px' }}>
                                                                <button 
                                                                    type="button"
                                                                    onClick={() => setSelectedPinpointUpload(upload)}
                                                                    style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: '5px',
                                                                        padding: '5px 10px',
                                                                        borderRadius: '8px',
                                                                        border: '1px solid #e2e8f0',
                                                                        background: '#f8fafc',
                                                                        color: '#0071e3',
                                                                        fontSize: '0.74rem',
                                                                        fontWeight: 700,
                                                                        cursor: 'pointer'
                                                                    }}
                                                                >
                                                                    <MapPin size={12} /> Pinpoint GPS
                                                                </button>

                                                                <button 
                                                                    type="button"
                                                                    onClick={() => setPreviewHoarding({ ImageURL: upload.ImageURL, City: 'Staff', "Location ": upload.ApprovedSite || 'Staff upload' })}
                                                                    style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: '4px',
                                                                        padding: '5px 10px',
                                                                        borderRadius: '8px',
                                                                        border: 'none',
                                                                        background: '#f1f5f9',
                                                                        color: '#475569',
                                                                        fontSize: '0.74rem',
                                                                        fontWeight: 700,
                                                                        cursor: 'pointer'
                                                                    }}
                                                                >
                                                                    <Eye size={12} /> Preview
                                                                </button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        /* 📡 Streamlined Live Telemetry Status Bar */
                                        <div style={{ 
                                            background: '#f8fafc', 
                                            borderRadius: '14px', 
                                            border: '1px solid #e2e8f0', 
                                            padding: '16px 20px', 
                                            display: 'flex', 
                                            alignItems: 'center', 
                                            justifyContent: 'space-between', 
                                            flexWrap: 'wrap', 
                                            gap: '12px' 
                                        }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                <div style={{ 
                                                    width: '36px', 
                                                    height: '36px', 
                                                    borderRadius: '50%', 
                                                    background: '#ecfdf5', 
                                                    border: '1.5px solid #a7f3d0', 
                                                    display: 'flex', 
                                                    alignItems: 'center', 
                                                    justifyContent: 'center', 
                                                    color: '#059669',
                                                    flexShrink: 0
                                                }}>
                                                    <Radio size={18} />
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                        <span>Geofence Telemetry & Radar Ready</span>
                                                        <span style={{ fontSize: '0.72rem', background: '#ecfdf5', color: '#059669', padding: '2px 8px', borderRadius: '12px', fontWeight: 700 }}>300m GPS Geofence Active</span>
                                                    </div>
                                                    <p style={{ margin: '2px 0 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                                                        Ground staff captures from Mobile Camera or APK auto-verify against hoarding coordinates. 0 pending reviews.
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Compact Action Buttons */}
                                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                                <button 
                                                    type="button"
                                                    onClick={() => {
                                                        if (window?.electronAPI?.isElectron) {
                                                            const target = (staffUploadLink && /^https?:\/\//i.test(staffUploadLink))
                                                                ? staffUploadLink
                                                                : 'https://hoarding-hd9a.vercel.app/staff/upload';
                                                            window.open(target, '_blank', 'noopener,noreferrer');
                                                        } else {
                                                            window.open(staffUploadLink || '/staff/upload', '_blank', 'noopener,noreferrer');
                                                        }
                                                    }}
                                                    style={{
                                                        background: '#059669',
                                                        color: '#ffffff',
                                                        border: 'none',
                                                        padding: '7px 14px',
                                                        borderRadius: '9px',
                                                        fontSize: '0.78rem',
                                                        fontWeight: 700,
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '6px',
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    <Camera size={13} /> Launch Camera
                                                </button>

                                                <button 
                                                    type="button"
                                                    onClick={() => setActiveTab('download-app')}
                                                    style={{
                                                        background: '#ffffff',
                                                        color: '#0f172a',
                                                        border: '1px solid #cbd5e1',
                                                        padding: '7px 14px',
                                                        borderRadius: '9px',
                                                        fontSize: '0.78rem',
                                                        fontWeight: 700,
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '6px',
                                                        cursor: 'pointer'
                                                    }}
                                                >
                                                    <Download size={13} /> Staff APK
                                                </button>
                                            </div>
                                        </div>
                                    )
                                ) : (
                                    /* 📷 Tab Content: Unmatched Photos */
                                    unmatchedPhotoUpdates.length > 0 ? (
                                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
                                            {unmatchedPhotoUpdates.map(upload => (
                                                <div 
                                                    key={upload.UploadId} 
                                                    style={{ 
                                                        background: '#ffffff', 
                                                        border: '1.5px solid #fde68a', 
                                                        borderRadius: '16px', 
                                                        overflow: 'hidden', 
                                                        boxShadow: '0 2px 6px rgba(245, 158, 11, 0.08)',
                                                        display: 'flex',
                                                        flexDirection: 'column'
                                                    }}
                                                >
                                                    {/* Image Thumbnail Container */}
                                                    <div style={{ position: 'relative', height: '140px', background: '#0f172a', overflow: 'hidden' }}>
                                                        <DriveImage
                                                            src={upload.ImageURL} 
                                                            alt={upload.SuggestedSite || 'Unmatched photo'} 
                                                            onClick={() => setPreviewHoarding({ ImageURL: upload.ImageURL, City: 'Staff', "Location ": upload.SuggestedSite || 'Unmatched' })} 
                                                            style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in' }}
                                                        />
                                                        <div style={{ position: 'absolute', top: '8px', left: '8px' }}>
                                                            <span style={{ 
                                                                background: 'rgba(217, 119, 6, 0.9)', 
                                                                backdropFilter: 'blur(6px)', 
                                                                color: '#ffffff', 
                                                                fontSize: '0.68rem', 
                                                                fontWeight: 800, 
                                                                padding: '3px 8px', 
                                                                borderRadius: '8px',
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                gap: '4px'
                                                            }}>
                                                                <Clock3 size={11} /> {upload.DistanceM ? `${Math.round(Number(upload.DistanceM))}m away` : 'Out of 300m range'}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* Metadata Body */}
                                                    <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
                                                        <div>
                                                            <strong style={{ fontSize: '0.88rem', color: '#0f172a', display: 'block', lineHeight: '1.3', marginBottom: '4px' }}>
                                                                {upload.SuggestedSite || 'No 300m Site Match'}
                                                            </strong>
                                                            <div style={{ fontSize: '0.74rem', color: '#b45309', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                                                                <span>{upload.CapturedAt ? new Date(upload.CapturedAt).toLocaleString('en-IN') : 'Pending match'}</span>
                                                            </div>
                                                        </div>

                                                        {/* Action Buttons */}
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderTop: '1px solid #fef3c7', paddingTop: '10px' }}>
                                                            <button 
                                                                type="button"
                                                                onClick={() => setSelectedPinpointUpload(upload)}
                                                                style={{
                                                                    flex: 1,
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    gap: '4px',
                                                                    padding: '6px 10px',
                                                                    borderRadius: '8px',
                                                                    border: '1px solid #cbd5e1',
                                                                    background: '#f8fafc',
                                                                    color: '#334155',
                                                                    fontSize: '0.74rem',
                                                                    fontWeight: 700,
                                                                    cursor: 'pointer'
                                                                }}
                                                            >
                                                                <MapPin size={12} /> Pinpoint Map
                                                            </button>

                                                            <button 
                                                                type="button"
                                                                onClick={() => setActiveTab('staff-review')}
                                                                style={{
                                                                    flex: 1,
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'center',
                                                                    gap: '4px',
                                                                    padding: '6px 10px',
                                                                    borderRadius: '8px',
                                                                    border: 'none',
                                                                    background: '#0f172a',
                                                                    color: '#ffffff',
                                                                    fontSize: '0.74rem',
                                                                    fontWeight: 700,
                                                                    cursor: 'pointer'
                                                                }}
                                                            >
                                                                Assign Site
                                                            </button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div style={{ 
                                            background: '#f8fafc', 
                                            borderRadius: '16px', 
                                            border: '1px solid #e2e8f0', 
                                            padding: '32px 20px', 
                                            textAlign: 'center',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'center'
                                        }}>
                                            <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: '#ecfdf5', color: '#059669', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px' }}>
                                                <CheckCircle size={24} />
                                            </div>
                                            <h4 style={{ margin: '0 0 6px 0', fontSize: '1.05rem', fontWeight: 800, color: '#0f172a' }}>Zero Out-of-Range Photos</h4>
                                            <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b', maxWidth: '480px' }}>
                                                All ground staff photo captures have matched active billboard inventory within the 300m geofencing radius.
                                            </p>
                                        </div>
                                    )
                                )}
                                    </>
                                )}
                            </motion.div>

                        </div>
                    </motion.div>
                )}

                {activeTab === 'sheet-editor' && (
                    <AdminSheetEditorTab
                        sheetEditorRef={sheetEditorRef}
                        visibleSheetColumns={visibleSheetColumns}
                        hiddenSheetColumnCount={hiddenSheetColumnCount}
                        sheetRows={sheetRows}
                        sheetLastSync={sheetLastSync}
                        toggleSheetFullscreen={toggleSheetFullscreen}
                        isSheetFullscreen={isSheetFullscreen}
                        handleSaveSheetGrid={handleSaveSheetGrid}
                        sheetDirty={sheetDirty}
                        sheetSaving={sheetSaving}
                        sheetLoading={sheetLoading}
                        undoSheetChange={undoSheetChange}
                        sheetHistory={sheetHistory}
                        redoSheetChange={redoSheetChange}
                        sheetFuture={sheetFuture}
                        loadSheetEditor={loadSheetEditor}
                        addSheetRow={addSheetRow}
                        selectedSheetCell={selectedSheetCell}
                        addSheetColumn={addSheetColumn}
                        cutSheetSelection={cutSheetSelection}
                        copySheetSelection={copySheetSelection}
                        clearSheetSelection={clearSheetSelection}
                        deleteSheetSelection={deleteSheetSelection}
                        sheetSelection={sheetSelection}
                        sheetHeaders={sheetHeaders}
                        exportSheetCsv={exportSheetCsv}
                        selectedSheetAddress={selectedSheetAddress}
                        selectedSheetValue={selectedSheetValue}
                        updateSheetCellLive={updateSheetCellLive}
                        rememberSheetState={rememberSheetState}
                        sheetSearch={sheetSearch}
                        setSheetSearch={setSheetSearch}
                        handleSheetKeyDown={handleSheetKeyDown}
                        selectVisibleSheet={selectVisibleSheet}
                        isSheetColumnSelected={isSheetColumnSelected}
                        selectSheetColumn={selectSheetColumn}
                        toggleSort={toggleSort}
                        sortConfig={sortConfig}
                        setFilterDropdownCol={setFilterDropdownCol}
                        filterDropdownCol={filterDropdownCol}
                        filterConfig={filterConfig}
                        getFilterValues={getFilterValues}
                        applyFilter={applyFilter}
                        updateSheetHeader={updateSheetHeader}
                        deleteSheetColumn={deleteSheetColumn}
                        visibleSheetRows={visibleSheetRows}
                        isSheetRowSelected={isSheetRowSelected}
                        rowHeights={rowHeights}
                        selectSheetRow={selectSheetRow}
                        deleteSheetRow={deleteSheetRow}
                        isImageLikeHeader={isImageLikeHeader}
                        isUrlValue={isUrlValue}
                        isSheetCellSelected={isSheetCellSelected}
                        setPreviewHoarding={setPreviewHoarding}
                        selectSheetCell={selectSheetCell}
                        handleContextMenu={handleContextMenu}
                        handleSheetPaste={handleSheetPaste}
                        contextMenu={contextMenu}
                        closeContextMenu={closeContextMenu}
                    />
                )}

                {activeTab === 'daily-update' && (
                    <AdminAiToolsTab
                        isDragging={isDragging}
                        onDragOver={onDragOver}
                        onDragLeave={onDragLeave}
                        onDrop={onDrop}
                        dailyUploadMode={dailyUploadMode}
                        setDailyUploadMode={setDailyUploadMode}
                        handleDailyImageSelect={handleDailyImageSelect}
                        displayDailyImages={displayDailyImages}
                        processImagesWithAI={processImagesWithAI}
                        isBatchRematchingDaily={isBatchRematchingDaily}
                        reMatchAllMultiFacingCards={reMatchAllMultiFacingCards}
                        expandedDailyCards={expandedDailyCards}
                        setExpandedDailyCards={setExpandedDailyCards}
                        dumpUnmatchedImages={dumpUnmatchedImages}
                        showToast={showToast}
                        handleClearAllDailyImages={handleClearAllDailyImages}
                        handleRejectDailyImage={handleRejectDailyImage}
                        removeDailyImage={removeDailyImage}
                        getSafeStringUrl={getSafeStringUrl}
                        isNonBlobUrl={isNonBlobUrl}
                        getPersistentProofUrl={getPersistentProofUrl}
                        setDailyImages={setDailyImages}
                        triggerAutoUpload={triggerAutoUpload}
                        hoardings={hoardings}
                        reMatchMultiFacingCard={reMatchMultiFacingCard}
                        handleConfirmAndSync={handleConfirmAndSync}
                        toggleDailyCardExpand={toggleDailyCardExpand}
                        navigate={navigate}
                    />
                )}

                {activeTab === 'staff-review' && (
                    <AdminStaffReviewTab
                        reviewQueue={reviewQueue}
                        isReviewBatchMatching={isReviewBatchMatching}
                        runAllReviewAiMatches={runAllReviewAiMatches}
                        staffApkDownloadUrl={staffApkDownloadUrl}
                        hoardings={hoardings}
                        reviewSelections={reviewSelections}
                        setReviewSelections={setReviewSelections}
                        reviewSelectionDetails={reviewSelectionDetails}
                        setReviewSelectionDetails={setReviewSelectionDetails}
                        reviewAiState={reviewAiState}
                        setReviewAiState={setReviewAiState}
                        staffImagePreviews={staffImagePreviews}
                        setPreviewHoarding={setPreviewHoarding}
                        runReviewItemAiMatch={runReviewItemAiMatch}
                        handleStaffReview={handleStaffReview}
                    />
                )}

                {activeTab === 'inventory' && (
                    <AdminInventoryTab
                        hoardings={hoardings}
                        filteredInventory={filteredInventory}
                        setFormData={setFormData}
                        setSelectedAssetFile={setSelectedAssetFile}
                        setIsAddModalOpen={setIsAddModalOpen}
                        isInventoryFilterOpen={isInventoryFilterOpen}
                        setIsInventoryFilterOpen={setIsInventoryFilterOpen}
                        showOnlyStarred={showOnlyStarred}
                        setShowOnlyStarred={setShowOnlyStarred}
                        setSearchTerm={setSearchTerm}
                        starredSites={starredSites}
                        handleDownloadStarredExcel={handleDownloadStarredExcel}
                        isPptGenerating={isPptGenerating}
                        handleDownloadStarredPpt={handleDownloadStarredPpt}
                        pptProgressText={pptProgressText}
                        setIsStarredMapModalOpen={setIsStarredMapModalOpen}
                        isSearchCategoryDropdownOpen={isSearchCategoryDropdownOpen}
                        setIsSearchCategoryDropdownOpen={setIsSearchCategoryDropdownOpen}
                        inventorySearchCategories={inventorySearchCategories}
                        setInventorySearchCategories={setInventorySearchCategories}
                        searchCategoryOptions={SEARCH_CATEGORY_OPTIONS}
                        toggleSearchCategory={toggleSearchCategory}
                        searchTerm={searchTerm}
                        resetInventoryFiltersForStarred={resetInventoryFiltersForStarred}
                        handleClearAllStarred={handleClearAllStarred}
                        setIsStarredBookingModalOpen={setIsStarredBookingModalOpen}
                        handleStarAllFiltered={handleStarAllFiltered}
                        inventoryCities={inventoryCities}
                        inventoryCityFilter={inventoryCityFilter}
                        setInventoryCityFilter={setInventoryCityFilter}
                        setInventoryLocalityFilter={setInventoryLocalityFilter}
                        inventoryStatusFilter={inventoryStatusFilter}
                        setInventoryStatusFilter={setInventoryStatusFilter}
                        inventoryStatuses={inventoryStatuses}
                        filterStartDate={filterStartDate}
                        setFilterStartDate={setFilterStartDate}
                        filterEndDate={filterEndDate}
                        setFilterEndDate={setFilterEndDate}
                        inventoryLocalities={inventoryLocalities}
                        inventoryLocalityFilter={inventoryLocalityFilter}
                        inventoryMediaFormats={inventoryMediaFormats}
                        inventoryMediaFilter={inventoryMediaFilter}
                        setInventoryMediaFilter={setInventoryMediaFilter}
                        inventorySizes={inventorySizes}
                        inventorySizeFilter={inventorySizeFilter}
                        setInventorySizeFilter={setInventorySizeFilter}
                        inventoryCategories={inventoryCategories}
                        inventoryCategoryFilter={inventoryCategoryFilter}
                        setInventoryCategoryFilter={setInventoryCategoryFilter}
                        inventoryPriceFilter={inventoryPriceFilter}
                        setInventoryPriceFilter={setInventoryPriceFilter}
                        inventoryPriceRanges={inventoryPriceRanges}
                        setBulkDeleteTarget={setBulkDeleteTarget}
                        selectedProposalHeaders={selectedProposalHeaders}
                        setSelectedProposalHeaders={setSelectedProposalHeaders}
                        toggleProposalHeader={toggleProposalHeader}
                        isAllFilteredSelected={isAllFilteredSelected}
                        toggleAllFilteredSelection={toggleAllFilteredSelection}
                        getProposalKey={getProposalKey}
                        selectedProposalKeys={selectedProposalKeys}
                        toggleProposalSelection={toggleProposalSelection}
                        isSiteStarred={isSiteStarred}
                        toggleStarSite={toggleStarSite}
                        setPreviewHoarding={setPreviewHoarding}
                        navigate={navigate}
                        handleStatusClick={handleStatusClick}
                        openEditModal={openEditModal}
                        showToast={showToast}
                        selectedProposalSites={selectedProposalSites}
                        setSelectedProposalKeys={setSelectedProposalKeys}
                        handleDownloadProposal={handleDownloadProposal}
                        handleDownloadProposalPpt={handleDownloadProposalPpt}
                    />
                )}

                {activeTab === 'clients' && (
                    <AdminBookingsLeadsTab
                        hoardings={hoardings}
                        clientStatusFilter={clientStatusFilter}
                        setClientStatusFilter={setClientStatusFilter}
                        clientSearchTerm={clientSearchTerm}
                        setClientSearchTerm={setClientSearchTerm}
                        handleSyncAllBookingsToCloud={handleSyncAllBookingsToCloud}
                        isSyncingBookingsToCloud={isSyncingBookingsToCloud}
                        setIsBulkBookingOpen={setIsBulkBookingOpen}
                        setSelectedHoarding={setSelectedHoarding}
                        setFormData={setFormData}
                        setIsEditModalOpen={setIsEditModalOpen}
                        handleOpenRenewalBooking={handleOpenRenewalBooking}
                        handleStatusClick={handleStatusClick}
                        navigate={navigate}
                        setShiftingSlotTarget={setShiftingSlotTarget}
                        handleRestoreDisplacedSlot={handleRestoreDisplacedSlot}
                        handleDismissDisplacedSlot={handleDismissDisplacedSlot}
                        setEditingSlotTarget={setEditingSlotTarget}
                        handleRemoveSlot={handleRemoveSlot}
                    />
                )}

                {/* 📖 Embedded System Functionality & Operational Guide View */}
                {activeTab === 'guide' && (
                    <motion.div 
                        initial={{ opacity: 0, y: 12 }} 
                        animate={{ opacity: 1, y: 0 }} 
                        exit={{ opacity: 0, y: -8 }} 
                        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }} 
                        className="dashboard-view qm-dashboard-view" 
                        style={{ padding: '4px 0 24px 0' }}
                    >
                        <SystemGuide embedded={true} />
                    </motion.div>
                )}

                {/* 📱 In-Page Download Staff App View (No Popup, Official Android APK Only) */}
                {activeTab === 'download-app' && (
                    <AdminDownloadAppTab
                        staffApkDownloadUrl={staffApkDownloadUrl}
                        apkCopied={apkCopied}
                        setApkCopied={setApkCopied}
                    />
                )}

                {uploadNotice && (
                    <aside className={`upload-background-notice ${uploadNotice.status}`} role="status" aria-live="polite">
                        <div className="upload-notice-icon">
                            {uploadNotice.status === 'processing' ? <Clock3 size={21} /> : uploadNotice.status === 'error' ? <XCircle size={21} /> : <CheckCircle size={21} />}
                        </div>
                        <div className="upload-notice-copy">
                            <strong>{uploadNotice.fileName || 'Background upload'}</strong>
                            <span>{uploadNotice.message}</span>
                            {fileProcessing && (
                                <small style={{ display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                                    {formatProcessingTime(processingSeconds)} elapsed: {fileProcessing.phase}
                                </small>
                            )}
                        </div>
                        <button type="button" onClick={() => setUploadNotice(null)} title="Close notification" aria-label="Close notification"><X size={18} /></button>
                    </aside>
                )}
                {reviewNotice && (
                    <aside className={`review-sync-notice ${reviewNotice.status}`} role="status" aria-live="polite">
                        <div className="review-notice-icon">
                            {reviewNotice.status === 'processing' ? <RefreshCw size={19} className="animate-spin" /> : reviewNotice.status === 'error' ? <XCircle size={19} /> : <CheckCircle size={19} />}
                        </div>
                        <div>
                            <strong>{reviewNotice.title}</strong>
                            <span>{reviewNotice.message}</span>
                        </div>
                        <button type="button" onClick={() => setReviewNotice(null)} title="Close notification" aria-label="Close notification"><X size={17} /></button>
                    </aside>
                )}

                {/* 📍 Staff Photo Pinpoint Location Map Modal */}
                <StaffPinpointMapModal
                    selectedPinpointUpload={selectedPinpointUpload}
                    onClose={() => setSelectedPinpointUpload(null)}
                />

                {/* 🖼️ High-Res Image Preview Lightbox with 90° Rotate Straighten */}
                {previewHoarding && (
                    <ImageLightbox 
                        imageUrl={previewHoarding.ImageURL || previewHoarding.previewUrl || getImageUrl(previewHoarding)}
                        alt={previewHoarding["Location "] || previewHoarding.City || 'Photo preview'}
                        onClose={() => setPreviewHoarding(null)}
                        onDownload={() => downloadHoardingImage(previewHoarding)}
                    />
                )}

                {/* 📅 Quick Booking Modal (Centered Fixed Overlay) */}
                <AdminQuickBookingModal
                    quickBookingTarget={quickBookingTarget}
                    setQuickBookingTarget={setQuickBookingTarget}
                    handleConfirmQuickBooking={handleConfirmQuickBooking}
                    handleRemoveSlot={handleRemoveSlot}
                />

                {/* ⚡ Bulk Campaign Onboarding Wizard */}
                {isBulkBookingOpen && (
                    <BulkBookingWizard
                        isOpen={isBulkBookingOpen}
                        onClose={() => setIsBulkBookingOpen(false)}
                        hoardings={hoardings}
                        onSuccess={(updatedList) => {
                            if (updatedList && setHoardings) {
                                setHoardings(updatedList);
                            }
                            setIsBulkBookingOpen(false);
                            showToast("Bulk campaigns successfully booked!", "success");
                        }}
                    />
                )}

                {/* 🌟 Header Sites Upload Modal (Excel / PPT / Combo with Target Selector) */}
                {isHeaderUploadModalOpen && (
                    <HeaderSitesUploadModal
                        isOpen={isHeaderUploadModalOpen}
                        onClose={() => setIsHeaderUploadModalOpen(false)}
                        onStartUpload={handleHeaderUploadSubmit}
                        disabled={Boolean(fileProcessing)}
                    />
                )}

                {/* 📊 Starred Sites Spreadsheet Bulk Booking Modal */}
                {isStarredBookingModalOpen && (
                    <StarredBulkBookingModal
                        isOpen={isStarredBookingModalOpen}
                        onClose={() => setIsStarredBookingModalOpen(false)}
                        starredSites={starredSites}
                        hoardings={hoardings}
                        setHoardings={setHoardings}
                        onUnstarSites={(keysToRemove) => {
                            setStarredSiteKeys(prev => {
                                const list = Array.isArray(prev) ? prev : [];
                                return list.filter(k => !keysToRemove.includes(k));
                            });
                        }}
                        showToast={showToast}
                    />
                )}

                {/* 🗺️ Starred Sites Real GPS Google Map Modal */}
                {isStarredMapModalOpen && (
                    <StarredMapModal
                        isOpen={isStarredMapModalOpen}
                        onClose={() => setIsStarredMapModalOpen(false)}
                        starredSites={starredSites}
                    />
                )}

                {/* 🍞 Floating Glassmorphic Toast Notifications */}
                {toast && (
                    <div className="admin-toast-container">
                        <div className={`admin-toast ${toast.type}`}>
                            {toast.type === 'success' && <CheckCircle size={18} color="#10b981" />}
                            {toast.type === 'error' && <XCircle size={18} color="#f43f5e" />}
                            {toast.type === 'info' && <Info size={18} color="#3b82f6" />}
                            <span>{toast.message}</span>
                            <button type="button" onClick={() => setToast(null)} title="Dismiss">
                                <X size={14} />
                            </button>
                        </div>
                    </div>
                )}

                {/* ⚡ Slot Edit Modal (Edit client, dates, pro-rata rental, status) */}
                <SlotEditModal
                    isOpen={Boolean(editingSlotTarget)}
                    onClose={() => setEditingSlotTarget(null)}
                    site={editingSlotTarget?.site}
                    slot={editingSlotTarget?.slot}
                    onSuccess={(updatedSlot, targetSite) => {
                        setHoardings(prev => prev.map(h => (h === targetSite || h._SiteID === targetSite._SiteID) ? { ...h, BookingSchedule: targetSite.BookingSchedule } : h));
                        showToast("Booking slot updated successfully!", "success");
                        setEditingSlotTarget(null);
                    }}
                />

                {/* 🔁 Shift Slot Modal (Move slot to another site) */}
                <ShiftSlotModal
                    isOpen={Boolean(shiftingSlotTarget)}
                    onClose={() => setShiftingSlotTarget(null)}
                    fromSite={shiftingSlotTarget?.fromSite}
                    slot={shiftingSlotTarget?.slot}
                    allHoardings={hoardings}
                    onSuccess={(fromSite, toSite) => {
                        setHoardings(prev => prev.map(h => {
                            if (fromSite && (h === fromSite || h._SiteID === fromSite._SiteID)) {
                                return { ...h, BookingSchedule: fromSite.BookingSchedule };
                            }
                            if (toSite && (h === toSite || h._SiteID === toSite._SiteID)) {
                                return { ...h, BookingSchedule: toSite.BookingSchedule };
                            }
                            return h;
                        }));
                        showToast(`Booking shifted to ${toSite['Location '] || toSite.Location || 'new site'} successfully!`, "success");
                        setShiftingSlotTarget(null);
                    }}
                />
            </main>
        </div>
    );
};

export default AdminDashboard;
