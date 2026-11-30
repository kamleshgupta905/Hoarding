import { freshStaffDownloadUrl } from '../../services/staffRelease';
import React from 'react';
import { motion } from 'motion/react';
import {
    Sparkles, Download, MapPin, Navigation, RefreshCw, CheckCircle
} from 'lucide-react';
import DriveImage from '../DriveImage';
import { getImageUrl } from '../../services/dataService';
import { extractSiteCoordinates } from '../../services/aiService';
import { calculateDistance } from '../../services/geoService';

const AdminStaffReviewTab = ({
    reviewQueue,
    isReviewBatchMatching,
    runAllReviewAiMatches,
    staffApkDownloadUrl, staffApkVersion = 'Latest',
    hoardings,
    reviewSelections,
    setReviewSelections,
    reviewSelectionDetails,
    setReviewSelectionDetails,
    reviewAiState,
    setReviewAiState,
    staffImagePreviews,
    setPreviewHoarding,
    runReviewItemAiMatch,
    handleStaffReview
}) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="staff-review-view"
        >
            <div className="staff-review-header">
                <div>
                    <h3>Live Field Audit & Staff Uploads</h3>
                    <p>Staff App captures with full GPS location, compass heading, 300m AI & Reference Photo matching.</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    {reviewQueue.length > 0 && (
                        <button
                            type="button"
                            className="ai-process-btn"
                            disabled={isReviewBatchMatching}
                            onClick={runAllReviewAiMatches}
                            style={{ cursor: isReviewBatchMatching ? 'not-allowed' : 'pointer' }}
                        >
                            <Sparkles size={15} />
                            {isReviewBatchMatching ? 'Matching All Pending...' : `Auto-Match All (${reviewQueue.length})`}
                        </button>
                    )}
                    <a className="staff-permanent-link" href={staffApkDownloadUrl} onClick={event => { event.currentTarget.href = freshStaffDownloadUrl(); }} target="_blank" rel="noreferrer">
                        <Download size={16} /> Download Staff App (APK {staffApkVersion})
                    </a>
                </div>
            </div>
            {reviewQueue.length > 0 ? (
                <>
                    <datalist id="staff-site-options">
                        {hoardings.map((site, sIdx) => (
                            <option value={site["Location "]} key={`${site._SiteID || site.SL || sIdx}-${site.City}-${site["Location "]}-${site.Facing || ''}`}>{site.City}{site.Facing ? ` (${site.Facing})` : ''}</option>
                        ))}
                    </datalist>
                    <div className="staff-review-grid">
                        {reviewQueue.map(upload => {
                            const selectedSite = reviewSelections[upload.UploadId] || upload.SuggestedSite || '';
                            const selectedMeta = reviewSelectionDetails[upload.UploadId] || {};
                            const aiInfo = reviewAiState[upload.UploadId] || {};
                            const preview = staffImagePreviews[upload.UploadId];
                            const reviewImageUrl = preview?.previewUrl || upload.ImageURL;
                            const uploadLat = parseFloat(upload.Latitude);
                            const uploadLng = parseFloat(upload.Longitude);
                            const hasCoords = !isNaN(uploadLat) && !isNaN(uploadLng);

                            const activeMatchedSite =
                                aiInfo.matchedSiteObj ||
                                (selectedMeta.siteId && hoardings.find(h => String(h._SiteID || h.UniqueID || '').trim() === String(selectedMeta.siteId).trim())) ||
                                (selectedMeta.sl && hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(selectedMeta.sl).trim())) ||
                                (selectedSite && hoardings.find(h => (h["Location "] || h.Location || h["Locality Site Location"]) === selectedSite)) ||
                                null;
                            const refPhotoUrl = activeMatchedSite ? getImageUrl(activeMatchedSite) : '';

                            return (
                                <article className="staff-review-card" key={upload.UploadId}>
                                    <div style={{ display: 'grid', gridTemplateColumns: refPhotoUrl ? '1fr 1fr' : '1fr', gap: '4px', background: '#0f172a' }}>
                                        <button className="staff-review-image" style={{ position: 'relative' }} onClick={() => setPreviewHoarding({ ImageURL: reviewImageUrl, City: 'Staff', "Location ": selectedSite || 'Staff Capture' })}>
                                            <DriveImage src={reviewImageUrl} alt="Staff capture" />
                                            <span style={{ position: 'absolute', bottom: '6px', left: '6px', background: 'rgba(15,23,42,0.85)', color: '#fff', fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '4px' }}>STAFF LIVE</span>
                                        </button>
                                        {refPhotoUrl && (
                                            <button className="staff-review-image" style={{ position: 'relative' }} onClick={() => setPreviewHoarding({ ImageURL: refPhotoUrl, City: activeMatchedSite?.City || 'Reference', "Location ": selectedSite || 'Master Reference' })}>
                                                <img src={refPhotoUrl} alt="Master Reference" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                <span style={{ position: 'absolute', bottom: '6px', left: '6px', background: 'rgba(67,56,202,0.9)', color: '#fff', fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '4px' }}>SHEET REF {selectedMeta.sl || upload.SL ? `#${selectedMeta.sl || upload.SL}` : ''}</span>
                                            </button>
                                        )}
                                    </div>
                                    <div className="staff-review-body">
                                        <div className="staff-review-meta">
                                            <span>{(upload.Decision || 'STAFF_REVIEW').replaceAll('_', ' ')}{aiInfo.confidence ? ` • ${Math.round(aiInfo.confidence)}%` : ''}</span>
                                            <small>{upload.CapturedAt ? new Date(upload.CapturedAt).toLocaleString('en-IN') : ''}</small>
                                        </div>

                                        {/* 📍 Full Staff Location, GPS, Compass, Accuracy & Free Google Maps / Street View Links */}
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', margin: '6px 0 10px', fontSize: '0.73rem', color: '#334155', alignItems: 'center' }}>
                                            {hasCoords && (
                                                <span style={{ background: '#f1f5f9', padding: '3px 8px', borderRadius: '6px', fontWeight: 600 }}>
                                                    📍 {uploadLat.toFixed(5)}, {uploadLng.toFixed(5)}
                                                </span>
                                            )}
                                            {upload.Accuracy && (
                                                <span style={{ background: '#ecfdf5', color: '#065f46', padding: '3px 8px', borderRadius: '6px', fontWeight: 600 }}>
                                                    ±{Math.round(Number(upload.Accuracy))}m GPS
                                                </span>
                                            )}
                                            {(upload.CompassHeading || upload.Facing) && (
                                                <span style={{ background: '#eff6ff', color: '#1d4ed8', padding: '3px 8px', borderRadius: '6px', fontWeight: 600 }}>
                                                    🧭 {upload.CompassHeading || upload.Facing}
                                                </span>
                                            )}
                                            {hasCoords && (
                                                <a className="staff-map-link" href={`https://www.google.com/maps?q=${uploadLat},${uploadLng}`} target="_blank" rel="noreferrer">
                                                    <MapPin size={14} /> Google Maps
                                                </a>
                                            )}
                                            {hasCoords && (
                                                <a className="staff-map-link" href={`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${uploadLat},${uploadLng}`} target="_blank" rel="noreferrer">
                                                    <Navigation size={14} /> Street View
                                                </a>
                                            )}
                                            <button
                                                type="button"
                                                disabled={Boolean(aiInfo.loading)}
                                                onClick={() => runReviewItemAiMatch(upload, false)}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '4px',
                                                    padding: '4px 9px',
                                                    borderRadius: '6px',
                                                    border: '1px solid #818cf8',
                                                    background: '#eef2ff',
                                                    color: '#3730a3',
                                                    fontSize: '0.72rem',
                                                    fontWeight: 700,
                                                    cursor: aiInfo.loading ? 'not-allowed' : 'pointer'
                                                }}
                                            >
                                                <RefreshCw size={12} className={aiInfo.loading ? 'animate-spin' : ''} />
                                                {aiInfo.loading ? 'AI Matching...' : 'Match / Re-Match AI'}
                                            </button>
                                        </div>

                                        {aiInfo.reasoning && (
                                            <div style={{ fontSize: '0.73rem', color: '#475569', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '5px 8px', marginBottom: '8px' }}>
                                                {aiInfo.reasoning}
                                            </div>
                                        )}

                                        <label>
                                            Match Site{(selectedMeta.sl || upload.SL) ? ` [#${selectedMeta.sl || upload.SL}]` : ''}{(selectedMeta.facing || upload.SiteFacing) ? ` • Facing: ${selectedMeta.facing || upload.SiteFacing}` : ''}
                                            <input
                                                list="staff-site-options"
                                                value={selectedSite}
                                                placeholder="Search or enter site name"
                                                onChange={(event) => {
                                                    setReviewSelections(prev => ({ ...prev, [upload.UploadId]: event.target.value }));
                                                    setReviewSelectionDetails(prev => {
                                                        const next = { ...prev };
                                                        delete next[upload.UploadId];
                                                        return next;
                                                    });
                                                }}
                                            />
                                        </label>
                                        {(() => {
                                            let smartCandidates = [];
                                            if (Array.isArray(aiInfo.twinCandidates) && aiInfo.twinCandidates.length > 0) {
                                                smartCandidates = aiInfo.twinCandidates.slice(0, 12).map((t, sIdx) => {
                                                    const hoarding = hoardings[t.index] || hoardings.find(h => String(h.SL || h['S. No.'] || '').trim() === String(t.sl || '').trim());
                                                    return {
                                                        site: hoarding,
                                                        siteIndex: t.index ?? sIdx,
                                                        siteId: String(t.siteId || hoarding?._SiteID || hoarding?.UniqueID || '').trim(),
                                                        siteName: hoarding ? (hoarding["Location "] || hoarding.Location || hoarding["Locality Site Location"]) : t.siteName,
                                                        sl: String(t.sl || hoarding?.SL || hoarding?.['S. No.'] || '').trim(),
                                                        distM: t.distanceM != null ? Math.round(Number(t.distanceM)) : null,
                                                        facing: String(t.facing || hoarding?.Facing || hoarding?.['Traffic View'] || '').trim()
                                                    };
                                                });
                                            } else if (hasCoords && Array.isArray(hoardings) && hoardings.length > 0) {
                                                smartCandidates = hoardings.map((h, hIdx) => {
                                                    const c = extractSiteCoordinates(h);
                                                    if (!c) return null;
                                                    const rawD = calculateDistance({ lat: uploadLat, lng: uploadLng }, { lat: c.lat, lng: c.lng }, 'meters');
                                                    if (rawD == null || !Number.isFinite(rawD)) return null;
                                                    const distM = Math.round(rawD);
                                                    if (distM > 300) return null;
                                                    return {
                                                        site: h,
                                                        siteIndex: hIdx,
                                                        siteId: String(h._SiteID || h.UniqueID || '').trim(),
                                                        siteName: h["Location "] || h.Location || h["Locality Site Location"] || '',
                                                        sl: String(h.SL || h['S. No.'] || '').trim(),
                                                        distM,
                                                        facing: String(h.Facing || h['Traffic View'] || '').trim()
                                                    };
                                                }).filter(Boolean)
                                                    .sort((a, b) => a.distM - b.distM)
                                                    .slice(0, 12);
                                            }

                                            if (smartCandidates.length === 0 && Array.isArray(upload.NearbySites)) {
                                                smartCandidates = upload.NearbySites.slice(0, 8).map((s, sIdx) => {
                                                    const hoarding = hoardings.find(item =>
                                                        (item["Location "] === s.siteName || item.Location === s.siteName) &&
                                                        (!s.facing || !item.Facing || String(item.Facing).trim().toLowerCase() === String(s.facing).trim().toLowerCase())
                                                    ) || hoardings.find(item => item["Location "] === s.siteName || item.Location === s.siteName);
                                                    return {
                                                        site: hoarding,
                                                        siteIndex: sIdx,
                                                        siteId: String(s.siteId || hoarding?._SiteID || hoarding?.UniqueID || '').trim(),
                                                        siteName: s.siteName,
                                                        sl: String(s.sl || hoarding?.SL || hoarding?.['S. No.'] || '').trim(),
                                                        distM: s.distanceM,
                                                        facing: String(s.facing || hoarding?.Facing || '').trim()
                                                    };
                                                });
                                            }

                                            return (
                                                <div className="nearby-candidates-section" style={{ marginTop: '10px' }}>
                                                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#475569', marginBottom: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                        <span>📍 All Candidate Sites (≤300m):</span>
                                                        <span style={{ fontSize: '0.72rem', color: '#6366f1' }}>{smartCandidates.length} found</span>
                                                    </div>
                                                    <div className="nearby-sites" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                                        {smartCandidates.map((c, cIdx) => {
                                                            const isSelected = selectedMeta.sl && c.sl
                                                                ? (String(selectedMeta.sl).trim() === String(c.sl).trim() && (!selectedMeta.facing || !c.facing || selectedMeta.facing === c.facing))
                                                                : selectedMeta.siteId
                                                                    ? (selectedMeta.siteId === c.siteId && (!selectedMeta.facing || !c.facing || selectedMeta.facing === c.facing))
                                                                    : (selectedSite === c.siteName && (!selectedMeta.facing || !c.facing || selectedMeta.facing === c.facing));
                                                            return (
                                                                <button
                                                                    type="button"
                                                                    key={`${c.siteId || c.sl || cIdx}_${c.siteName}_${c.facing}`}
                                                                    onClick={() => {
                                                                        setReviewSelections(prev => ({ ...prev, [upload.UploadId]: c.siteName }));
                                                                        setReviewSelectionDetails(prev => ({
                                                                            ...prev,
                                                                            [upload.UploadId]: {
                                                                                siteName: c.siteName,
                                                                                sl: c.sl || '',
                                                                                siteId: c.siteId || '',
                                                                                facing: c.facing || ''
                                                                            }
                                                                        }));
                                                                        setReviewAiState(prev => ({
                                                                            ...prev,
                                                                            [upload.UploadId]: {
                                                                                ...(prev[upload.UploadId] || {}),
                                                                                matchedSiteObj: c.site || prev[upload.UploadId]?.matchedSiteObj
                                                                            }
                                                                        }));
                                                                    }}
                                                                    style={{
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                        gap: '6px',
                                                                        padding: '5px 10px',
                                                                        borderRadius: '8px',
                                                                        border: isSelected ? '2px solid #4f46e5' : '1px solid #cbd5e1',
                                                                        background: isSelected ? '#eef2ff' : '#f8fafc',
                                                                        color: isSelected ? '#3730a3' : '#334155',
                                                                        fontWeight: isSelected ? 700 : 500,
                                                                        fontSize: '0.76rem',
                                                                        cursor: 'pointer',
                                                                        transition: 'all 0.15s ease'
                                                                    }}
                                                                    title={`Click to match with ${c.siteName}${c.facing ? ` (${c.facing})` : ''}`}
                                                                >
                                                                    {c.site && <img src={getImageUrl(c.site)} alt={c.siteName} style={{ width: '22px', height: '22px', borderRadius: '4px', objectFit: 'cover' }} />}
                                                                    <span>{c.sl ? `[#${c.sl}] ` : ''}{c.siteName.slice(0, 20)}{c.facing ? ` • ${c.facing}` : ''}{c.distM != null ? ` (${c.distM}m)` : ''}</span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            );
                                        })()}
                                        <div className="staff-review-actions" style={{ marginTop: '12px' }}>
                                            <button className="approve" onClick={() => handleStaffReview(upload, 'approve')}>Confirm & Sync (Latest)</button>
                                            <button className="history" onClick={() => handleStaffReview(upload, 'historyOnly')}>Sync to History</button>
                                            <button className="reject" onClick={() => handleStaffReview(upload, 'reject')}>Reject</button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </>
            ) : <div className="staff-review-empty"><CheckCircle size={42} /><h3>Review queue clear hai</h3><p>Staff App se li gayi har photo apni location, GPS aur AI match ke saath yahan review ke liye aayegi.</p></div>}
        </motion.div>
    );
};

export default AdminStaffReviewTab;
