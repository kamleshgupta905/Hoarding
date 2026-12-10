import React from 'react';
import { motion } from 'motion/react';
import {
    Plus, Sparkles, RefreshCw, XCircle, Trash2, CheckCircle,
    ChevronDown, ExternalLink, UploadCloud
} from 'lucide-react';
import { appConfirm } from '../ToastContext';
import { extractSiteCoordinates } from '../../services/aiService';
import { calculateDistance } from '../../services/geoService';
import { getImageUrl } from '../../services/dataService';
import './AdminPhotoMode.css';

const staffDailyStatus = {
    AUTO_APPROVED: 'Auto-updated',
    APPROVED: 'Photo updated',
    HISTORY_ONLY: 'Saved to History',
    REVIEW_REQUIRED: 'Needs review',
};

const AdminAiToolsTab = ({
    isDragging,
    onDragOver,
    onDragLeave,
    onDrop,
    dailyUploadMode,
    setDailyUploadMode,
    handleDailyImageSelect,
    displayDailyImages,
    staffDailyPhotos,
    onPreviewStaffPhoto,
    onOpenStaffReview,
    onRemoveStaffPhoto,
    processImagesWithAI,
    isBatchRematchingDaily,
    reMatchAllMultiFacingCards,
    expandedDailyCards,
    setExpandedDailyCards,
    dumpUnmatchedImages,
    showToast,
    handleClearAllDailyImages,
    handleRejectDailyImage,
    removeDailyImage,
    getSafeStringUrl,
    isNonBlobUrl,
    getPersistentProofUrl,
    setDailyImages,
    triggerAutoUpload,
    hoardings,
    reMatchMultiFacingCard,
    handleConfirmAndSync,
    toggleDailyCardExpand,
    navigate
}) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="dashboard-view"
        >
            <section aria-labelledby="daily-staff-photos" className="staff-daily-photos">
                <h2 id="daily-staff-photos">Staff photos</h2>
                {staffDailyPhotos.length === 0 && <p>No staff photos in Daily Updates yet.</p>}
                <div className="admin-photo-grid">
                    {staffDailyPhotos.map(upload => (
                        <article key={upload.UploadId} className="admin-photo-card">
                            <button type="button" className="admin-photo-preview" aria-label="Open staff photo" onClick={() => onPreviewStaffPhoto(upload)}>
                                <img src={getImageUrl(upload)} alt="GPS-stamped staff photo" loading="lazy" />
                            </button>
                            <div className="admin-photo-details">
                                <strong>{staffDailyStatus[upload.Status] || upload.Status}</strong>
                                <span>{upload.ApprovedSite || (upload.SuggestedSite ? `Suggested site: ${upload.SuggestedSite}` : 'Site confirmation needed')}</span>
                                {upload.MatchedSiteId && <span>Site ID {upload.MatchedSiteId}</span>}
                                <span>{upload.CapturedAt ? new Date(upload.CapturedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : ''}
                                    {upload.SuggestedDistanceM !== '' && upload.SuggestedDistanceM != null && ` · ${upload.SuggestedDistanceM} m`}</span>
                                <div className="admin-photo-actions">
                                    {upload.Status === 'REVIEW_REQUIRED' && <button type="button" className="admin-photo-refresh" onClick={onOpenStaffReview}>Open Review</button>}
                                    <button type="button" className="admin-photo-delete" onClick={() => onRemoveStaffPhoto(upload)}><Trash2 size={15} /> Delete</button>
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            </section>
            <div
                className={`upload-zone-container ${isDragging ? 'dragging' : ''}`}
                onDragOver={onDragOver}
                onDragLeave={onDragLeave}
                onDrop={onDrop}
            >
                {/* 🎯 Pre-Upload Mode Selector */}
                <div className="daily-preupload-mode-container" style={{
                    margin: '0 0 14px',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    padding: '10px 14px',
                    textAlign: 'left'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', fontWeight: '700', color: '#1e293b' }}>
                            <span>🎯</span>
                            <span>Select Upload Mode (Choose before uploading images):</span>
                        </div>
                        <span style={{ fontSize: '0.70rem', color: '#64748b', fontWeight: '600' }}>
                            {dailyUploadMode === 'replace_master'
                                ? '🔄 New image becomes Main, old archived in History'
                                : '📁 New image saved only to History as proof'}
                        </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '8px' }}>
                        {/* Option 1: History Only */}
                        <label
                            onClick={() => {
                                setDailyUploadMode('history_only');
                                try { localStorage.setItem('adh_daily_upload_mode', 'history_only'); } catch { /* ignore storage errors */ }
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '8px',
                                padding: '8px 12px',
                                borderRadius: '7px',
                                cursor: 'pointer',
                                border: dailyUploadMode === 'history_only' ? '1.5px solid #10b981' : '1px solid #cbd5e1',
                                background: dailyUploadMode === 'history_only' ? '#ecfdf5' : '#ffffff',
                                transition: 'all 0.18s ease',
                                boxShadow: dailyUploadMode === 'history_only' ? '0 1px 4px rgba(16, 185, 129, 0.15)' : 'none'
                            }}
                        >
                            <input
                                type="radio"
                                name="dailyUploadMode"
                                checked={dailyUploadMode === 'history_only'}
                                onChange={() => {}}
                                style={{ marginTop: '2px', accentColor: '#10b981', width: '13px', height: '13px' }}
                            />
                            <div>
                                <div style={{ fontWeight: '700', fontSize: '0.79rem', color: dailyUploadMode === 'history_only' ? '#065f46' : '#1e293b' }}>
                                    📁 Daily Audit Proof (Default)
                                </div>
                                <div style={{ fontSize: '0.70rem', color: '#64748b', marginTop: '2px', lineHeight: 1.3 }}>
                                    <strong>New photo saved to History.</strong> Main inventory photo remains unchanged (for routine inspection).
                                </div>
                            </div>
                        </label>

                        {/* Option 2: Replace Master */}
                        <label
                            onClick={() => {
                                setDailyUploadMode('replace_master');
                                try { localStorage.setItem('adh_daily_upload_mode', 'replace_master'); } catch { /* ignore storage errors */ }
                            }}
                            style={{
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '8px',
                                padding: '8px 12px',
                                borderRadius: '7px',
                                cursor: 'pointer',
                                border: dailyUploadMode === 'replace_master' ? '1.5px solid #6366f1' : '1px solid #cbd5e1',
                                background: dailyUploadMode === 'replace_master' ? '#eef2ff' : '#ffffff',
                                transition: 'all 0.18s ease',
                                boxShadow: dailyUploadMode === 'replace_master' ? '0 1px 4px rgba(99, 102, 241, 0.15)' : 'none'
                            }}
                        >
                            <input
                                type="radio"
                                name="dailyUploadMode"
                                checked={dailyUploadMode === 'replace_master'}
                                onChange={() => {}}
                                style={{ marginTop: '2px', accentColor: '#6366f1', width: '13px', height: '13px' }}
                            />
                            <div>
                                <div style={{ fontWeight: '700', fontSize: '0.79rem', color: dailyUploadMode === 'replace_master' ? '#3730a3' : '#1e293b' }}>
                                    🔄 New Flex / Campaign Change
                                </div>
                                <div style={{ fontSize: '0.70rem', color: '#64748b', marginTop: '2px', lineHeight: 1.3 }}>
                                    <strong>New photo becomes Main Inventory.</strong> Previous photo is archived in History with date.
                                </div>
                            </div>
                        </label>
                    </div>
                </div>

                <div className="upload-actions-bar">
                    <label className="upload-trigger-btn">
                        <Plus size={15} /> Add Images
                        <input type="file" multiple accept="image/*" onChange={handleDailyImageSelect} style={{ display: 'none' }} />
                    </label>
                    {displayDailyImages.length > 0 && (
                        <button className="ai-process-btn" onClick={() => processImagesWithAI()}>
                            <Sparkles size={15} /> Auto-Detect Sites
                        </button>
                    )}
                    {displayDailyImages.some(img => Array.isArray(img.twinCandidates) && img.twinCandidates.length > 1) && (
                        <button
                            type="button"
                            className="ai-process-btn"
                            disabled={isBatchRematchingDaily}
                            onClick={reMatchAllMultiFacingCards}
                            style={{ background: '#eef2ff', color: '#3730a3', border: '1px solid #a5b4fc', boxShadow: 'none' }}
                            title="Re-verify all cards with multiple adjacent/row facings against Sheet Reference Photos & auto-sync"
                        >
                            <RefreshCw size={14} className={isBatchRematchingDaily ? 'animate-spin' : ''} />
                            {isBatchRematchingDaily ? 'Re-Matching Row...' : 'Re-Match Adjacent Facings'}
                        </button>
                    )}
                    {displayDailyImages.length > 0 && (
                        <button
                            type="button"
                            className="ai-process-btn"
                            onClick={() => {
                                if (expandedDailyCards.size >= displayDailyImages.length) {
                                    setExpandedDailyCards(new Set());
                                } else {
                                    setExpandedDailyCards(new Set(displayDailyImages.map(img => img.id)));
                                }
                            }}
                            style={{ background: '#f8fafc', color: '#4338ca', border: '1px solid #c7d2fe', boxShadow: 'none' }}
                            title="Toggle show/hide all details"
                        >
                            {expandedDailyCards.size >= displayDailyImages.length ? '▲ Collapse All Details' : '▼ Expand All Details'}
                        </button>
                    )}
                    {displayDailyImages.some(img => img.matchFailed && !img.uploaded) && (
                        <button className="ai-process-btn dump-btn" onClick={dumpUnmatchedImages} title="Move unmatched images to dumping log">
                            <XCircle size={15} /> Dump All Red
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={() => {
                            showToast('Refreshing cloud proofs from Google Cloud...', 'info');
                            if (typeof window !== 'undefined') {
                                window.dispatchEvent(new CustomEvent('hoardings:sync-requested'));
                            }
                        }}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: '#ecfdf5',
                            color: '#065f46',
                            border: '1px solid #a7f3d0',
                            padding: '7px 12px',
                            borderRadius: '8px',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            boxShadow: 'none'
                        }}
                        title="Fetch latest photos uploaded from Web or Desktop"
                    >
                        <RefreshCw size={13} />
                        <span>Cloud Synced (Live)</span>
                    </button>
                    {displayDailyImages.length > 0 && (
                        <button
                            type="button"
                            className="ai-process-btn dump-btn"
                            onClick={async () => {
                                const confirmed = await appConfirm({
                                    title: "Clear Daily Uploads?",
                                    message: "Are you sure you want to clear all items from Daily Upload?",
                                    bullets: [
                                        "This will clear the current list from your view.",
                                        "Any unsynced uploads will be discarded."
                                    ],
                                    confirmText: "Clear All",
                                    cancelText: "Cancel",
                                    type: "warning"
                                });
                                if (confirmed) {
                                    handleClearAllDailyImages();
                                    setExpandedDailyCards(new Set());
                                    localStorage.removeItem('adh_daily_proof_images');
                                    showToast("Daily upload list cleared", "info");
                                }
                            }}
                            title="Clear all cards from Daily Upload"
                        >
                            <Trash2 size={15} /> Clear List
                        </button>
                    )}
                </div>

                {displayDailyImages.length > 0 ? (
                    <div className="daily-images-grid">
                        {displayDailyImages.map((img, idx) => {
                            const cardId = img.id || `daily_${idx}`;
                            const isExpanded = expandedDailyCards.has(cardId) || expandedDailyCards.has(idx);
                            return (
                                <div key={cardId} className={`daily-card ${img.uploaded ? 'uploaded' : ''} ${img.matchFailed && !img.uploaded ? 'match-failed' : ''}`} style={{ position: 'relative' }}>
                                    {/* 🚫 Reject Button (Purges from history or restores previous master photo) */}
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleRejectDailyImage(cardId);
                                        }}
                                        title="Reject this upload (Purges from history, or restores previous master photo)"
                                        style={{
                                            position: 'absolute',
                                            top: '8px',
                                            right: '38px',
                                            width: '24px',
                                            height: '24px',
                                            borderRadius: '50%',
                                            background: '#fee2e2',
                                            border: '1.5px solid #ef4444',
                                            color: '#b91c1c',
                                            fontSize: '12px',
                                            fontWeight: 'bold',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            zIndex: 25,
                                            boxShadow: '0 2px 6px rgba(239, 68, 68, 0.25)',
                                            lineHeight: 1,
                                            padding: 0
                                        }}
                                    >
                                        🚫
                                    </button>

                                    {/* ✕ Dismiss Button */}
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            removeDailyImage(cardId);
                                        }}
                                        title="Dismiss card from Daily Updates view"
                                        style={{
                                            position: 'absolute',
                                            top: '8px',
                                            right: '8px',
                                            width: '24px',
                                            height: '24px',
                                            borderRadius: '50%',
                                            background: '#ffffff',
                                            border: '1px solid #e5e7eb',
                                            color: '#64748b',
                                            fontSize: '13px',
                                            fontWeight: 'bold',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            cursor: 'pointer',
                                            zIndex: 25,
                                            boxShadow: '0 2px 6px rgba(0,0,0,0.18)',
                                            lineHeight: 1,
                                            padding: 0
                                        }}
                                    >
                                        ✕
                                    </button>
                                    <div className="daily-images-container">
                                        {(() => {
                                            let displayPreview = '';
                                            try {
                                                const rawPreview = getSafeStringUrl(img?.preview);
                                                if (isNonBlobUrl(rawPreview)) {
                                                    displayPreview = rawPreview;
                                                } else {
                                                    const persistent = getSafeStringUrl(img?.persistentPreview);
                                                    const uploaded = getSafeStringUrl(img?.uploadedUrl);
                                                    displayPreview = isNonBlobUrl(persistent) ? persistent :
                                                        isNonBlobUrl(uploaded) ? uploaded :
                                                            getPersistentProofUrl(img) || rawPreview || '';
                                                }
                                            } catch {
                                                displayPreview = getSafeStringUrl(img?.preview) || '';
                                            }
                                            return (
                                                <div
                                                    className="img-preview"
                                                    title="New Captured Image"
                                                    style={{ position: 'relative', overflow: 'hidden' }}
                                                >
                                                    {displayPreview && (
                                                        <img
                                                            src={displayPreview}
                                                            alt="New Captured Preview"
                                                            style={{
                                                                width: '100%',
                                                                height: '100%',
                                                                objectFit: 'cover',
                                                                display: 'block'
                                                            }}
                                                        />
                                                    )}
                                                    <span className="img-label">NEW</span>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const currentMode = img.uploadMode || dailyUploadMode;
                                                            const nextMode = currentMode === 'replace_master' ? 'history_only' : 'replace_master';
                                                            const updatedCard = { ...img, uploadMode: nextMode };
                                                            setDailyImages(prev => prev.map(item =>
                                                                (item.id === cardId || prev.indexOf(item) === idx) ? updatedCard : item
                                                            ));
                                                            if (img.uploaded || img.matchedLocation || img.sl) {
                                                                triggerAutoUpload(cardId, updatedCard);
                                                            }
                                                        }}
                                                        title="Click to toggle between 'History Only' and 'Replace Main Inventory Photo'"
                                                        style={{
                                                            position: 'absolute',
                                                            top: '8px',
                                                            left: '52px',
                                                            zIndex: 10,
                                                            padding: '2px 7px',
                                                            borderRadius: '4px',
                                                            fontSize: '10px',
                                                            fontWeight: '700',
                                                            border: 'none',
                                                            cursor: 'pointer',
                                                            background: (img.uploadMode || dailyUploadMode) === 'replace_master' ? 'rgba(79, 70, 229, 0.95)' : 'rgba(16, 185, 129, 0.95)',
                                                            color: '#ffffff',
                                                            boxShadow: '0 1px 4px rgba(0,0,0,0.25)'
                                                        }}
                                                    >
                                                        {(img.uploadMode || dailyUploadMode) === 'replace_master' ? '🔄 Replace Main' : '📁 History Only'}
                                                    </button>
                                                    {img?.aiLoading && <div className="ai-spinner-overlay"><div className="spinner"></div></div>}
                                                    {img?.uploaded && <div className="uploaded-overlay"><CheckCircle size={30} color="#4ade80" /></div>}
                                                    {img?.matchFailed && !img?.uploaded && (
                                                        <div className="match-failed-overlay">
                                                            <XCircle size={30} color="#f87171" />
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })()}

                                        {(img.matchedLocation || img.sl || (img.matchedIndex != null && img.matchedIndex >= 0)) && (() => {
                                            const normF = (v) => String(v || '').trim().toLowerCase();
                                            const matchesImgFacing = (h) => !img.facing || normF(h.Facing || h['Traffic View']) === normF(img.facing);
                                            const refSite = (img.matchedIndex != null && img.matchedIndex >= 0 && hoardings[img.matchedIndex]) ||
                                                (img.matchedSiteId && (hoardings.find(h => (h._SiteID === img.matchedSiteId || h.UniqueID === img.matchedSiteId) && matchesImgFacing(h)) || hoardings.find(h => (h._SiteID === img.matchedSiteId || h.UniqueID === img.matchedSiteId)))) ||
                                                (img.sl && (hoardings.find(h => String(h.SL || h['S. No.'] || h['SL NO']).trim() === String(img.sl).trim() && matchesImgFacing(h)) || hoardings.find(h => String(h.SL || h['S. No.'] || h['SL NO']).trim() === String(img.sl).trim()))) ||
                                                (img.matchedLocation && (hoardings.find(h => (h["Locality Site Location"] || h["Location "] || h.Location) === img.matchedLocation && matchesImgFacing(h)) || hoardings.find(h => (h["Locality Site Location"] || h["Location "] || h.Location) === img.matchedLocation)));
                                            const refUrl = refSite?.ImageURL;
                                            const refFacing = refSite?.Facing || refSite?.['Traffic View'] || img.facing || '';
                                            return refUrl ? (
                                                <div className="img-preview ref-image" title={`Old Reference Image: ${refFacing ? `Facing ${refFacing}` : 'Site'}`} style={{ position: 'relative', overflow: 'hidden' }}>
                                                    <img
                                                        src={refUrl}
                                                        alt={`Reference ${refFacing || 'Site'}`}
                                                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                                                    />
                                                    <span className="img-label ref">REF {refFacing ? `(${refFacing})` : ''}</span>
                                                </div>
                                            ) : null;
                                        })()}
                                    </div>

                                    {/* 🧭 Interactive Facing & Meter Selector Bar */}
                                    {(() => {
                                        let candidateSites = [];
                                        if (Array.isArray(img.twinCandidates) && img.twinCandidates.length > 1) {
                                            candidateSites = img.twinCandidates.slice(0, 12).map(t => {
                                                const h = hoardings[t.index] || hoardings.find(site => String(site.SL || site['S. No.'] || '').trim() === String(t.sl).trim());
                                                const numDist = (t.distanceM != null && !isNaN(Number(t.distanceM))) ? Math.round(Number(t.distanceM)) : (img.distanceM != null && !isNaN(Number(img.distanceM)) ? Math.round(Number(img.distanceM)) : null);
                                                return {
                                                    sl: t.sl || h?.SL || h?.['S. No.'] || '',
                                                    index: t.index != null ? t.index : hoardings.indexOf(h),
                                                    facing: t.facing || h?.Facing || h?.['Traffic View'] || 'Standard',
                                                    distanceM: numDist,
                                                    siteName: h ? (h["Locality Site Location"] || h["Location "] || h.Location) : t.siteName,
                                                    siteId: t.siteId || h?._SiteID || h?.UniqueID || ''
                                                };
                                            });
                                        } else {
                                            const curSite = (img.sl && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(img.sl).trim())) ||
                                                (img.matchedIndex != null && hoardings[img.matchedIndex]) ||
                                                (img.matchedLocation && hoardings.find(h => (h["Locality Site Location"] || h["Location "] || h.Location) === img.matchedLocation));
                                            const curIdx = curSite ? hoardings.indexOf(curSite) : -1;
                                            const refLat = img.gpsCoord?.lat ?? extractSiteCoordinates(curSite)?.lat;
                                            const refLng = img.gpsCoord?.lng ?? extractSiteCoordinates(curSite)?.lng;

                                            if (refLat != null && refLng != null && !isNaN(refLat) && !isNaN(refLng)) {
                                                const nearbySites = hoardings
                                                    .map((h, i) => {
                                                        const coords = extractSiteCoordinates(h);
                                                        if (!coords) return null;
                                                        const rawD = calculateDistance({ lat: refLat, lng: refLng }, { lat: coords.lat, lng: coords.lng }, 'meters');
                                                        if (rawD == null || !Number.isFinite(rawD)) return null;
                                                        const d = Math.round(rawD);
                                                        if (d > 300) return null;
                                                        return { h, i, dist: d };
                                                    })
                                                    .filter(Boolean)
                                                    .sort((a, b) => a.dist - b.dist);

                                                if (curSite && curIdx >= 0 && !nearbySites.some(n => n.i === curIdx)) {
                                                    nearbySites.unshift({ h: curSite, i: curIdx, dist: img.distanceM ?? 0 });
                                                }

                                                if (nearbySites.length > 1) {
                                                    candidateSites = nearbySites.slice(0, 12).map(({ h, i, dist }) => ({
                                                        sl: h.SL || h['S. No.'] || h['SL NO'] || '',
                                                        index: i,
                                                        facing: h.Facing || h['Traffic View'] || 'Standard',
                                                        distanceM: dist,
                                                        siteName: h["Locality Site Location"] || h["Location "] || h.Location,
                                                        siteId: h._SiteID || h.UniqueID || ''
                                                    }));
                                                }
                                            }

                                            if (candidateSites.length <= 1 && curSite) {
                                                const curLoc = String(curSite["Locality Site Location"] || curSite["Location "] || curSite.Location || '').trim().toLowerCase();
                                                if (curLoc) {
                                                    const siblings = hoardings
                                                        .map((h, i) => ({ h, i }))
                                                        .filter(({ h }) => {
                                                            const l1 = String(h["Locality Site Location"] || '').trim().toLowerCase();
                                                            const l2 = String(h["Location "] || '').trim().toLowerCase();
                                                            const l3 = String(h.Location || '').trim().toLowerCase();
                                                            return l1 === curLoc || l2 === curLoc || l3 === curLoc;
                                                        });
                                                    if (siblings.length > 1) {
                                                        candidateSites = siblings.slice(0, 12).map(({ h, i }) => ({
                                                            sl: h.SL || h['S. No.'] || h['SL NO'] || '',
                                                            index: i,
                                                            facing: h.Facing || h['Traffic View'] || 'Standard',
                                                            distanceM: img.distanceM || null,
                                                            siteName: h["Locality Site Location"] || h["Location "] || h.Location,
                                                            siteId: h._SiteID || h.UniqueID || ''
                                                        }));
                                                    }
                                                }
                                            }
                                        }

                                        if (candidateSites.length <= 1) return null;

                                        const isFacingChanged = (img.lastSyncedIndex != null && img.matchedIndex != null && img.lastSyncedIndex >= 0 && img.matchedIndex >= 0 && img.lastSyncedIndex !== img.matchedIndex) ||
                                            (img.lastSyncedSl && String(img.lastSyncedSl).trim() !== String(img.sl || '').trim()) ||
                                            (img.lastSyncedFacing && img.facing && String(img.lastSyncedFacing).trim().toLowerCase() !== String(img.facing).trim().toLowerCase());

                                        return (
                                            <div style={{
                                                background: '#f8fafc',
                                                borderTop: '1px solid #e2e8f0',
                                                borderBottom: '1px solid #e2e8f0'
                                            }}>
                                                <div style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    flexWrap: 'wrap',
                                                    gap: '6px',
                                                    padding: '7px 12px'
                                                }}>
                                                    <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#4338ca', flexShrink: 0, display: 'flex', alignItems: 'center', gap: '4px', marginRight: '2px' }}>
                                                        <span>🧭</span>
                                                        <span>Facing:</span>
                                                    </span>
                                                    <button
                                                        type="button"
                                                        disabled={Boolean(img.aiLoading || img.uploading)}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            reMatchMultiFacingCard(cardId, img, true);
                                                        }}
                                                        style={{
                                                            padding: '3px 8px',
                                                            borderRadius: '6px',
                                                            fontSize: '0.70rem',
                                                            fontWeight: 700,
                                                            cursor: (img.aiLoading || img.uploading) ? 'not-allowed' : 'pointer',
                                                            border: '1px solid #818cf8',
                                                            background: '#eef2ff',
                                                            color: '#3730a3',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '4px',
                                                            marginRight: '2px'
                                                        }}
                                                        title="Re-match this photo against all adjacent/row reference photos with AI and sync"
                                                    >
                                                        <RefreshCw size={11} className={img.aiLoading ? 'animate-spin' : ''} />
                                                        <span>{img.aiLoading ? 'Matching...' : 'Re-Match Ref'}</span>
                                                    </button>
                                                    {candidateSites.map((cand, cIdx) => {
                                                        const hasMatchedIndex = img.matchedIndex != null && img.matchedIndex >= 0 && cand.index != null && cand.index >= 0;
                                                        const isCandSelected = hasMatchedIndex
                                                            ? img.matchedIndex === cand.index
                                                            : (Boolean(img.sl && cand.sl && String(img.sl).trim() === String(cand.sl).trim()) &&
                                                                (!img.facing || !cand.facing || String(img.facing).trim().toLowerCase() === String(cand.facing).trim().toLowerCase()));
                                                        return (
                                                            <button
                                                                key={cIdx}
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    const targetSite = hoardings[cand.index] || hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(cand.sl).trim() && (!cand.facing || String(h.Facing || h['Traffic View'] || '').trim().toLowerCase() === String(cand.facing).trim().toLowerCase()));
                                                                    const updates = {
                                                                        matchedIndex: cand.index,
                                                                        sl: cand.sl,
                                                                        matchedSiteId: cand.siteId,
                                                                        facing: cand.facing,
                                                                        clusterMatches: null,
                                                                        matchedLocation: targetSite ? (targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location) : cand.siteName,
                                                                        reasoning: `Selected Facing: #${cand.sl || cand.index + 1} | ${cand.facing}${cand.distanceM != null ? ` (${cand.distanceM}m away)` : ''}`,
                                                                        matchFailed: false
                                                                    };
                                                                    setDailyImages(prev => prev.map(item => (item.id === cardId || item.id === img.id) ? { ...item, ...updates } : item));
                                                                }}
                                                                style={{
                                                                    padding: '4px 10px',
                                                                    borderRadius: '6px',
                                                                    fontSize: '0.74rem',
                                                                    fontWeight: isCandSelected ? 700 : 500,
                                                                    cursor: 'pointer',
                                                                    border: isCandSelected ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                                                                    background: isCandSelected ? '#4f46e5' : '#ffffff',
                                                                    color: isCandSelected ? '#ffffff' : '#475569',
                                                                    boxShadow: isCandSelected ? '0 1px 4px rgba(79, 70, 229, 0.25)' : 'none',
                                                                    transition: 'all 0.15s ease'
                                                                }}
                                                                title={`Switch to Pole #${cand.sl} | Facing: ${cand.facing} (${cand.distanceM != null ? `${cand.distanceM}m away` : 'Site'})`}
                                                            >
                                                                {isCandSelected ? '✓ ' : ''}#{cand.sl} · {cand.facing} {cand.distanceM != null && !isNaN(Number(cand.distanceM)) ? `(${cand.distanceM}m)` : ''}
                                                            </button>
                                                        );
                                                    })}
                                                </div>

                                                {/* Quick Re-Sync Bar if Facing Changed */}
                                                {isFacingChanged && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleConfirmAndSync(cardId, img);
                                                        }}
                                                        style={{
                                                            width: '100%',
                                                            padding: '7px 12px',
                                                            background: '#4f46e5',
                                                            color: '#ffffff',
                                                            fontWeight: 700,
                                                            fontSize: '0.78rem',
                                                            border: 'none',
                                                            borderTop: '1px solid #6366f1',
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            gap: '6px'
                                                        }}
                                                    >
                                                        <span>🔄 Facing changed! Click to Confirm & Re-Sync to #{img.sl} ({img.facing})</span>
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })()}

                                    {/* 🔽 Compact Dropdown Toggle Bar */}
                                    <div
                                        className="daily-card-collapse-bar"
                                        onClick={() => toggleDailyCardExpand(cardId)}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            padding: '10px 14px',
                                            background: isExpanded ? '#f1f5f9' : '#ffffff',
                                            borderTop: '1px solid #e2e8f0',
                                            cursor: 'pointer',
                                            transition: 'all 0.15s ease',
                                            userSelect: 'none'
                                        }}
                                        title={isExpanded ? "Click to collapse details" : "Click to view / edit details"}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1, paddingRight: '8px' }}>
                                            <span style={{
                                                fontSize: '0.84rem',
                                                fontWeight: '700',
                                                color: img.matchedLocation ? '#1e293b' : (img.matchFailed ? '#dc2626' : '#64748b'),
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis',
                                                whiteSpace: 'nowrap'
                                            }}>
                                                {(() => {
                                                    const siteLoc = img.matchedLocation || (img.sl && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(img.sl).trim())?.Location) || '';
                                                    const facing = img.facing || (img.sl && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(img.sl).trim())?.Facing) || '';
                                                    if (siteLoc || img.sl) {
                                                        return `${img.sl ? `#${img.sl} · ` : ''}${siteLoc || 'Site'}${facing ? ` (${facing})` : ''}`;
                                                    }
                                                    return img.aiLoading ? '⏳ Detecting site...' :
                                                        img.verificationUnavailable ? '⚠️ AI unavailable — retry' :
                                                        (img.matchFailed ? '❌ Site Not Matched' : '📸 Image Ready');
                                                })()}
                                            </span>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                            {img.uploaded && (
                                                <span style={{ fontSize: '11px', fontWeight: '700', color: '#15803d', background: '#dcfce7', padding: '2px 6px', borderRadius: '4px' }}>
                                                    Synced
                                                </span>
                                            )}
                                            <div style={{
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                fontSize: '0.74rem',
                                                fontWeight: 700,
                                                color: '#4f46e5',
                                                background: isExpanded ? '#e0e7ff' : '#f8fafc',
                                                border: '1px solid #c7d2fe',
                                                padding: '4px 9px',
                                                borderRadius: '6px'
                                            }}>
                                                <span>{isExpanded ? 'Hide Details' : 'Details'}</span>
                                                <ChevronDown size={14} style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.2s ease' }} />
                                            </div>
                                        </div>
                                    </div>

                                    {/* 📋 Dropdown Content (Hidden until opened) */}
                                    {isExpanded && (
                                        <div className="card-controls" style={{ borderTop: '1px solid #e2e8f0' }}>
                                            <div className="control-group">
                                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                                                    <label style={{ margin: 0 }}>Location Match</label>
                                                    {img.matchedLocation && (() => {
                                                        const site = (img.matchedSiteId && hoardings.find(h => (h._SiteID === img.matchedSiteId || h.UniqueID === img.matchedSiteId))) ||
                                                            (img.sl && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(img.sl).trim())) ||
                                                            (img.matchedIndex != null && img.matchedIndex >= 0 && hoardings[img.matchedIndex]) ||
                                                            hoardings.find(h => (h["Locality Site Location"] || h["Location "] || h.Location) === img.matchedLocation);
                                                        const targetCity = site?.City || 'city';
                                                        const targetSiteName = site?.["Location "] || site?.Location || site?.["Locality Site Location"] || img.matchedLocation;
                                                        const siteId = site?._SiteID || site?.UniqueID || img.matchedSiteId || '';
                                                        const siteSL = site?.SL || site?.['S. No.'] || img.sl || '';
                                                        const queryParams = new URLSearchParams();
                                                        if (siteId) queryParams.set('id', siteId);
                                                        if (siteSL) queryParams.set('sl', siteSL);
                                                        if (site?.Facing || img.facing) queryParams.set('facing', site?.Facing || img.facing);
                                                        const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
                                                        return (
                                                            <button
                                                                type="button"
                                                                onClick={() => navigate(`/${encodeURIComponent(targetCity)}/${encodeURIComponent(targetSiteName)}${queryString}#site-history`)}
                                                                style={{
                                                                    background: 'transparent',
                                                                    border: 'none',
                                                                    color: '#4f46e5',
                                                                    fontSize: '0.78rem',
                                                                    fontWeight: 600,
                                                                    cursor: 'pointer',
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '3px',
                                                                    padding: 0
                                                                }}
                                                                title="View site history page"
                                                            >
                                                                View Site <ExternalLink size={12} />
                                                            </button>
                                                        );
                                                    })()}
                                                </div>
                                                <select
                                                    value={img.matchedIndex != null && img.matchedIndex >= 0 ? img.matchedIndex : (img.matchedLocation || "")}
                                                    onChange={async (e) => {
                                                        const selectedIdx = parseInt(e.target.value, 10);
                                                        if (!isNaN(selectedIdx) && selectedIdx >= 0 && selectedIdx < hoardings.length) {
                                                            const h = hoardings[selectedIdx];
                                                            const newSl = h.SL || h['S. No.'] || h['SL NO'] || '';
                                                            const updates = {
                                                                matchedIndex: selectedIdx,
                                                                sl: newSl,
                                                                matchedLocation: h["Locality Site Location"] || h["Location "] || h.Location,
                                                                matchedSiteId: h._SiteID || h.UniqueID || h['Unique ID'] || h.ID || '',
                                                                facing: h.Facing || h['Traffic View'] || '',
                                                                clusterMatches: null,
                                                                matchFailed: false,
                                                                reasoning: `Manual selection: #${newSl || selectedIdx + 1} | ${h["Locality Site Location"] || h["Location "] || h.Location} [Facing: ${h.Facing || h['Traffic View'] || ''}]`
                                                            };
                                                            const updatedCard = { ...img, ...updates };
                                                            setDailyImages(prev => prev.map(item => (
                                                                (item.id === cardId || (item.id && item.id === img.id))
                                                                    ? { ...item, ...updates }
                                                                    : item
                                                            )));
                                                            if ((img.uploaded && (img.matchedIndex !== selectedIdx || img.sl !== newSl)) || (!img.uploaded && updates.matchedLocation)) {
                                                                await triggerAutoUpload(cardId, updatedCard);
                                                            }
                                                        } else {
                                                            setDailyImages(prev => prev.map(item => {
                                                                if (item.id === cardId || (item.id && item.id === img.id)) {
                                                                    return {
                                                                        ...item,
                                                                        matchedIndex: -1,
                                                                        sl: '',
                                                                        matchedLocation: '',
                                                                        matchedSiteId: '',
                                                                        facing: ''
                                                                    };
                                                                }
                                                                return item;
                                                            }));
                                                        }
                                                    }}
                                                >
                                                    <option value="">-- Select Location & Facing --</option>
                                                    {hoardings.map((h, i) => {
                                                        const sl = h.SL || h['S. No.'] || h['SL NO'] || (i + 1);
                                                        const siteName = h["Locality Site Location"] || h["Location "] || h.Location || `Site #${i + 1}`;
                                                        const facing = h.Facing || h['Traffic View'] || '';
                                                        const label = `#${sl} | ${siteName}${facing ? ` — [Facing: ${facing}]` : ''}`;
                                                        return (
                                                            <option key={i} value={i}>{label}</option>
                                                        );
                                                    })}
                                                </select>

                                                {/* 🎯 Multi-Site Adjacent Cluster Banner */}
                                                {img.clusterMatches && img.clusterMatches.length > 1 && (
                                                    <div style={{ marginTop: '8px', marginBottom: '8px', padding: '6px 10px', background: 'rgba(16, 185, 129, 0.08)', borderRadius: '6px', border: '1px solid rgba(16, 185, 129, 0.3)' }}>
                                                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#047857', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                                                            <span>🎯</span>
                                                            <span>{img.clusterMatches.length} Adjacent Sites Auto-Linked in Single Shot:</span>
                                                        </div>
                                                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                                            {img.clusterMatches.map((cMatch, cmIdx) => (
                                                                <span key={cmIdx} style={{ fontSize: '0.72rem', fontWeight: 600, background: '#10b981', color: '#fff', padding: '2px 8px', borderRadius: '4px' }}>
                                                                    SL #{cMatch.sl || cMatch.site?.SL} • {cMatch.siteName || cMatch.site?.["Location "] || cMatch.site?.Location}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* 🧭 Nearby Poles & Facings: 1-Click Switch */}
                                                {img.twinCandidates && img.twinCandidates.length > 1 && (
                                                    <div style={{ marginTop: '8px', marginBottom: '6px' }}>
                                                        <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#4338ca', marginBottom: '5px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                                            <span>🧭</span>
                                                            <span>Nearby Poles & Facings (1-Click Switch):</span>
                                                        </div>
                                                        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                                            {img.twinCandidates.slice(0, 6).map((twin, tIdx) => {
                                                                const twinSL = twin.sl || hoardings[twin.index]?.SL || hoardings[twin.index]?.['S. No.'] || (twin.index != null ? twin.index + 1 : '');
                                                                const isSelected = (img.sl && twinSL && String(img.sl).trim() === String(twinSL).trim()) ||
                                                                    (img.matchedIndex != null && img.matchedIndex === twin.index);
                                                                const numDist = (twin.distanceM != null && !isNaN(Number(twin.distanceM))) ? Math.round(Number(twin.distanceM)) : null;
                                                                return (
                                                                    <button
                                                                        key={tIdx}
                                                                        type="button"
                                                                        onClick={async () => {
                                                                            const targetSite = hoardings[twin.index] || hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(twin.sl).trim());
                                                                            const targetSL = twin.sl || targetSite?.SL || targetSite?.['S. No.'] || '';
                                                                            const updates = {
                                                                                matchedIndex: twin.index,
                                                                                sl: targetSL,
                                                                                matchedSiteId: twin.siteId,
                                                                                facing: twin.facing,
                                                                                clusterMatches: null,
                                                                                matchedLocation: targetSite ? (targetSite["Locality Site Location"] || targetSite["Location "] || targetSite.Location) : twin.siteName,
                                                                                reasoning: `Switched to #${targetSL || twin.index + 1} | Facing: ${twin.facing}${numDist != null ? ` (${numDist}m away)` : ''}`,
                                                                                matchFailed: false
                                                                            };
                                                                            const updatedCard = { ...img, ...updates };
                                                                            setDailyImages(prev => prev.map(item => (
                                                                                (item.id === cardId || (item.id && item.id === img.id))
                                                                                    ? { ...item, ...updates }
                                                                                    : item
                                                                            )));
                                                                            if ((img.uploaded && (img.matchedIndex !== twin.index || img.sl !== targetSL)) || (!img.uploaded && updates.matchedLocation)) {
                                                                                await triggerAutoUpload(cardId, updatedCard);
                                                                            }
                                                                        }}
                                                                        style={{
                                                                            padding: '4px 10px',
                                                                            borderRadius: '6px',
                                                                            fontSize: '0.75rem',
                                                                            fontWeight: 600,
                                                                            cursor: 'pointer',
                                                                            border: isSelected ? '1.5px solid #4f46e5' : '1px solid #d1d5db',
                                                                            background: isSelected ? '#e0e7ff' : '#ffffff',
                                                                            color: isSelected ? '#3730a3' : '#4b5563',
                                                                            display: 'inline-flex',
                                                                            alignItems: 'center',
                                                                            gap: '5px',
                                                                            transition: 'all 0.15s ease'
                                                                        }}
                                                                        title={`Switch to Pole #${twinSL} | Facing: ${twin.facing}${numDist != null ? ` (${numDist}m away)` : ''}`}
                                                                    >
                                                                        {isSelected && <span>✓</span>}
                                                                        <span>#{twinSL} | Facing: {twin.facing}{numDist != null ? ` (${numDist}m)` : ''}</span>
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="control-group">
                                                <label>Status</label>
                                                <div className="status-toggles">
                                                    <button
                                                        className={`toggle-btn ${img.status === 'Available' ? 'active-green' : ''}`}
                                                        onClick={async () => {
                                                            const updatedCard = { ...img, status: 'Available' };
                                                            setDailyImages(prev => prev.map(item => (
                                                                (item.id === cardId || (item.id && item.id === img.id))
                                                                    ? { ...item, status: 'Available' }
                                                                    : item
                                                            )));
                                                            if (img.uploaded) {
                                                                await triggerAutoUpload(cardId, updatedCard);
                                                            }
                                                        }}
                                                    >Available</button>
                                                    <button
                                                        className={`toggle-btn ${img.status === 'Occupied' ? 'active-red' : ''}`}
                                                        onClick={async () => {
                                                            const updatedCard = { ...img, status: 'Occupied' };
                                                            setDailyImages(prev => prev.map(item => (
                                                                (item.id === cardId || (item.id && item.id === img.id))
                                                                    ? { ...item, status: 'Occupied' }
                                                                    : item
                                                            )));
                                                            if (img.uploaded) {
                                                                await triggerAutoUpload(cardId, updatedCard);
                                                            }
                                                        }}
                                                    >Occupied</button>
                                                </div>
                                            </div>

                                            <div className="control-group ai-reasoning-box">
                                                <div className="ai-meta-pills">
                                                    {img.gpsCoord && (
                                                        <span className="meta-pill" style={{ background: '#e0f2fe', color: '#0369a1', fontWeight: 600 }}>
                                                            📍 {img.gpsCoord.lat.toFixed(5)}, {img.gpsCoord.lng.toFixed(5)}
                                                        </span>
                                                    )}
                                                    {img.distanceM != null && (
                                                        <span className="meta-pill" style={{ background: '#fef3c7', color: '#92400e', fontWeight: 600 }}>
                                                            📏 {img.distanceM}m away
                                                        </span>
                                                    )}
                                                    {img.facing && (
                                                        <span className="meta-pill" style={{ background: '#ede9fe', color: '#6d28d9', fontWeight: 700 }}>
                                                            🧭 Facing: {img.facing}
                                                        </span>
                                                    )}
                                                    {img.analysis?.billboardType && <span className="meta-pill">{img.analysis.billboardType}</span>}
                                                    {img.analysis?.keyLandmarks?.slice(0, 2).map((l, k) => <span key={k} className="meta-pill landmark">{l}</span>)}
                                                </div>

                                                {(() => {
                                                    const site = (img.sl && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(img.sl).trim())) ||
                                                        (img.matchedIndex != null && hoardings[img.matchedIndex]);
                                                    const landmarks = img.visualLandmarks || site?.Visual_Landmarks || site?.['Visual Landmarks'] || site?.Structure_Notes;
                                                    if (landmarks) {
                                                        return (
                                                            <div style={{ marginTop: '7px', marginBottom: '8px', fontSize: '0.74rem', color: '#065f46', background: '#ecfdf5', padding: '6px 10px', borderRadius: '6px', border: '1px solid #a7f3d0', display: 'flex', alignItems: 'flex-start', gap: '6px', lineHeight: 1.4 }}>
                                                                <span style={{ fontSize: '0.85rem' }}>🏛️</span>
                                                                <span><strong>Visual Landmarks:</strong> {landmarks}</span>
                                                            </div>
                                                        );
                                                    }
                                                    return null;
                                                })()}

                                                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                    <span>Match Confidence: <strong>{img.confidence > 1 ? Math.round(img.confidence) : Math.round((img.confidence || 0) * 100)}%</strong></span>
                                                    {img.uploaded && (
                                                        <span style={{ color: '#16a34a', fontWeight: 600, fontSize: '0.82rem' }}>✅ Synced</span>
                                                    )}
                                                </label>
                                                {img.reasoning && (
                                                    <details style={{ marginTop: '8px', marginBottom: '6px' }}>
                                                        <summary style={{
                                                            cursor: 'pointer',
                                                            fontSize: '0.78rem',
                                                            color: '#475569',
                                                            fontWeight: 600,
                                                            userSelect: 'none',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: '4px',
                                                            padding: '3px 8px',
                                                            background: '#f1f5f9',
                                                            borderRadius: '6px',
                                                            border: '1px solid #e2e8f0'
                                                        }}>
                                                            🔍 View Matching Logic
                                                        </summary>
                                                        <p className="ai-reasoning-text" style={{ marginTop: '6px', fontSize: '0.78rem', color: '#334155', background: '#ffffff', padding: '8px 10px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                                                            <span style={{ fontWeight: 700, color: '#4f46e5' }}>Logic: </span>{img.reasoning}
                                                        </p>
                                                    </details>
                                                )}

                                                {img.matchedLocation && (() => {
                                                    const site = hoardings.find(h => (h["Locality Site Location"] || h["Location "] || h.Location) === img.matchedLocation);
                                                    const siteCoords = extractSiteCoordinates(site);
                                                    const targetLat = img.gpsCoord?.lat || siteCoords?.lat;
                                                    const targetLng = img.gpsCoord?.lng || siteCoords?.lng;

                                                    if (targetLat && targetLng) {
                                                        return (
                                                            <a
                                                                href={`https://www.google.com/maps?q=${targetLat},${targetLng}`}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="view-on-maps-link"
                                                                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '6px', fontSize: '0.85rem', color: '#2563eb', textDecoration: 'none' }}
                                                            >
                                                                📍 Open in Google Maps
                                                            </a>
                                                        );
                                                    }
                                                    return null;
                                                })()}
                                            </div>

                                            {(() => {
                                                const isFacingChanged = img.lastSyncedSl && String(img.lastSyncedSl).trim() !== String(img.sl).trim();
                                                if (!img.uploaded || isFacingChanged) {
                                                    return (
                                                        <button
                                                            type="button"
                                                            className="upload-single-btn"
                                                            onClick={() => handleConfirmAndSync(cardId, img)}
                                                            disabled={!img.matchedLocation || img.uploading}
                                                            style={{
                                                                background: isFacingChanged ? '#4f46e5' : undefined,
                                                                color: '#ffffff'
                                                            }}
                                                        >
                                                            {img.uploading ? (
                                                                <span>Syncing to #{img.sl}...</span>
                                                            ) : isFacingChanged ? (
                                                                <span>🔄 Confirm & Re-Sync to #{img.sl} ({img.facing || 'Site'})</span>
                                                            ) : (
                                                                <span>Confirm & Sync to #{img.sl}</span>
                                                            )}
                                                        </button>
                                                    );
                                                }
                                                return (
                                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
                                                        <div style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            gap: '6px',
                                                            padding: '7px 12px',
                                                            background: '#dcfce7',
                                                            color: '#15803d',
                                                            borderRadius: '8px',
                                                            fontSize: '0.84rem',
                                                            fontWeight: 600
                                                        }}>
                                                            <CheckCircle size={15} color="#15803d" /> Synced to #{img.sl} ({img.facing || 'Site'})
                                                        </div>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleConfirmAndSync(cardId, img)}
                                                            disabled={img.uploading}
                                                            style={{
                                                                background: '#f8fafc',
                                                                border: '1px solid #cbd5e1',
                                                                color: '#475569',
                                                                padding: '5px 10px',
                                                                borderRadius: '6px',
                                                                fontSize: '0.76rem',
                                                                fontWeight: 600,
                                                                cursor: 'pointer'
                                                            }}
                                                        >
                                                            🔄 Force Re-Sync
                                                        </button>
                                                    </div>
                                                );
                                            })()}
                                            {img.matchedLocation && (() => {
                                                const site = (img.matchedSiteId && hoardings.find(h => (h._SiteID === img.matchedSiteId || h.UniqueID === img.matchedSiteId))) ||
                                                    (img.sl && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(img.sl).trim())) ||
                                                    (img.matchedIndex != null && img.matchedIndex >= 0 && hoardings[img.matchedIndex]) ||
                                                    hoardings.find(h => (h["Locality Site Location"] || h["Location "] || h.Location) === img.matchedLocation);
                                                const targetCity = site?.City || 'city';
                                                const targetSiteName = site?.["Location "] || site?.Location || site?.["Locality Site Location"] || img.matchedLocation;
                                                const siteId = site?._SiteID || site?.UniqueID || img.matchedSiteId || '';
                                                const siteSL = site?.SL || site?.['S. No.'] || img.sl || '';
                                                const queryParams = new URLSearchParams();
                                                if (siteId) queryParams.set('id', siteId);
                                                if (siteSL) queryParams.set('sl', siteSL);
                                                if (site?.Facing || img.facing) queryParams.set('facing', site?.Facing || img.facing);
                                                const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
                                                const historyPath = `/${encodeURIComponent(targetCity)}/${encodeURIComponent(targetSiteName)}${queryString}#site-history`;

                                                return (
                                                    <button
                                                        type="button"
                                                        onClick={() => navigate(historyPath)}
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            gap: '6px',
                                                            padding: '9px 14px',
                                                            background: '#4f46e5',
                                                            color: '#ffffff',
                                                            border: 'none',
                                                            borderRadius: '8px',
                                                            fontSize: '0.84rem',
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                            boxShadow: '0 2px 6px rgba(79, 70, 229, 0.25)',
                                                            transition: 'all 0.2s ease'
                                                        }}
                                                    >
                                                        <ExternalLink size={15} /> Open Site History & Page ➔
                                                    </button>
                                                );
                                            })()}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="empty-upload-state">
                        <UploadCloud size={48} color="#ccc" />
                        <p>Drag and drop images here or use the "Add Images" button</p>
                    </div>
                )}
            </div>
        </motion.div>
    );
};

export default AdminAiToolsTab;
