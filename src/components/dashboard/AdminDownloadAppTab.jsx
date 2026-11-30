import { freshStaffDownloadUrl } from '../../services/staffRelease';
import React from 'react';
import { motion } from 'motion/react';
import {
    Smartphone, Check, QrCode, Download, Share2, MapPin, X, ExternalLink
} from 'lucide-react';
import DriveImage from '../DriveImage';

export const StaffPinpointMapModal = ({ selectedPinpointUpload, onClose }) => {
    if (!selectedPinpointUpload) return null;

    const lat = parseFloat(selectedPinpointUpload.Latitude || selectedPinpointUpload.Lat || selectedPinpointUpload.lat || 28.9845);
    const lng = parseFloat(selectedPinpointUpload.Longitude || selectedPinpointUpload.Long || selectedPinpointUpload.lng || 77.7064);
    const site = selectedPinpointUpload.ApprovedSite || selectedPinpointUpload.SuggestedSite || 'Field Capture Point';
    const distance = selectedPinpointUpload.DistanceM ? Math.round(Number(selectedPinpointUpload.DistanceM)) : null;
    const mapUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.0035}%2C${lat - 0.0035}%2C${lng + 0.0035}%2C${lat + 0.0035}&layer=mapnik&marker=${lat}%2C${lng}`;

    return (
        <div className="admin-modal-overlay animate-in" style={{ zIndex: 1100 }} onClick={onClose}>
            <div className="admin-modal-content" style={{ maxWidth: '620px', padding: '0', overflow: 'hidden', borderRadius: '24px' }} onClick={e => e.stopPropagation()}>
                <div style={{ background: '#0f172a', color: 'white', padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ width: '40px', height: '40px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.2)', border: '1px solid rgba(59, 130, 246, 0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#60a5fa' }}>
                            <MapPin size={20} />
                        </div>
                        <div>
                            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 900 }}>Staff Capture Pinpoint Location</h3>
                            <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                                {selectedPinpointUpload.CapturedAt ? new Date(selectedPinpointUpload.CapturedAt).toLocaleString('en-IN') : 'Real-time GPS capture'}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        style={{ background: 'rgba(255, 255, 255, 0.1)', border: 'none', color: '#ffffff', width: '32px', height: '32px', borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                    >
                        <X size={16} />
                    </button>
                </div>

                <div style={{ padding: '16px 20px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                    <div>
                        <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase' }}>Target Site</span>
                        <strong style={{ display: 'block', fontSize: '0.92rem', color: '#0f172a', marginTop: '2px' }}>{site}</strong>
                    </div>
                    <div>
                        <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 800, textTransform: 'uppercase' }}>GPS Proximity</span>
                        <strong style={{ display: 'block', fontSize: '0.92rem', color: distance !== null && distance <= 300 ? '#10b981' : '#f59e0b', marginTop: '2px' }}>
                            {distance !== null ? `📍 ${distance}m from site (300m Geofence)` : '📍 GPS Point Recorded'}
                        </strong>
                    </div>
                </div>

                <div style={{ height: '320px', width: '100%', position: 'relative', background: '#e2e8f0' }}>
                    <iframe
                        title="Staff GPS Pinpoint Map"
                        src={mapUrl}
                        style={{ width: '100%', height: '100%', border: 'none' }}
                    />
                    <div style={{ position: 'absolute', bottom: '12px', left: '12px', background: 'rgba(15, 23, 42, 0.88)', color: 'white', padding: '6px 12px', borderRadius: '10px', fontSize: '0.75rem', fontWeight: 700, backdropFilter: 'blur(8px)' }}>
                        Lat: {lat.toFixed(5)}, Lng: {lng.toFixed(5)}
                    </div>
                </div>

                <div style={{ padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#ffffff', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <DriveImage
                            src={selectedPinpointUpload.ImageURL}
                            alt="Captured thumbnail"
                            style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #cbd5e1' }}
                        />
                        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Staff Photo</span>
                    </div>
                    <div style={{ display: 'flex', gap: '10px' }}>
                        <a
                            href={`https://www.google.com/maps?q=${lat},${lng}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                padding: '10px 16px',
                                borderRadius: '12px',
                                background: '#4f46e5',
                                color: 'white',
                                textDecoration: 'none',
                                fontSize: '0.85rem',
                                fontWeight: 800,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                            }}
                        >
                            <ExternalLink size={14} /> Open in Google Maps
                        </a>
                        <button
                            type="button"
                            onClick={onClose}
                            style={{ padding: '10px 18px', borderRadius: '12px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: '0.85rem', fontWeight: 800, cursor: 'pointer' }}
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

const AdminDownloadAppTab = ({ staffApkDownloadUrl, staffApkVersion = 'Latest', apkCopied, setApkCopied }) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="dashboard-view qm-dashboard-view"
            style={{ padding: '12px 0 32px 0', maxWidth: '640px', margin: '0 auto' }}
        >
            <div style={{
                background: '#ffffff',
                borderRadius: '24px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 10px 30px -10px rgba(15, 23, 42, 0.08)',
                padding: '28px 32px'
            }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '12px',
                            background: '#10b981',
                            color: '#ffffff',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
                        }}>
                            <Smartphone size={22} />
                        </div>
                        <div>
                            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                                Heera Staff Camera
                            </h2>
                            <p style={{ margin: '2px 0 0 0', color: '#64748b', fontSize: '0.82rem' }}>
                                Official Android APK {staffApkVersion} for field audits & GPS photo verification
                            </p>
                        </div>
                    </div>
                    <span style={{
                        background: '#ecfdf5',
                        color: '#059669',
                        border: '1px solid #a7f3d0',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        padding: '4px 12px',
                        borderRadius: '20px'
                    }}>
                        Android APK • 15 MB
                    </span>
                </div>

                <div style={{
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '16px',
                    padding: '18px 20px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                    marginBottom: '20px',
                    color: '#334155',
                    fontSize: '0.85rem'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Check size={15} color="#10b981" /> <span><strong>0s Instant Viewfinder</strong> — Opens directly into camera without any login or security key</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Check size={15} color="#10b981" /> <span><strong>300m Geofenced GPS Matching</strong> — Auto-matches nearby hoardings & adjacent rows</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Check size={15} color="#10b981" /> <span><strong>Offline Queue & Auto-Sync</strong> — Works smoothly in low network areas</span>
                    </div>
                </div>

                {/* QR Code Section */}
                <div style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '16px',
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '16px',
                    marginBottom: '20px'
                }}>
                    <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(staffApkDownloadUrl)}`}
                        alt="Scan to Download APK"
                        style={{ width: '76px', height: '76px', borderRadius: '10px', border: '1px solid #e2e8f0', flexShrink: 0 }}
                    />
                    <div style={{ fontSize: '0.82rem', color: '#64748b', lineHeight: 1.5 }}>
                        <div style={{ fontWeight: 700, color: '#0f172a', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.9rem' }}>
                            <QrCode size={15} color="#10b981" /> Scan with Phone to Download ({staffApkVersion})
                        </div>
                        Phone ke camera se QR code scan karke seedha <strong>Heera Staff Camera APK ({staffApkVersion})</strong> download aur install karein.
                    </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    <a
                        href={staffApkDownloadUrl} onClick={event => { event.currentTarget.href = freshStaffDownloadUrl(); }}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                            flex: 1,
                            minWidth: '200px',
                            background: '#10b981',
                            color: '#ffffff',
                            padding: '12px 18px',
                            borderRadius: '12px',
                            fontWeight: 700,
                            fontSize: '0.9rem',
                            textDecoration: 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '8px',
                            boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)'
                        }}
                    >
                        <Download size={16} /> Download Staff App (APK {staffApkVersion})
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
                            background: apkCopied ? '#ecfdf5' : '#f8fafc',
                            border: `1px solid ${apkCopied ? '#10b981' : '#cbd5e1'}`,
                            color: apkCopied ? '#059669' : '#1e293b',
                            padding: '12px 18px',
                            borderRadius: '12px',
                            fontSize: '0.85rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px'
                        }}
                    >
                        {apkCopied ? <Check size={15} /> : <Share2 size={15} />}
                        <span>{apkCopied ? 'APK Link Copied!' : 'Copy APK Link'}</span>
                    </button>
                </div>
            </div>
        </motion.div>
    );
};

export default AdminDownloadAppTab;
