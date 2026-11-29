import React from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, MapPin, Maximize2, Layers, Info, Calendar, Phone, Share2, Heart, ShieldCheck, Edit3, Trash2, X, Upload, Camera, Copy, Check, Download, ExternalLink, Clock, Sparkles, Send, Loader2, Lightbulb } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { getImageUrl, compressImage, syncToGoogleSheet, downloadHoardingImage, recordSiteBooking, removeSiteBooking, saveSiteBookingSlots, getLocalHistory, recordSiteHistory, removeSiteHistory, parseHistoryString, getDirectDriveLink, getDeletedHistoryUrls, addDeletedHistoryUrl, isHistoryUrlDeleted, addDeletedSite, parseBookingDate, recordLocalSiteEdit } from '../services/dataService';
import ImageLightbox from '../components/ImageLightbox';
import DriveImage from '../components/DriveImage';
import { getAdminSession } from '../services/secureApi';
import { appConfirm, appToast } from '../components/ToastContext';
import './HoardingDetail.css';

const HoardingDetail = ({ hoardings, setHoardings }) => {
    const navigate = useNavigate();
    const { city, siteName } = useParams();
    const [searchParams] = useSearchParams();
    const targetId = searchParams.get('id');
    const targetSL = searchParams.get('sl');
    const targetFacing = searchParams.get('facing');
    const decodedSiteName = decodeURIComponent(siteName || '').trim();
    const targetCity = decodeURIComponent(city || '').trim().toLowerCase();

    const hoarding = (targetId && hoardings.find(h => h && (h._SiteID === targetId || h.UniqueID === targetId || h['Unique ID'] === targetId || h.ID === targetId))) ||
        (targetSL && hoardings.find(h => h && String(h.SL || h['S. No.'] || h['SL NO'] || '').trim() === String(targetSL).trim())) ||
        hoardings.find(h => {
            if (!h) return false;
            const hCity = String(h.City || h.city || h.CITY || '').trim().toLowerCase();
            const hSite = String(h["Location "] || h.Location || h["Location"] || h["Locality Site Location"] || h["Site Name"] || '').trim();
            const hFacing = String(h.Facing || h['Traffic View'] || '').trim().toLowerCase();
            
            const cityMatch = !targetCity || targetCity === 'all' || targetCity === 'city' || hCity === targetCity;
            const siteMatch = hSite.toLowerCase() === decodedSiteName.toLowerCase() ||
                hSite.replace(/\s+/g, ' ').toLowerCase() === decodedSiteName.replace(/\s+/g, ' ').toLowerCase();
            const facingMatch = !targetFacing || hFacing === targetFacing.toLowerCase();
            return cityMatch && siteMatch && facingMatch;
        }) || hoardings.find(h => {
            if (!h) return false;
            const hCity = String(h.City || h.city || h.CITY || '').trim().toLowerCase();
            const hSite = String(h["Location "] || h.Location || h["Location"] || h["Locality Site Location"] || h["Site Name"] || '').trim();
            const cityMatch = !targetCity || targetCity === 'all' || targetCity === 'city' || hCity === targetCity;
            const siteMatch = hSite.toLowerCase() === decodedSiteName.toLowerCase() ||
                hSite.replace(/\s+/g, ' ').toLowerCase() === decodedSiteName.replace(/\s+/g, ' ').toLowerCase();
            return cityMatch && siteMatch;
        }) || hoardings.find(h => {
            if (!h) return false;
            const hSite = String(h["Location "] || h.Location || h["Location"] || h["Locality Site Location"] || h["Site Name"] || '').trim();
            return hSite.toLowerCase() === decodedSiteName.toLowerCase() ||
                hSite.replace(/\s+/g, ' ').toLowerCase() === decodedSiteName.replace(/\s+/g, ' ').toLowerCase();
        });

    const siblingFaces = React.useMemo(() => {
        if (!hoarding) return [];
        const loc = (hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"] || decodedSiteName || '').trim().toLowerCase();
        const c = (hoarding.City || hoarding.city || targetCity || '').trim().toLowerCase();
        if (!loc) return [];
        return (hoardings || []).filter(h => {
            if (!h) return false;
            const hLoc = (h["Location "] || h.Location || h["Locality Site Location"] || '').trim().toLowerCase();
            const hCity = (h.City || h.city || '').trim().toLowerCase();
            const locMatches = hLoc === loc || hLoc.replace(/\s+/g, ' ') === loc.replace(/\s+/g, ' ');
            const cityMatches = !c || !hCity || c === 'all' || c === 'city' || hCity === c;
            return locMatches && cityMatches;
        });
    }, [hoarding, hoardings, decodedSiteName, targetCity]);

    // Admin-only UI is gated on a real server-issued session token.
    const isAdmin = React.useMemo(() => Boolean(getAdminSession()), []);
    const [deletedHistoryUrls, setDeletedHistoryUrls] = React.useState(() => getDeletedHistoryUrls());
    const [isEditModalOpen, setIsEditModalOpen] = React.useState(false);
    const [isLoading, setIsLoading] = React.useState(false);
    const [formData, setFormData] = React.useState({});
    const [selectedAssetFile, setSelectedAssetFile] = React.useState(null);
    const [isPhotoActionModalOpen, setIsPhotoActionModalOpen] = React.useState(false);
    const [pendingFile, setPendingFile] = React.useState(null);
    const [pendingPreviewUrl, setPendingPreviewUrl] = React.useState('');
    const [copySuccess, setCopySuccess] = React.useState(false);
    const [previewImage, setPreviewImage] = React.useState('');

    const favoriteKey = React.useMemo(() => {
        if (!hoarding) return '';
        const hCity = hoarding.City || hoarding.city || 'all';
        const hLoc = hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"] || decodedSiteName;
        return `${hCity}-${hLoc}`;
    }, [hoarding, decodedSiteName]);

    const [isFavorite, setIsFavorite] = React.useState(false);

    React.useEffect(() => {
        if (!favoriteKey) {
            setIsFavorite(false);
            return;
        }
        try {
            const favs = JSON.parse(localStorage.getItem('favorite_hoardings') || '[]');
            setIsFavorite(Array.isArray(favs) && favs.includes(favoriteKey));
        } catch {
            setIsFavorite(false);
        }
    }, [favoriteKey]);

    React.useEffect(() => {
        if (!pendingFile) {
            setPendingPreviewUrl('');
            return;
        }
        const objectUrl = URL.createObjectURL(pendingFile);
        setPendingPreviewUrl(objectUrl);
        return () => URL.revokeObjectURL(objectUrl);
    }, [pendingFile]);

    const handleShareSite = async () => {
        const siteTitle = hoarding?.["Location "] || hoarding?.Location || decodedSiteName || 'Hoarding Site';
        const shareUrl = window.location.href;
        try {
            if (navigator.share) {
                await navigator.share({
                    title: `${siteTitle} | HIRA Advertising`,
                    text: `Check out this advertising site in ${hoarding?.City || ''}: ${siteTitle}`,
                    url: shareUrl
                });
                return;
            }
        } catch (err) {
            if (err?.name === 'AbortError') return;
        }
        try {
            if (navigator.clipboard) {
                await navigator.clipboard.writeText(shareUrl);
                appToast.success('Site link copied to clipboard!');
            }
        } catch {
            appToast.info('Copy URL from address bar to share.');
        }
    };

    const handleToggleFavorite = () => {
        if (!favoriteKey) return;
        try {
            const favs = JSON.parse(localStorage.getItem('favorite_hoardings') || '[]');
            const list = Array.isArray(favs) ? [...favs] : [];
            const exists = list.includes(favoriteKey);
            const next = exists ? list.filter(k => k !== favoriteKey) : [...list, favoriteKey];
            localStorage.setItem('favorite_hoardings', JSON.stringify(next));
            setIsFavorite(!exists);
            window.dispatchEvent(new CustomEvent('hoardings:favorites-updated', { detail: next }));
            appToast.success(!exists ? 'Added to favorites!' : 'Removed from favorites.');
        } catch {
            setIsFavorite(prev => !prev);
        }
    };
    
    // 📜 Active History: Merges remote Google Sheets history with local verified uploads
    const activeHistory = React.useMemo(() => {
        if (!hoarding) return [];
        const fromHistoryArray = Array.isArray(hoarding.History) ? hoarding.History : [];
        const fromExecutionString = parseHistoryString(hoarding.ExecutionHistory || '');
        const fromHoarding = [...fromHistoryArray, ...fromExecutionString];
        // Local history is only a bridge for a capture that has not reached the
        // sheet yet. Once the sheet has any history for this site, it is the
        // source of truth: a stale localStorage entry (a photo later deleted, or
        // one saved against the wrong site) must not resurrect itself on a page
        // that is otherwise correct. Keep local entries only while they are
        // recent enough to still be in flight.
        const PENDING_WINDOW_MS = 10 * 60 * 1000;
        const rawLocal = getLocalHistory(hoarding);
        const sheetHasHistory = Array.isArray(fromHoarding) && fromHoarding.length > 0;
        const fromLocal = !sheetHasHistory
            ? rawLocal
            : rawLocal.filter(item => {
                if (typeof item !== 'object' || !item) return false;
                const t = Number(item.timestamp) || Date.parse(item.date || '') || 0;
                return t > 0 && (Date.now() - t) < PENDING_WINDOW_MS;
            });

        // Dedupe by the photo itself (Drive file id where available), NOT by
        // url+timestamp: the same photo often arrives from local cache with a
        // timestamp and from the sheet without one, which would otherwise show
        // the same audit twice — once dated, once as "Date Unknown".
        const identityOf = (url) => {
            const idMatch = String(url).match(/\/d\/([^/?#\s]+)/) || String(url).match(/[?&]id=([^&#/\s]+)/);
            return idMatch && idMatch[1] ? idMatch[1] : String(url);
        };

        const byIdentity = new Map();
        [...fromLocal, ...fromHoarding].forEach(item => {
            const rawUrl = typeof item === 'object' ? (item.url || item.preview || '') : item;
            const directUrl = getDirectDriveLink(rawUrl) || rawUrl;
            if (!directUrl) return;
            if (isHistoryUrlDeleted(directUrl, deletedHistoryUrls) || isHistoryUrlDeleted(rawUrl, deletedHistoryUrls)) return;

            const key = identityOf(directUrl);
            const normalised = typeof item === 'object'
                ? { ...item, url: directUrl }
                : { url: directUrl, timestamp: 0 };

            const existing = byIdentity.get(key);
            if (!existing) {
                byIdentity.set(key, normalised);
                return;
            }
            // Same photo seen twice — keep whichever copy actually has a date,
            // and prefer any other metadata (gps, source) that is present.
            const existingTime = Number(existing.timestamp) || Date.parse(existing.date || '') || 0;
            const incomingTime = Number(normalised.timestamp) || Date.parse(normalised.date || '') || 0;
            byIdentity.set(key, {
                ...existing,
                ...normalised,
                timestamp: incomingTime > existingTime ? normalised.timestamp : existing.timestamp,
                date: incomingTime > existingTime ? normalised.date : existing.date,
                gps: existing.gps || normalised.gps || '',
                source: existing.source || normalised.source || 'Verified Capture'
            });
        });

        // Newest first, so the "LATEST AUDIT" badge on index 0 is truthful.
        // Undated entries sink to the bottom instead of hijacking the badge.
        return [...byIdentity.values()].sort((a, b) => {
            const ta = Number(a.timestamp) || Date.parse(a.date || '') || 0;
            const tb = Number(b.timestamp) || Date.parse(b.date || '') || 0;
            return tb - ta;
        });
    }, [hoarding, deletedHistoryUrls]);

    React.useEffect(() => {
        if (window.location.hash === '#history' || window.location.hash === '#site-history') {
            setTimeout(() => {
                const el = document.getElementById('site-history') || document.getElementById('history');
                if (el) {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }, 300);
        }
    }, []);


    const handleEditAsset = async (e) => {
        e.preventDefault();
        setIsLoading(true);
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
                const url = typeof item === 'object' ? item.url : item;
                const time = typeof item === 'object' ? item.timestamp || Date.now() : Date.now();
                return `${url}|${time}`;
            }).join(',');

            const cleanFields = { 
                ...formData,
                "ExecutionHistory": historyString
            };
            const imageKeys = ['ImageURL', 'imageurl', 'Image URL', 'Site Photo', 'Photo', 'IMAGE 1', 'Picture', 'Image Link', 'imageLink', 'Image', 'image', 'photo'];
            delete cleanFields.History;

            if (selectedAssetFile) {
                imageKeys.forEach(key => delete cleanFields[key]);
            } else if (cleanFields.ImageURL && (cleanFields.ImageURL.startsWith('blob:') || cleanFields.ImageURL.includes('localhost'))) {
                delete cleanFields.ImageURL;
            }

            const siteLocationName = String(formData["Location "] || formData.Location || formData["Locality Site Location"] || hoarding["Location "] || '').trim();
            const siteCityName = String(formData.City || formData.city || hoarding.City || '').trim();
            const siteLocalityName = String(formData.Locality || formData.Area || formData["Area"] || hoarding.Locality || '').trim();
            const price = String(formData["Avg Monthly Cost (INR)"] ?? formData["Rental Per Month"] ?? formData["Avg. monthly Cost"] ?? formData.Price ?? '0').trim();
            const size = String(formData["Size (Large/Medium/Small)"] ?? formData["Size (Large/ Medium/ Small)"] ?? formData.Size ?? '').trim();
            const mediaFormat = String(formData["Media Format (Front Lit / Back Lit / Non Lit)"] ?? formData["Media Format"] ?? formData["Media Type"] ?? '').trim();

            const fullUpdatedFields = {
                ...cleanFields,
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
                STATUS: (formData.STATUS === 'Occupied' || formData.STATUS === 'Booked') ? 'Booked' : (formData.STATUS || 'Available'),
                status: (formData.STATUS === 'Occupied' || formData.STATUS === 'Booked') ? 'Booked' : (formData.STATUS || 'Available'),
                Status: (formData.STATUS === 'Occupied' || formData.STATUS === 'Booked') ? 'Booked' : (formData.STATUS || 'Available'),
                BookedBy: (formData.STATUS === 'Occupied' || formData.STATUS === 'Booked') ? (formData.BookedBy || '') : '',
                BookingStart: (formData.STATUS === 'Occupied' || formData.STATUS === 'Booked') ? (formData.BookingStart || '') : '',
                BookingEnd: (formData.STATUS === 'Occupied' || formData.STATUS === 'Booked') ? (formData.BookingEnd || '') : '',
                Latitude: formData.Latitude || '',
                Longitude: formData.Longitude || '',
                ImageURL: updatedImageURL
            };

            const isBooked = (fullUpdatedFields.STATUS === 'Booked' || fullUpdatedFields.STATUS === 'Occupied');
            if (isBooked) {
                recordSiteBooking(hoarding, fullUpdatedFields);
            } else if (fullUpdatedFields.STATUS === 'Available') {
                removeSiteBooking(hoarding);
                saveSiteBookingSlots(hoarding, []);
                fullUpdatedFields.BookedBy = '';
                fullUpdatedFields.BookingStart = '';
                fullUpdatedFields.BookingEnd = '';
                fullUpdatedFields.BookingSchedule = '[]';
            }

            const targetSL = hoarding.SL || hoarding["S. No."] || hoarding["SL NO"] || formData.SL || '';
            const targetId = hoarding.UniqueID || hoarding["Unique ID"] || hoarding.ID || hoarding._SiteID || '';

            const syncPayloadFields = {
                ...fullUpdatedFields,
                SL: targetSL,
                _SiteID: targetId,
                status: fullUpdatedFields.STATUS,
                Status: fullUpdatedFields.STATUS,
                STATUS: fullUpdatedFields.STATUS,
                BookedBy: fullUpdatedFields.BookedBy || '',
                BookingStart: fullUpdatedFields.BookingStart || '',
                BookingEnd: fullUpdatedFields.BookingEnd || '',
                BookingSchedule: fullUpdatedFields.BookingSchedule || (fullUpdatedFields.STATUS === 'Available' ? '[]' : undefined)
            };
            if (selectedAssetFile) {
                imageKeys.forEach(key => delete syncPayloadFields[key]);
            }

            let resolvedDriveUrl = '';
            if (fileData) {
                try {
                    const pureRes = await syncToGoogleSheet({
                        action: 'pureUpload',
                        fileData: fileData,
                        mimeType: mimeType || 'image/jpeg',
                        siteName: hoarding["Locality Site Location"] || hoarding["Location "] || hoarding.Location || '',
                        city: fullUpdatedFields.City || hoarding.City || 'Meerut',
                        locality: fullUpdatedFields.Locality || hoarding.Locality || ''
                    });
                    resolvedDriveUrl = pureRes?.url || pureRes?.imageUrl || pureRes?.result?.url || '';
                } catch {}
            }

            if (resolvedDriveUrl) {
                const direct = getDirectDriveLink(resolvedDriveUrl) || resolvedDriveUrl;
                imageKeys.forEach(k => {
                    fullUpdatedFields[k] = direct;
                    syncPayloadFields[k] = direct;
                });
            }

            // Broadcast immediately with real Drive URL if pureUpload succeeded
            recordLocalSiteEdit(hoarding, fullUpdatedFields);

            const syncRes = await syncToGoogleSheet({
                action: 'updateHoarding',
                siteName: hoarding["Locality Site Location"] || hoarding["Location "] || hoarding.Location,
                siteId: targetId,
                sl: targetSL,
                facing: formData.Facing || hoarding.Facing || '',
                fields: syncPayloadFields,
                fileData: resolvedDriveUrl ? null : fileData,
                mimeType: mimeType
            });

            const driveUrl = resolvedDriveUrl || syncRes?.imageUrl || syncRes?.fileUrl || syncRes?.result?.imageUrl || syncRes?.data?.imageUrl || '';
            const finalImgUrl = driveUrl ? getDirectDriveLink(driveUrl) : updatedImageURL;
            if (finalImgUrl) {
                imageKeys.forEach(k => { fullUpdatedFields[k] = finalImgUrl; });
            }

            recordLocalSiteEdit(hoarding, fullUpdatedFields);

            if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
            }
            appToast.success("Asset Updated Successfully!");
            setHoardings(prev => {
                const targetKey = String(hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"] || '').trim().toLowerCase();
                const targetFacing = String(hoarding.Facing || hoarding["Traffic View"] || '').trim().toLowerCase();
                const next = prev.map(h => {
                    const hKey = String(h["Location "] || h.Location || h["Locality Site Location"] || '').trim().toLowerCase();
                    const hFacing = String(h.Facing || h["Traffic View"] || '').trim().toLowerCase();
                    const isMatch = (h === hoarding) ||
                        (targetId && (h._SiteID === targetId || h.UniqueID === targetId)) ||
                        (targetSL && String(h.SL || h['S. No.'] || '').trim() === String(targetSL).trim() && (!targetFacing || !hFacing || hFacing === targetFacing)) ||
                        (targetKey && hKey === targetKey && (!targetFacing || !hFacing || hFacing === targetFacing));
                    return isMatch ? { ...h, ...fullUpdatedFields } : h;
                });
                try {
                    localStorage.setItem('hoardings_cache', JSON.stringify(next));
                    localStorage.setItem('last_hoardings_update', Date.now().toString());
                } catch {}
                return next;
            });
            setIsEditModalOpen(false);
            setSelectedAssetFile(null);
        } catch (err) {
            appToast.error("Error updating asset: " + err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDeleteAsset = async () => {
        const displayName = hoarding["Locality Site Location"] || hoarding["Location "] || hoarding.Location || "this site";
        const confirmed = await appConfirm({
            title: "Delete Asset Permanently?",
            message: `Are you sure you want to PERMANENTLY delete "${displayName}"?`,
            bullets: [
                "This site will be removed from all inventory listings.",
                "This action cannot be undone."
            ],
            confirmText: "Delete Asset",
            cancelText: "Cancel",
            type: "danger"
        });
        if (!confirmed) return;

        const hSiteId = String(hoarding.UniqueID || hoarding["Unique ID"] || hoarding.ID || hoarding._SiteID || '').trim().toLowerCase();
        const hSL = String(hoarding.SL || hoarding['S. No.'] || hoarding['SL NO'] || hoarding.sl || '').trim();
        const hFacing = String(hoarding.Facing || hoarding['Traffic View'] || hoarding.facing || '').trim().toLowerCase();
        const hCity = String(hoarding.City || hoarding.city || city || '').trim().toLowerCase();
        const targetClean = String(displayName).trim().toLowerCase();

        if (hSiteId) addDeletedSite(hSiteId);
        if (hSL) addDeletedSite(`sl_${hSL.toLowerCase()}`);
        if (hCity && targetClean && hFacing) addDeletedSite(`${hCity}_${targetClean}_${hFacing}`);
        if (targetClean && hFacing) addDeletedSite(`${targetClean}_${hFacing}`);
        if (!hSiteId && !hFacing && targetClean && targetClean !== 'hoarding site') addDeletedSite(targetClean);

        setHoardings(prev => {
            const next = prev.filter(h => {
                if (!h) return false;
                if (h === hoarding) return false;
                const id = String(h.UniqueID || h["Unique ID"] || h.ID || h._SiteID || '').trim().toLowerCase();
                if (hSiteId && id && id === hSiteId) return false;
                const sl = String(h.SL || h['S. No.'] || h['SL NO'] || h.sl || '').trim();
                if (hSL && sl && sl.toLowerCase() === hSL.toLowerCase()) return false;

                const name = String(h["Locality Site Location"] || h["Location "] || h.Location || '').trim().toLowerCase();
                const facing = String(h.Facing || h["Traffic View"] || h.facing || '').trim().toLowerCase();
                const cCity = String(h.City || h.city || '').trim().toLowerCase();
                if (targetClean && name === targetClean) {
                    if (hFacing && facing) {
                        if (facing === hFacing) {
                            if (hCity && cCity) return cCity !== hCity;
                            return false;
                        }
                    } else if (!hFacing) {
                        if (hCity && cCity) return cCity !== hCity;
                        return false;
                    }
                }
                return true;
            });
            try {
                localStorage.setItem('hoardings_cache', JSON.stringify(next));
                localStorage.setItem('last_hoardings_update', Date.now().toString());
            } catch {}
            return next;
        });

        setIsLoading(true);
        try {
            await syncToGoogleSheet({
                action: 'deleteHoarding',
                siteId: hSiteId,
                sl: hSL,
                facing: hFacing,
                siteName: displayName,
                city: hCity,
                locality: hoarding.Locality || hoarding.Area || ''
            });
            appToast.success("Asset Deleted Successfully!");
            navigate(`/${city}`);
        } catch (err) {
            console.error("Delete sync warning:", err);
            navigate(`/${city}`);
        } finally {
            setIsLoading(false);
        }
    };

    const openEditModal = () => {
        const siteLocation = hoarding["Locality Site Location"] || hoarding["Location "] || hoarding.Location || '';
        const price = hoarding["Avg Monthly Cost (INR)"] ?? hoarding["Rental Per Month"] ?? hoarding["Avg. monthly Cost"] ?? hoarding.Price ?? '';
        const locality = hoarding.Locality || hoarding.Area || hoarding["Area"] || '';
        const size = hoarding["Size (Large/Medium/Small)"] || hoarding["Size (Large/ Medium/ Small)"] || hoarding.Size || '';
        const media = hoarding["Media Format (Front Lit / Back Lit / Non Lit)"] || hoarding["Media Format"] || hoarding["Media Type"] || '';

        setFormData({
            ...hoarding,
            "Location ": siteLocation,
            Location: siteLocation,
            "Locality Site Location": siteLocation,
            City: hoarding.City || hoarding.city || '',
            city: hoarding.City || hoarding.city || '',
            Locality: locality,
            Area: locality,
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
            STATUS: hoarding.STATUS || 'Available'
        });
        setSelectedAssetFile(null);
        setIsEditModalOpen(true);
    };

    const handlePhotoChoice = async (choice) => {
        if (!pendingFile) return;
        setIsLoading(true);
        try {
            if (choice === 'history') {
                // MOVE current master photo to history and set new one as master.
                await handleQuickPhotoUpdate(pendingFile, 'archive_existing');
            } else {
                // Just replace master.
                await handleQuickPhotoUpdate(pendingFile);
            }
        } finally {
            setIsLoading(false);
            setIsPhotoActionModalOpen(false);
            setPendingFile(null);
        }
    };

    const handleQuickPhotoUpdate = async (file, mode) => {
        if (!file) return;
        setIsLoading(true);
        try {
            // ⚡ COMPRESS IMAGE: Faster Upload
            const fileData = await compressImage(file);
            const mimeType = 'image/jpeg';

            // 🏰 Resolve updated History state locally
            let newHistory = [...(hoarding.History || [])];
            if (mode === 'archive_existing' && hoarding.ImageURL) {
                const archiveItem = { url: hoarding.ImageURL, timestamp: new Date().getTime() };
                newHistory = [archiveItem, ...newHistory];
                recordSiteHistory(hoarding, archiveItem);
            }

            // Explicitly sync History to Backend
            const historyString = newHistory.map(item => {
                const url = typeof item === 'object' ? item.url : item;
                const time = typeof item === 'object' ? item.timestamp || Date.now() : Date.now();
                return `${url}|${time}`;
            }).filter(part => !part.startsWith('data:image/') && !part.startsWith('blob:')).join(',');

            // Build clean fields
            const cleanHoardingFields = { 
                ...hoarding,
                ...(historyString ? { "ExecutionHistory": historyString } : {})
            };
            const imgKeys = ['ImageURL', 'imageurl', 'Image URL', 'Site Photo', 'Photo', 'IMAGE 1', 'Picture', 'Image Link', 'imageLink', 'Image', 'image', 'photo'];
            imgKeys.forEach(key => delete cleanHoardingFields[key]);
            delete cleanHoardingFields.History;

            const targetSL = hoarding.SL || hoarding["S. No."] || hoarding["SL NO"] || '';
            const targetId = hoarding.UniqueID || hoarding["Unique ID"] || hoarding.ID || hoarding._SiteID || '';
            const targetFacing = String(hoarding.Facing || hoarding["Traffic View"] || '').trim();

            let resolvedDriveUrl = '';
            try {
                const pureRes = await syncToGoogleSheet({
                    action: 'pureUpload',
                    fileData: fileData,
                    mimeType: mimeType,
                    siteName: hoarding["Locality Site Location"] || hoarding["Location "] || hoarding.Location || '',
                    city: hoarding.City || 'Meerut',
                    locality: hoarding.Locality || ''
                });
                resolvedDriveUrl = pureRes?.url || pureRes?.imageUrl || pureRes?.result?.url || '';
            } catch {}

            if (resolvedDriveUrl && mode !== 'archive') {
                const direct = getDirectDriveLink(resolvedDriveUrl) || resolvedDriveUrl;
                imgKeys.forEach(k => { cleanHoardingFields[k] = direct; });
            }

            // 🔄 REAL-TIME SYNC
            const syncRes = await syncToGoogleSheet({
                action: 'updateHoarding',
                siteName: hoarding["Locality Site Location"] || hoarding["Location "] || hoarding.Location || '',
                siteId: targetId,
                sl: targetSL,
                facing: targetFacing,
                fields: cleanHoardingFields,
                fileData: (resolvedDriveUrl && mode !== 'archive') ? null : fileData,
                mimeType: mimeType,
                mode: mode
            });

            const driveUrl = resolvedDriveUrl || syncRes?.imageUrl || syncRes?.fileUrl || syncRes?.result?.imageUrl || syncRes?.data?.imageUrl || '';
            const finalImgUrl = driveUrl ? getDirectDriveLink(driveUrl) : fileData;

            const imageFieldUpdates = {};
            imgKeys.forEach(k => { imageFieldUpdates[k] = finalImgUrl; });
            recordLocalSiteEdit(hoarding, imageFieldUpdates);

            appToast.success(mode === 'archive_existing' ? "Existing Photo Archived & New Photo Updated!" : "Photo Updated Successfully!");
            
            const targetLoc = String(hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"] || '').trim().toLowerCase();
            const targetFacingLow = targetFacing.toLowerCase();

            setHoardings(prev => {
                const next = prev.map(h => {
                    const hLoc = String(h["Location "] || h.Location || h["Locality Site Location"] || '').trim().toLowerCase();
                    const hFacing = String(h.Facing || h["Traffic View"] || '').trim().toLowerCase();
                    const isMatch = (h === hoarding) ||
                        (targetId && (h._SiteID === targetId || h.UniqueID === targetId)) ||
                        (targetSL && String(h.SL || h['S. No.'] || '').trim() === String(targetSL).trim() && (!targetFacingLow || !hFacing || hFacing === targetFacingLow)) ||
                        (targetLoc && hLoc === targetLoc && (!targetFacingLow || !hFacing || hFacing === targetFacingLow));
                    if (isMatch) {
                        return { ...h, ...imageFieldUpdates, History: newHistory };
                    }
                    return h;
                });
                try {
                    localStorage.setItem('hoardings_cache', JSON.stringify(next));
                    localStorage.setItem('last_hoardings_update', Date.now().toString());
                } catch {}
                return next;
            });
        } catch (err) {
            appToast.error("Error updating photo: " + err.message);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleAddAuditPhoto = async (filesList) => {
        if (!filesList || filesList.length === 0) return;
        
        setIsLoading(true);
        const filesArray = Array.from(filesList);
        let successCount = 0;
        const targetSL = hoarding.SL || hoarding["S. No."] || hoarding["SL NO"] || '';
        const targetId = hoarding.UniqueID || hoarding["Unique ID"] || hoarding.ID || hoarding._SiteID || '';
        const targetLoc = String(hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"] || '').trim().toLowerCase();
        const targetFacing = String(hoarding.Facing || hoarding["Traffic View"] || '').trim();
        const targetFacingLow = targetFacing.toLowerCase();

        try {
            for (const file of filesArray) {
                const fileData = await compressImage(file);
                const mimeType = 'image/jpeg';

                // 🔄 SYNC TO BACKEND
                const syncRes = await syncToGoogleSheet({
                    action: 'updateHoarding',
                    siteName: hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"] || '',
                    siteId: targetId,
                    sl: targetSL,
                    facing: targetFacing,
                    fileData: fileData,
                    mimeType: mimeType,
                    mode: 'archive'
                });

                const driveUrl = syncRes?.imageUrl || syncRes?.fileUrl || syncRes?.result?.imageUrl || syncRes?.data?.imageUrl || '';
                const finalAuditUrl = driveUrl ? getDirectDriveLink(driveUrl) : fileData;
                const newAudit = { url: finalAuditUrl, preview: finalAuditUrl, timestamp: new Date().getTime() };
                recordSiteHistory(hoarding, newAudit);

                // Update local state using functional update to handle multiple photos in a loop
                setHoardings(prev => {
                    const next = prev.map(h => {
                        const hLoc = String(h["Location "] || h.Location || h["Locality Site Location"] || '').trim().toLowerCase();
                        const hFacing = String(h.Facing || h["Traffic View"] || '').trim().toLowerCase();
                        const isMatch = (h === hoarding) ||
                            (targetId && (h._SiteID === targetId || h.UniqueID === targetId)) ||
                            (targetSL && String(h.SL || h['S. No.'] || '').trim() === String(targetSL).trim() && (!targetFacingLow || !hFacing || hFacing === targetFacingLow)) ||
                            (targetLoc && hLoc === targetLoc && (!targetFacingLow || !hFacing || hFacing === targetFacingLow));
                        if (isMatch) {
                            return { ...h, History: [newAudit, ...(h.History || [])] };
                        }
                        return h;
                    });
                    try {
                        localStorage.setItem('hoardings_cache', JSON.stringify(next));
                    } catch {}
                    return next;
                });

                successCount++;
            }
            
            if (successCount > 0) {
                appToast.success(`${successCount} Audit Photo(s) Added Successfully!`);
            }
        } catch (err) {
            console.error("Audit batch upload error:", err);
            appToast.error("Error adding audit photo: " + err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleCopyLink = () => {
        const cityStr = String(hoarding.City || hoarding.city || 'all').toLowerCase();
        const siteLoc = hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"] || decodedSiteName || 'Site';
        const auditLink = `${window.location.origin}/audit/${cityStr}/${encodeURIComponent(siteLoc)}`;
        navigator.clipboard.writeText(auditLink);
        setCopySuccess(true);
        setTimeout(() => setCopySuccess(false), 2000);
    };

    const handleDeleteHistoryItem = async (imageUrl, rawUrl = null) => {
        if (!isAdmin) return;
        const confirmed = await appConfirm({
            title: "Delete Audit Photo?",
            message: "Are you sure you want to delete this specific audit photo?",
            bullets: [
                "This photo will be permanently removed from this site's audit history.",
                "The change will sync immediately to Google Cloud."
            ],
            confirmText: "Delete Photo",
            cancelText: "Cancel",
            type: "danger"
        });
        if (!confirmed) return;

        // 1. Immediately persist deletion & remove from UI
        addDeletedHistoryUrl(imageUrl);
        if (rawUrl) addDeletedHistoryUrl(rawUrl);
        const direct = getDirectDriveLink(imageUrl);
        if (direct) addDeletedHistoryUrl(direct);

        setDeletedHistoryUrls(prev => {
            const next = new Set(prev);
            next.add(imageUrl);
            if (rawUrl) next.add(rawUrl);
            if (direct) next.add(direct);
            return next;
        });

        // Optimistic instant delete: Update local state & caches immediately with zero UI delay
        try {
            const siteLocName = hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"] || decodedSiteName || '';
            const targetSL = hoarding.SL || hoarding['S. No.'] || hoarding['SL NO'] || '';
            const siteId = hoarding._SiteID || hoarding.UniqueID || hoarding['Unique ID'] || '';

            // 2. Remove from local browser history (sessionStorage & localStorage)
            removeSiteHistory(hoarding, imageUrl);
            if (rawUrl && rawUrl !== imageUrl) {
                removeSiteHistory(hoarding, rawUrl);
            }

            // 3. Update React hoardings state & local cache
            setHoardings(prev => {
                const next = prev.map(h => {
                    const isMatch = (targetSL && String(h.SL || h['S. No.'] || h['SL NO'] || '').trim() === String(targetSL).trim()) ||
                                    (siteId && (h._SiteID === siteId || h.UniqueID === siteId)) ||
                                    (siteLocName && (h["Location "] === siteLocName || h.Location === siteLocName || h["Locality Site Location"] === siteLocName));
                    if (isMatch) {
                        const currentHist = Array.isArray(h.History) ? h.History : parseHistoryString(h.ExecutionHistory || h.History || '');
                        const updatedHist = currentHist.filter(item => {
                            const url = typeof item === 'object' ? (item.url || item.preview || '') : item;
                            return url !== imageUrl && getDirectDriveLink(url) !== getDirectDriveLink(imageUrl);
                        });
                        const updatedExecutionHistory = updatedHist.map(item => {
                            const u = typeof item === 'object' ? (item.url || item.preview || '') : item;
                            const t = typeof item === 'object' ? (item.timestamp || Date.now()) : Date.now();
                            const g = typeof item === 'object' && item.gps ? `|${item.gps}` : '';
                            return `${u}|${t}${g}`;
                        }).join(',');

                        return {
                            ...h,
                            History: updatedHist,
                            ExecutionHistory: updatedExecutionHistory
                        };
                    }
                    return h;
                });
                try {
                    localStorage.setItem('hoardings_cache', JSON.stringify(next));
                    localStorage.setItem('last_hoardings_update', Date.now().toString());
                } catch {}
                return next;
            });

            // 4. Background fire-and-forget sync to Google Apps Script / Sheet backend (zero UI freeze)
            syncToGoogleSheet({
                action: 'deleteHistoryItem',
                siteName: siteLocName,
                sl: targetSL,
                siteId: siteId,
                imageUrl: imageUrl
            }, 0).catch(err => console.warn('Remote history delete notice:', err));

        } catch (err) {
            console.error("Error deleting history item:", err);
            appToast.error("Error deleting history item: " + err.message);
        }
    };


    React.useEffect(() => {
        if (isEditModalOpen || isPhotoActionModalOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = 'unset';
        }
    }, [isEditModalOpen, isPhotoActionModalOpen]);

    if (!hoarding) {
        return (
            <div className="container" style={{ padding: '100px 0', textAlign: 'center' }}>
                <h2>Hoarding not found</h2>
                <button onClick={() => navigate(-1)} className="btn-primary">Go Back</button>
            </div>
        );
    }

    const imageUrl = getImageUrl(hoarding);
    const status = (hoarding.STATUS || 'Available').trim().toLowerCase();

    return (
        <>
            <ImageLightbox
                imageUrl={previewImage}
                alt={hoarding["Location "]}
                onClose={() => setPreviewImage('')}
                onDownload={previewImage === imageUrl ? () => downloadHoardingImage(hoarding) : null}
            />
            {/* Photo Action Choice Modal */}
            {isPhotoActionModalOpen && (
                <div className="modal-overlay" style={{ zIndex: 10002 }}>
                    <div className="modal-card action-choice-modal animate-in">
                        <div className="modal-header">
                            <h3>Select Photo Action</h3>
                            <button onClick={() => { setIsPhotoActionModalOpen(false); setPendingFile(null); }}><X size={20} /></button>
                        </div>
                        <div className="modal-body choice-body">
                            {pendingFile && pendingPreviewUrl && (
                                <div className="choice-preview">
                                    <img src={pendingPreviewUrl} alt="Pending" />
                                    <p>How would you like to use this photo?</p>
                                </div>
                            )}
                            <div className="choice-btns">
                                <button className="choice-btn history" onClick={() => handlePhotoChoice('history')}>
                                    <div className="choice-icon"><Clock size={20} /></div>
                                    <div className="choice-text">
                                        <span>Archive Old & Update</span>
                                        <small>Save current photo to history before replacing</small>
                                    </div>
                                </button>
                                <button className="choice-btn master" onClick={() => handlePhotoChoice('master')}>
                                    <div className="choice-icon"><Camera size={20} /></div>
                                    <div className="choice-text">
                                        <span>Just Update Photo</span>
                                        <small>Directly replace the main photo</small>
                                    </div>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            <div className="detail-page container animate-in">
                {isAdmin && (
                    <div className="admin-quick-actions">
                        <div className="admin-status-bar">
                            <div className="admin-meta">
                                <ShieldCheck size={16} />
                                <span>Admin Mode Active</span>
                            </div>
                            <div className="admin-btns">
                                <button className="admin-btn edit" onClick={openEditModal}>
                                    <Edit3 size={16} /> Edit Asset Details
                                </button>
                                <button className="admin-btn delete" onClick={handleDeleteAsset}>
                                    <Trash2 size={16} /> Delete Site
                                </button>
                            </div>
                        </div>
                    </div>
                )}
                <Helmet>
                    <title>{hoarding["Location "]} | Billboard Ads in {hoarding.City}</title>
                    <meta name="description" content={`Book this premium ${hoarding["Media"]} at ${hoarding["Area"]}, ${hoarding.City}. Size: ${hoarding.Width}x${hoarding.Height}ft. Targeted reach for your brand in ${hoarding.City}.`} />
                    <meta name="keywords" content={`hoarding, billboard, advertising, ${hoarding.City}, ${hoarding["Area"]}, outdoor media`} />
                </Helmet>

                <div className="detail-nav-header">
                    <button onClick={() => navigate(-1)} className="back-btn" aria-label="Go back">
                        <ChevronLeft size={20} />
                    </button>
                    <nav className="site-identity" aria-label="Breadcrumb">
                        <span className="city-tag">{hoarding.City}</span>
                        <span className="separator">/</span>
                        <span className="locality-tag">{hoarding["Area"]}</span>
                    </nav>
                    <div className="header-actions">
                        <button type="button" className="action-circle" onClick={handleShareSite} aria-label="Share site" title="Share site">
                            <Share2 size={18} />
                        </button>
                        <button
                            type="button"
                            className={`action-circle ${isFavorite ? 'active' : ''}`}
                            onClick={handleToggleFavorite}
                            aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                            style={isFavorite ? { color: '#ef4444', borderColor: '#fecaca', background: '#fef2f2' } : undefined}
                        >
                            <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} />
                        </button>
                    </div>
                </div>

                <div className="detail-layout" role="main">
                    <div className="detail-main">
                        <article className="hero-visual-wrapper photo-editable-wrapper" onDoubleClick={() => setPreviewImage(imageUrl)}>
                            <DriveImage
                                src={imageUrl}
                                alt={`Advertising site at ${hoarding["Location "]}`}
                                className="hero-media"
                                loading="eager"
                                thumbnailSize="w1200"
                            />
                            <label className="photo-edit-overlay">
                                <Camera size={32} />
                                <span>Update Site Photo</span>
                                <input
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    style={{ display: 'none' }}
                                    onChange={(e) => {
                                        if (e.target.files[0]) {
                                            setPendingFile(e.target.files[0]);
                                            setIsPhotoActionModalOpen(true);
                                        }
                                    }}
                                />
                            </label>
                            <div className="visual-badge">
                                <ShieldCheck size={16} /> Verified Asset
                            </div>
                            <button
                                type="button"
                                className="visual-download-btn"
                                onClick={() => downloadHoardingImage(hoarding)}
                                title="Download image"
                                aria-label="Download hoarding image"
                            >
                                <Download size={18} /> Download Image
                            </button>
                        </article>

                        <section className="content-intro">
                            <h1>{hoarding["Location "]}</h1>

                            {siblingFaces.length > 1 && (
                                <div className="sibling-faces-bar" style={{
                                    display: 'flex',
                                    gap: '8px',
                                    flexWrap: 'wrap',
                                    margin: '12px 0 16px 0',
                                    alignItems: 'center'
                                }}>
                                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                                        Site Faces ({siblingFaces.length}):
                                    </span>
                                    {siblingFaces.map((sf, sidx) => {
                                        const isCurrent = sf === hoarding || (sf.SL && hoarding.SL && String(sf.SL) === String(hoarding.SL)) || (sf._SiteID && hoarding._SiteID && sf._SiteID === hoarding._SiteID);
                                        const sfFacing = sf.Facing || sf['Traffic View'] || `Face ${sidx + 1}`;
                                        const sfSL = sf.SL || sf['S. No.'] || '';
                                        return (
                                            <button
                                                key={sidx}
                                                type="button"
                                                onClick={() => {
                                                    const params = new URLSearchParams(searchParams);
                                                    if (sfSL) params.set('sl', sfSL);
                                                    if (sf.Facing) params.set('facing', sf.Facing);
                                                    if (sf._SiteID) params.set('id', sf._SiteID);
                                                    navigate({ search: params.toString() });
                                                }}
                                                style={{
                                                    padding: '6px 14px',
                                                    borderRadius: '20px',
                                                    fontSize: '0.82rem',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    border: isCurrent ? '2px solid #4f46e5' : '1px solid #e2e8f0',
                                                    background: isCurrent ? '#ede9fe' : '#ffffff',
                                                    color: isCurrent ? '#4338ca' : '#475569',
                                                    boxShadow: isCurrent ? '0 2px 8px rgba(79, 70, 229, 0.2)' : 'none',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    transition: 'all 0.2s ease'
                                                }}
                                            >
                                                <span>{sfFacing}</span>
                                                {sfSL && <span style={{ opacity: 0.7, fontSize: '0.74rem' }}>(SL #{sfSL})</span>}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                            
                            {/* 🕒 BOOKING STATUS LOGIC */}
                            <div className={`booking-status-card ${status}`}>
                                <div className="status-indicator">
                                    <div className="dot"></div>
                                    <span>Currently {status.charAt(0).toUpperCase() + status.slice(1)}</span>
                                </div>
                                {(status === 'occupied' || status === 'booked') && (
                                    <div className="booking-details-inline animate-in">
                                        <div className="booking-item">
                                            <ShieldCheck size={16} />
                                            <span>Reserved for <strong>{hoarding.BookedBy || 'Elite Client'}</strong></span>
                                        </div>
                                        {hoarding.BookingEnd && (() => {
                                            const parsedEnd = parseBookingDate(hoarding.BookingEnd);
                                            const endLabel = parsedEnd && !isNaN(parsedEnd.getTime())
                                                ? parsedEnd.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                                                : hoarding.BookingEnd;
                                            return (
                                                <div className="booking-item">
                                                    <Calendar size={16} />
                                                    <span>Available after: <strong>{endLabel}</strong></span>
                                                </div>
                                            );
                                        })()}
                                    </div>
                                )}
                            </div>

                            <p className="detailed-desc">
                                This premium {hoarding["Media"]} is strategically positioned in <strong>{hoarding["Area"]}</strong>, capturing heavy commuters and high-intent shoppers. With a massive visibility area of {hoarding["Total SQ.ft"]} sq. ft, your brand gains an authoritative stance in the heart of {hoarding.City}.
                            </p>
                        </section>

                        <section className="spec-grid-premium">
                            <div className="spec-box">
                                <div className="icon-wrap" aria-hidden="true"><Maximize2 size={20} /></div>
                                <div className="text-wrap">
                                    <span className="label">Dimensions</span>
                                    <span className="value">{hoarding.Width}ft x {hoarding.Height}ft</span>
                                </div>
                            </div>
                            <div className="spec-box">
                                <div className="icon-wrap" aria-hidden="true"><Lightbulb size={20} /></div>
                                <div className="text-wrap">
                                    <span className="label">Media Format</span>
                                    <span className="value">{hoarding["Media Format (Front Lit / Back Lit / Non Lit)"]}</span>
                                </div>
                            </div>
                            <div className="spec-box">
                                <div className="icon-wrap" aria-hidden="true"><Layers size={20} /></div>
                                <div className="text-wrap">
                                    <span className="label">Site Category</span>
                                    <span className="value">{hoarding["Site Category"]}</span>
                                </div>
                            </div>
                            <div className="spec-box">
                                <div className="icon-wrap" aria-hidden="true"><MapPin size={20} /></div>
                                <div className="text-wrap">
                                    <span className="label">Coordinates</span>
                                    <span className="value">{hoarding.Latitude}, {hoarding.Longitude}</span>
                                </div>
                            </div>
                        </section>

                        <section className="traffic-story">
                            <h3>Traffic Visibility Story</h3>
                            <div className="story-container">
                                <div className="node">
                                    <span className="node-lbl">Capturing from</span>
                                    <span className="node-val">{hoarding["Traffic From"]}</span>
                                </div>
                                <div className="node-line" aria-hidden="true">
                                    <div className="arrow-head"></div>
                                </div>
                                <div className="node">
                                    <span className="node-lbl">Heading towards</span>
                                    <span className="node-val">{hoarding["Traffic To"]}</span>
                                </div>
                            </div>
                        </section>

                        {activeHistory && activeHistory.length > 0 && (
                            <section id="site-history" className="execution-gallery animate-in" style={{ marginTop: '56px' }}>
                                <div className="gallery-header" style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                    <div>
                                        <h3 style={{ fontSize: '1.4rem', color: 'var(--text-dark)', fontWeight: '800' }}>Live Verification Updates</h3>
                                        <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: '4px' }}>Proof of campaign execution and physical site audits.</p>
                                    </div>
                                    <div className="update-status-pill">
                                        <Clock size={14} /> {activeHistory.length} Live Records
                                    </div>
                                </div>

                                <div className="history-cards-grid">
                                    {(activeHistory || []).map((item, idx) => {
                                        const rawUrl = typeof item === 'object' ? item.url : item;
                                        const finalUrl = getDirectDriveLink(rawUrl) || rawUrl;
                                        // Accept either a numeric timestamp or an ISO date string,
                                        // so entries that only carry `date` still render a real date.
                                        const rawTime = typeof item === 'object' ? (item.timestamp || item.date) : null;
                                        const parsedTime = Number(rawTime) || Date.parse(rawTime || '') || 0;
                                        const finalTime = parsedTime > 0 ? parsedTime : null;
                                        
                                        return (
                                            <div key={idx} className="audit-card">
                                                <div 
                                                    className="audit-card-media" 
                                                    onClick={() => setPreviewImage(finalUrl)}
                                                    style={{ cursor: 'pointer' }}
                                                    title="Click to view full photo preview"
                                                >
                                                    <DriveImage src={finalUrl} alt={`Audit Update ${idx + 1}`} />
                                                    <div className="audit-card-hover-overlay">
                                                        <Maximize2 size={22} color="#ffffff" />
                                                        <span>View Photo</span>
                                                    </div>
                                                    {isAdmin && (
                                                        <button 
                                                            className="delete-item-btn" 
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleDeleteHistoryItem(finalUrl, rawUrl);
                                                            }}
                                                            title="Delete this update"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    )}
                                                    {idx === 0 && finalTime ? (
                                                        <span className="audit-badge latest">LATEST AUDIT</span>
                                                    ) : (
                                                        <span className="audit-badge past">PAST UPDATE</span>
                                                    )}
                                                </div>
                                                <div className="audit-card-body">
                                                    <div className="audit-meta" style={{ justifyContent: 'space-between' }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                            <Calendar size={14} />
                                                            <span className="audit-date">
                                                                {finalTime 
                                                                    ? new Date(finalTime).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) 
                                                                    : 'Verified Date Unknown'}
                                                            </span>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewImage(finalUrl)}
                                                            style={{
                                                                background: 'none',
                                                                border: 'none',
                                                                color: '#4f46e5',
                                                                fontWeight: 700,
                                                                fontSize: '0.78rem',
                                                                cursor: 'pointer',
                                                                display: 'inline-flex',
                                                                alignItems: 'center',
                                                                gap: '3px',
                                                                padding: '2px 6px',
                                                                borderRadius: '4px'
                                                            }}
                                                            title="View full photo"
                                                        >
                                                            View <ExternalLink size={12} />
                                                        </button>
                                                    </div>
                                                    {typeof item === 'object' && item.gps && (
                                                        <a 
                                                            href={`https://www.google.com/maps?q=${item.gps.replace(/\s+/g, '')}`} 
                                                            target="_blank" 
                                                            rel="noopener noreferrer"
                                                            className="audit-meta"
                                                            style={{ color: '#2563eb', textDecoration: 'none', fontSize: '0.8rem', marginTop: '4px' }}
                                                        >
                                                            <MapPin size={14} />
                                                            <span>📍 {item.gps}</span>
                                                        </a>
                                                    )}
                                                    <div className="audit-status-strip">
                                                        <ShieldCheck size={14} />
                                                        <span>Verified Capture</span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        )}
                    </div>

                    <aside className="detail-sidebar">
                        <div className="pricing-card-premium animate-in" style={{ animationDelay: '0.2s' }}>
                            <div className="card-top">
                                <div className="price-info">
                                    <span className="price-lbl">Monthly Exposure Rate</span>
                                    <div className="price-val">{Number(hoarding["Rental Per Month"]).toLocaleString()}<span> /mo</span></div>
                                    <p className="gst">*GST extra as applicable</p>
                                </div>
                                <div className={`status-pill-detail ${status}`} role="status">
                                    {status.toUpperCase()}
                                </div>
                            </div>

                            <div className="booking-actions">
                                <a
                                    href="tel:+919569528771"
                                    className="call-enquiry-btn-large"
                                >
                                    <Phone size={20} fill="currentColor" /> Call for Booking & Rates
                                </a>

                                <label className="audit-upload-btn-sidebar">
                                    <Camera size={18} /> Add Site Audit Photo(s)
                                    <input 
                                        type="file" 
                                        multiple
                                        accept="image/*" 
                                        capture="environment" 
                                        style={{ display: 'none' }} 
                                        onChange={(e) => handleAddAuditPhoto(e.target.files)} 
                                    />
                                </label>

                                <button className="location-btn-large" onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${hoarding.Latitude},${hoarding.Longitude}`, '_blank')}>
                                    <MapPin size={18} /> View Accurate Map Location
                                </button>
                                <div className="share-actions-group">
                                    <button 
                                        className={`location-btn-large copy ${copySuccess ? 'success' : ''}`} 
                                        onClick={handleCopyLink}
                                        style={{ width: '100%' }}
                                    >
                                        {copySuccess ? <Check size={18} /> : <Copy size={18} />}
                                        {copySuccess ? 'Audit Link Copied!' : 'Copy Site Audit Link'}
                                    </button>
                                </div>
                            </div>

                            <div className="sidebar-footer-info">
                                <div className="info-line">
                                    <div className="dot available"></div>
                                    <span>Site Visit: Available on Request</span>
                                </div>
                                <div className="info-line">
                                    <div className="dot active"></div>
                                    <span>Audited Audience Measurement</span>
                                </div>
                                <div className="info-line">
                                    <div className="dot shield"></div>
                                    <span>Verified by Site Audit Team</span>
                                </div>
                            </div>
                        </div>


                    </aside>
                </div>
            </div>

            {/* Edit Modal Re-implemented for Detail View */}
            {isEditModalOpen && (
                <div className="modal-overlay">
                    <div className="modal-card wide-modal">
                        <div className="modal-header">
                            <h3>Edit: {hoarding["Location "]}</h3>
                            <button onClick={() => setIsEditModalOpen(false)}><X size={20} /></button>
                        </div>
                        <form onSubmit={handleEditAsset}>
                            <div className="modal-body">
                                <div className="crud-form">
                                    <div className="form-row three-cols">
                                        <div className="form-group span-two">
                                            <label>Location</label>
                                            <input 
                                                value={formData["Location "] ?? formData.Location ?? formData["Locality Site Location"] ?? ''} 
                                                onChange={(e) => setFormData({ 
                                                    ...formData, 
                                                    "Location ": e.target.value,
                                                    Location: e.target.value,
                                                    "Locality Site Location": e.target.value
                                                })} 
                                            />
                                        </div>
                                        <div className="form-group">
                                            <label>City</label>
                                            <input 
                                                value={formData.City ?? formData.city ?? ''} 
                                                onChange={(e) => setFormData({ 
                                                    ...formData, 
                                                    City: e.target.value,
                                                    city: e.target.value
                                                })} 
                                            />
                                        </div>
                                    </div>

                                    <div className="form-row three-cols">
                                        <div className="form-group">
                                            <label>Locality</label>
                                            <input 
                                                value={formData.Locality ?? formData.Area ?? ''} 
                                                onChange={(e) => setFormData({ 
                                                    ...formData, 
                                                    Locality: e.target.value,
                                                    Area: e.target.value
                                                })} 
                                            />
                                        </div>
                                        <div className="form-group">
                                            <label>Media Format</label>
                                            <input 
                                                value={formData["Media Format (Front Lit / Back Lit / Non Lit)"] ?? formData["Media Format"] ?? formData["Media Type"] ?? ''} 
                                                onChange={(e) => setFormData({ 
                                                    ...formData, 
                                                    "Media Format (Front Lit / Back Lit / Non Lit)": e.target.value,
                                                    "Media Format": e.target.value,
                                                    "Media Type": e.target.value
                                                })} 
                                            />
                                        </div>
                                        <div className="form-group">
                                            <label>Size</label>
                                            <input 
                                                value={formData["Size (Large/Medium/Small)"] ?? formData["Size (Large/ Medium/ Small)"] ?? formData.Size ?? ''} 
                                                onChange={(e) => setFormData({ 
                                                    ...formData, 
                                                    "Size (Large/Medium/Small)": e.target.value,
                                                    "Size (Large/ Medium/ Small)": e.target.value,
                                                    Size: e.target.value
                                                })} 
                                            />
                                        </div>
                                    </div>

                                    <div className="form-row three-cols">
                                        <div className="form-group">
                                            <label>Monthly Cost (INR)</label>
                                            <input 
                                                type="number" 
                                                value={formData["Avg Monthly Cost (INR)"] ?? formData["Rental Per Month"] ?? formData["Avg. monthly Cost"] ?? formData.Price ?? ''} 
                                                onChange={(e) => setFormData({ 
                                                    ...formData, 
                                                    "Avg Monthly Cost (INR)": e.target.value,
                                                    "Rental Per Month": e.target.value,
                                                    "Avg. monthly Cost": e.target.value,
                                                    Price: e.target.value
                                                })} 
                                            />
                                        </div>
                                        <div className="form-group">
                                            <label>Latitude</label>
                                            <input value={formData.Latitude ?? ''} onChange={(e) => setFormData({ ...formData, Latitude: e.target.value })} />
                                        </div>
                                        <div className="form-group">
                                            <label>Longitude</label>
                                            <input value={formData.Longitude ?? ''} onChange={(e) => setFormData({ ...formData, Longitude: e.target.value })} />
                                        </div>
                                    </div>

                                    <div className="form-row three-cols">
                                        <div className="form-group">
                                            <label>Site Category</label>
                                            <input value={formData["Site Category"] || ''} onChange={(e) => setFormData({ ...formData, ["Site Category"]: e.target.value })} />
                                        </div>
                                        <div className="form-group">
                                            <label>Traffic From</label>
                                            <input value={formData["Traffic From"] || ''} onChange={(e) => setFormData({ ...formData, ["Traffic From"]: e.target.value })} />
                                        </div>
                                        <div className="form-group">
                                            <label>Traffic To</label>
                                            <input value={formData["Traffic To"] || ''} onChange={(e) => setFormData({ ...formData, ["Traffic To"]: e.target.value })} />
                                        </div>
                                    </div>

                                    <div className="form-row three-cols booking-section" style={{ 
                                        background: 'rgba(108, 93, 211, 0.05)', 
                                        padding: '15px', 
                                        borderRadius: '12px',
                                        border: '1px solid rgba(108, 93, 211, 0.1)',
                                        margin: '10px 0 20px'
                                    }}>
                                        <div className="form-group">
                                            <label>Status</label>
                                            <select 
                                                value={formData.STATUS || 'Available'} 
                                                onChange={e => setFormData({...formData, STATUS: e.target.value})}
                                                style={{ padding: '10px', borderRadius: '8px', border: '1px solid #ddd' }}
                                            >
                                                <option value="Available">Available</option>
                                                <option value="Booked">Booked</option>
                                                <option value="Occupied">Occupied</option>
                                                <option value="Disabled">Disabled</option>
                                            </select>
                                        </div>
                                        
                                        {(formData.STATUS === 'Occupied' || formData.STATUS === 'Booked') && (
                                            <>
                                                <div className="form-group">
                                                    <label>Client Name</label>
                                                    <input 
                                                        value={formData.BookedBy || ''} 
                                                        onChange={e => setFormData({...formData, BookedBy: e.target.value})}
                                                        placeholder="e.g. Samsung"
                                                    />
                                                </div>
                                                <div className="form-group">
                                                    <label>Booking Start Date</label>
                                                    <input 
                                                        type="date"
                                                        value={formData.BookingStart || ''} 
                                                        onChange={e => setFormData({...formData, BookingStart: e.target.value})}
                                                    />
                                                </div>
                                                <div className="form-group">
                                                    <label>Booking End Date</label>
                                                    <input 
                                                        type="date"
                                                        value={formData.BookingEnd || ''} 
                                                        onChange={e => setFormData({...formData, BookingEnd: e.target.value})}
                                                    />
                                                </div>
                                            </>
                                        )}
                                    </div>

                                    <div className="form-group full-width">
                                        <label>New Site Photo (Optional)</label>
                                        <div className="file-drop-zone" style={{ minHeight: '100px' }}>
                                            <label style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                                                <Upload size={24} />
                                                <span>{selectedAssetFile ? selectedAssetFile.name : 'Click to Change Photo'}</span>
                                                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => setSelectedAssetFile(e.target.files[0])} />
                                            </label>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div className="modal-footer" style={{ justifyContent: 'flex-end', gap: '12px' }}>
                                <button type="button" className="btn-secondary" onClick={() => setIsEditModalOpen(false)}>Cancel</button>
                                <button type="submit" className="btn-primary" disabled={isLoading} style={{ padding: '12px 24px', borderRadius: '12px', background: '#6c5dd3', color: 'white', border: 'none', fontWeight: '700' }}>
                                    {isLoading ? 'Updating...' : 'Save Changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {isLoading && !isEditModalOpen && (
                <div className="modal-overlay" style={{ zIndex: 10001 }}>
                    <div className="stat-card" style={{ background: 'white', padding: '40px', borderRadius: '20px', textAlign: 'center' }}>
                        <Loader2 className="animate-spin" size={48} color="#6c5dd3" />
                        <h3 style={{ marginTop: '20px' }}>Processing Asset...</h3>
                    </div>
                </div>
            )}
        </>
    );
};

export default HoardingDetail;
