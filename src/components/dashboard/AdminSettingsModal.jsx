import { freshStaffDownloadUrl } from '../../services/staffRelease';
import React from 'react';
import {
    Settings, X, CheckCircle, RefreshCw, ArrowUpCircle,
    AlertCircle, Check, Trash2, Smartphone, Download
} from 'lucide-react';
import { APP_VERSION, APP_BUILD_DATE } from '../../version';
import { getStaffCameraSettings, saveStaffCameraSetting, STAFF_CAMERA_REFRESH_MS } from '../../services/staffCameraSettings';
import './AdminPhotoMode.css';
import IssueSummary from './IssueSummary';

const cameraControls = [
    ['active', 'Staff App Active', 'Turn the staff camera and uploads on or off.'],
    ['limitEnabled', '300 m photo limit', 'Applies to regular photos. Turn off to allow distant photos for review.'],
    ['photoMode', 'Photo Mode', 'Send new GPS photos to Photo Mode for new-site booking, at any distance.'],
];

const StaffCameraSettings = () => {
    const [settings, setSettings] = React.useState(null);
    const [saving, setSaving] = React.useState('');
    const [message, setMessage] = React.useState('');
    const [error, setError] = React.useState('');
    const editVersion = React.useRef(0);
    const savingRef = React.useRef(false);

    React.useEffect(() => {
        let mounted = true;
        let loading = false;
        const refresh = async () => {
            if (savingRef.current || loading || document.hidden) return;
            loading = true;
            const version = editVersion.current;
            try {
                const latest = await getStaffCameraSettings();
                if (mounted && version === editVersion.current) {
                    setSettings(latest);
                    if (version === 0) setError('');
                }
            } catch (err) {
                if (mounted && version === editVersion.current && version === 0) setError(err.message);
            } finally {
                loading = false;
            }
        };
        refresh();
        const timer = window.setInterval(refresh, STAFF_CAMERA_REFRESH_MS);
        return () => { mounted = false; window.clearInterval(timer); };
    }, []);

    const changeSetting = async (key, label) => {
        if (savingRef.current) return;
        savingRef.current = true;
        editVersion.current += 1;
        setSaving(key);
        setError('');
        setMessage('');
        const enabled = !settings[key];
        try {
            setSettings(await saveStaffCameraSetting(key, enabled));
            setMessage(label + ' saved ' + (enabled ? 'ON.' : 'OFF.'));
        } catch (err) {
            setError(err.message);
        } finally {
            savingRef.current = false;
            setSaving('');
        }
    };

    return (
        <section className="admin-camera-settings" aria-label="Staff Camera settings">
            {cameraControls.map(([key, label, description]) => (
                <div className="admin-camera-setting" key={key}>
                    <div>
                        <strong>{label}</strong>
                        <p>{description}</p>
                    </div>
                    <button type="button" role="switch" aria-label={label} aria-checked={settings?.[key] === true}
                        className="admin-camera-switch" disabled={!settings || Boolean(saving)}
                        onClick={() => changeSetting(key, label)}>
                        <span className="admin-camera-switch-track" aria-hidden="true" />
                        <span aria-hidden="true">{settings ? (settings[key] ? 'ON' : 'OFF') : '—'}</span>
                    </button>
                </div>
            ))}
            <p className="admin-camera-settings-message" role="status">
                {saving ? 'Saving…' : (message || (!settings && !error ? 'Loading camera settings…' : ''))}
            </p>
            {error && <p className="admin-photo-error" role="alert">{error}</p>}
        </section>
    );
};

const AdminSettingsModal = ({
    isOpen,
    onClose,
    handleCheckForUpdates,
    updateCheckStatus,
    handleClearAppCache,
    isClearingCache,
    staffApkDownloadUrl, staffApkVersion = 'Latest'
}) => {
    if (!isOpen) return null;

    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal-card" onClick={e => e.stopPropagation()} style={{ maxWidth: '500px', width: '100%', borderRadius: '20px', overflow: 'hidden' }}>
                <div className="modal-header" style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '36px', height: '36px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <Settings size={20} />
                        </div>
                        <div>
                            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>System Settings</h3>
                            <span style={{ fontSize: '0.76rem', color: '#64748b' }}>Staff Camera, app version and cache</span>
                        </div>
                    </div>
                    <button onClick={onClose} style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#94a3b8' }}><X size={20} /></button>
                </div>
                <div className="modal-body" style={{ padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '14px', maxHeight: '72vh', overflowY: 'auto' }}>
                    <StaffCameraSettings />
                    <IssueSummary />
                    {/* Version Info Box */}
                    <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '14px', padding: '14px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div>
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#6366f1', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Installed Build</span>
                            <div style={{ fontSize: '1.08rem', fontWeight: 800, color: '#0f172a', marginTop: '1px' }}>
                                v{APP_VERSION} <span style={{ fontSize: '0.74rem', fontWeight: 500, color: '#64748b' }}>({window.electronAPI ? 'Desktop Electron' : 'Web Browser'})</span>
                            </div>
                            <span style={{ fontSize: '0.70rem', color: '#94a3b8' }}>
                                Build Date: {APP_BUILD_DATE ? new Date(APP_BUILD_DATE).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Live'}
                            </span>
                        </div>
                        <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', padding: '4px 10px', borderRadius: '20px', fontSize: '0.72rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <CheckCircle size={12} /> Active
                        </div>
                    </div>

                    {/* Update & Cache Actions */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {/* 1. Check for Updates Button */}
                        <button
                            type="button"
                            onClick={handleCheckForUpdates}
                            disabled={updateCheckStatus?.checking}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                width: '100%',
                                padding: '12px 18px',
                                borderRadius: '12px',
                                background: '#0f172a',
                                color: '#ffffff',
                                border: 'none',
                                fontSize: '0.88rem',
                                fontWeight: 700,
                                cursor: updateCheckStatus?.checking ? 'not-allowed' : 'pointer',
                                transition: 'all 0.18s ease'
                            }}
                        >
                            <RefreshCw size={16} className={updateCheckStatus?.checking ? 'spin' : ''} />
                            <span>{updateCheckStatus?.checking ? 'Checking for updates...' : 'Check for Updates'}</span>
                        </button>

                        {updateCheckStatus?.message && (
                            <div style={{
                                padding: '9px 13px',
                                borderRadius: '9px',
                                fontSize: '0.78rem',
                                fontWeight: 600,
                                background: updateCheckStatus.hasUpdate ? '#eef2ff' : updateCheckStatus.error ? '#fef2f2' : '#f0fdf4',
                                color: updateCheckStatus.hasUpdate ? '#4338ca' : updateCheckStatus.error ? '#991b1b' : '#166534',
                                border: `1px solid ${updateCheckStatus.hasUpdate ? '#c7d2fe' : updateCheckStatus.error ? '#fecaca' : '#bbf7d0'}`,
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px'
                            }}>
                                {updateCheckStatus.hasUpdate ? <ArrowUpCircle size={14} /> : updateCheckStatus.error ? <AlertCircle size={14} /> : <Check size={14} />}
                                <span>{updateCheckStatus.message}</span>
                            </div>
                        )}

                        {/* 2. Clear Cache Button */}
                        <button
                            type="button"
                            onClick={handleClearAppCache}
                            disabled={isClearingCache}
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                width: '100%',
                                padding: '12px 18px',
                                borderRadius: '12px',
                                background: '#ffffff',
                                color: '#dc2626',
                                border: '1.5px solid #fca5a5',
                                fontSize: '0.88rem',
                                fontWeight: 700,
                                cursor: isClearingCache ? 'not-allowed' : 'pointer',
                                transition: 'all 0.18s ease'
                            }}
                            title="Wipe service worker and browser cache to load latest code"
                        >
                            <Trash2 size={16} className={isClearingCache ? 'spin' : ''} />
                            <span>{isClearingCache ? 'Clearing cache & reloading...' : 'Clear Cache'}</span>
                        </button>
                        <span style={{ fontSize: '0.72rem', color: '#94a3b8', textAlign: 'center' }}>
                            Agar app me koi naya update show na ho raha ho to <strong>Clear Cache</strong> karein.
                        </span>
                    </div>

                    {/* Download Official Staff App Quick Link */}
                    <div style={{ paddingTop: '8px', borderTop: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                            <Smartphone size={14} color="#10b981" />
                            <span>Official Heera Staff Camera (Android APK)</span>
                        </div>
                        <a
                            href={staffApkDownloadUrl} onClick={event => { event.currentTarget.href = freshStaffDownloadUrl(); }}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#10b981',
                                fontSize: '0.78rem',
                                fontWeight: 700,
                                textDecoration: 'none',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px'
                            }}
                        >
                            Download Staff App ({staffApkVersion}) <Download size={13} />
                        </a>
                    </div>
                </div>
                <div className="modal-footer" style={{ padding: '12px 24px', borderTop: '1px solid #f1f5f9', display: 'flex', justifyContent: 'flex-end' }}>
                    <button className="btn-primary-admin" onClick={onClose}>Close</button>
                </div>
            </div>
        </div>
    );
};

export default AdminSettingsModal;
