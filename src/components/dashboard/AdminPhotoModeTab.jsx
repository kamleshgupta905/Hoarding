import { useCallback, useEffect, useRef, useState } from 'react';
import { CalendarDays, Camera, MapPin, RefreshCw, Trash2, X } from 'lucide-react';
import { getImageUrl } from '../../services/dataService';
import { bookPhotoModeSite, fetchPhotoModeUploads, removePhotoModeUploads, STAFF_CAMERA_REFRESH_MS } from '../../services/staffCameraSettings';
import './AdminPhotoMode.css';

const siteFields = [
    ['siteName', 'Site name / landmark', true],
    ['city', 'City', true],
    ['locality', 'Locality / area'],
    ['facing', 'Facing / traffic view'],
    ['width', 'Width (ft)', false, 'number'],
    ['height', 'Height (ft)', false, 'number'],
    ['lighting', 'Media format', false, 'lighting'],
    ['rent', 'Monthly rent (₹)', false, 'number'],
];
const bookingFields = [
    ['client', 'Client name', true],
    ['start', 'Start date', true, 'date'],
    ['end', 'End date', true, 'date'],
];

function BookingForm({ upload, onClose, onBooked }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [start, setStart] = useState('');
    const dialog = useRef(null);

    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);

    const submit = async event => {
        event.preventDefault();
        if (busy) return;
        const details = Object.fromEntries(new FormData(event.currentTarget));
        if (details.start > details.end) {
            setError('End date must be on or after the start date.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const result = await bookPhotoModeSite(upload.UploadId, details);
            onBooked(result);
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    const field = ([name, label, required, type = 'text']) => (
        <div className="admin-photo-field" key={name}>
            <label htmlFor={'photo-booking-' + name}>{label}</label>
            {type === 'lighting' ? (
                <select id={'photo-booking-' + name} name={name} defaultValue="">
                    <option value="">Select format</option>
                    <option>Front Lit</option>
                    <option>Back Lit</option>
                    <option>Non Lit</option>
                </select>
            ) : (
                <input id={'photo-booking-' + name} name={name} type={type} required={required} maxLength={type === 'text' ? 150 : undefined}
                    min={name === 'end' ? start || undefined : type === 'number' ? (name === 'rent' ? '0' : '0.01') : undefined}
                    step={type === 'number' ? '0.01' : undefined}
                    onChange={name === 'start' ? event => setStart(event.target.value) : undefined} />
            )}
        </div>
    );

    return (
        <dialog ref={dialog} className="admin-photo-dialog" aria-labelledby="book-photo-title"
            onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
            <form onSubmit={submit}>
                <header>
                    <h3 id="book-photo-title">Book a new site</h3>
                    <button type="button" aria-label="Close booking" className="admin-photo-close" disabled={busy} onClick={onClose}><X size={19} /></button>
                </header>
                <div className="admin-photo-form-content">
                    <div className="admin-photo-form-preview">
                        <img className="admin-photo-form-image" src={getImageUrl(upload)} alt="GPS-stamped staff photo" />
                        <div className="admin-photo-gps"><MapPin size={15} /> {upload.Latitude}, {upload.Longitude}</div>
                    </div>
                    <div>
                        <fieldset disabled={busy}>
                            <legend>Inventory details</legend>
                            <div className="admin-photo-fields">{siteFields.map(field)}</div>
                            <details className="admin-photo-traffic">
                                <summary>Traffic direction (optional)</summary>
                                <div className="admin-photo-fields">
                                    {field(['trafficFrom', 'Traffic from'])}
                                    {field(['trafficTo', 'Traffic to'])}
                                </div>
                            </details>
                        </fieldset>
                        <fieldset disabled={busy}>
                            <legend>Booking details</legend>
                            <div className="admin-photo-fields">{bookingFields.map(field)}</div>
                        </fieldset>
                    </div>
                </div>
                <footer>
                    {error && <p role="alert" className="admin-photo-error">{error}</p>}
                    <button type="submit" className="btn-primary-admin" disabled={busy}>
                        <CalendarDays size={16} /> {busy ? 'Saving booking…' : 'Create site & book'}
                    </button>
                </footer>
            </form>
        </dialog>
    );
}

function RemovalDialog({ target, busy, error, onClose, onConfirm }) {
    const dialog = useRef(null);
    useEffect(() => {
        const element = dialog.current;
        element.showModal();
        return () => element.close();
    }, []);
    return (
        <dialog ref={dialog} className="admin-photo-dialog admin-photo-confirm" aria-labelledby="remove-photo-title"
            onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
            <header>
                <h3 id="remove-photo-title">{target.all ? 'Clear Photo Mode?' : 'Delete this photo?'}</h3>
                <button type="button" className="admin-photo-close" aria-label="Close confirmation" disabled={busy} onClick={onClose}><X size={19} /></button>
            </header>
            <div className="admin-photo-confirm-body">
                <p>{target.all ? `Remove these ${target.ids.length} photos from Photo Mode?` : 'Remove this photo from Photo Mode?'}</p>
                <p>Saved sites and bookings remain available in Inventory.</p>
                {error && <p role="alert" className="admin-photo-error">{error}</p>}
            </div>
            <footer>
                <button type="button" className="admin-photo-refresh" disabled={busy} onClick={onClose}>Cancel</button>
                <button type="button" className="admin-photo-delete" disabled={busy} onClick={onConfirm}>
                    <Trash2 size={16} /> {busy ? 'Removing…' : target.all ? 'Clear all photos' : 'Delete photo'}
                </button>
            </footer>
        </dialog>
    );
}

export default function AdminPhotoModeTab({ onSiteBooked, onPreviewPhoto }) {
    const [uploads, setUploads] = useState(null);
    const [selected, setSelected] = useState(null);
    const [error, setError] = useState('');
    const [bookedNotice, setBookedNotice] = useState('');
    const [removal, setRemoval] = useState(null);
    const [removing, setRemoving] = useState(false);
    const [removalError, setRemovalError] = useState('');
    const removingRef = useRef(false);
    const requestId = useRef(0);
    const refreshing = useRef(false);

    const refresh = useCallback(async () => {
        if (refreshing.current || removingRef.current || document.hidden) return;
        refreshing.current = true;
        const id = ++requestId.current;
        try {
            const list = await fetchPhotoModeUploads();
            if (id === requestId.current) {
                setUploads(list);
                setError('');
            }
        } catch (err) {
            if (id === requestId.current) setError(err.message);
        } finally {
            refreshing.current = false;
        }
    }, []);

    useEffect(() => {
        refresh();
        const timer = window.setInterval(refresh, STAFF_CAMERA_REFRESH_MS);
        document.addEventListener('visibilitychange', refresh);
        window.addEventListener('online', refresh);
        return () => {
            requestId.current += 1;
            window.clearInterval(timer);
            document.removeEventListener('visibilitychange', refresh);
            window.removeEventListener('online', refresh);
        };
    }, [refresh]);

    const handleBooked = result => {
        const id = selected.UploadId;
        requestId.current += 1;
        setUploads(current => current.map(upload => upload.UploadId === id
            ? { ...upload, Status: 'PHOTO_MODE_BOOKED', ApprovedSite: result.siteName }
            : upload));
        setBookedNotice(result.siteName + ' booked and added to inventory.');
        setSelected(null);
        onSiteBooked(result);
    };

    const confirmRemoval = async () => {
        if (removingRef.current) return;
        removingRef.current = true;
        requestId.current += 1;
        setRemoving(true);
        setRemovalError('');
        try {
            const removedIds = await removePhotoModeUploads(removal.ids);
            requestId.current += 1;
            setUploads(current => current.filter(upload => !removedIds.includes(String(upload.UploadId))));
            setBookedNotice(removedIds.length === 1 ? 'Photo deleted from Photo Mode.' : `${removedIds.length} photos cleared from Photo Mode.`);
            setError('');
            setRemoval(null);
        } catch (err) {
            setRemovalError(err.message);
        } finally {
            removingRef.current = false;
            setRemoving(false);
        }
    };

    const openRemoval = target => {
        setRemovalError('');
        setRemoval(target);
    };

    const captureTime = upload => {
        const date = new Date(upload.CapturedAt || upload.ReceivedAt);
        return Number.isNaN(date.getTime()) ? '' : date.toLocaleString('en-IN', {
            dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
        });
    };

    return (
        <section className="admin-photo-mode">
            <header className="admin-photo-heading">
                <div>
                    <h2>Photo Mode</h2>
                    <p>Use a staff GPS photo to create and book a new hoarding site.</p>
                </div>
                <div className="admin-photo-actions">
                    <button type="button" className="admin-photo-refresh" disabled={removing} onClick={refresh}><RefreshCw size={16} /> Refresh</button>
                    <button type="button" className="admin-photo-delete" disabled={!uploads?.length || removing}
                        onClick={() => openRemoval({ all: true, ids: uploads.map(upload => upload.UploadId) })}>
                        <Trash2 size={16} /> Clear all
                    </button>
                </div>
            </header>
            {error && <p role="alert" className="admin-photo-error">{error}</p>}
            {bookedNotice && <p role="status" className="admin-photo-success">{bookedNotice}</p>}
            {!uploads && !error && <p role="status">Loading staff photos…</p>}
            {uploads?.length === 0 && <div className="admin-photo-empty"><Camera size={25} /><p>Waiting for staff photos. Turn on Photo Mode in Settings to send new photos here.</p></div>}
            <div className="admin-photo-grid">
                {uploads?.map(upload => {
                    const booked = upload.Status === 'PHOTO_MODE_BOOKED';
                    return (
                        <article key={upload.UploadId} className="admin-photo-card">
                            <button type="button" className="admin-photo-preview" aria-label="Open staff photo"
                                onClick={() => onPreviewPhoto(upload)}>
                                <img src={getImageUrl(upload)} alt="GPS-stamped staff photo" loading="lazy" />
                            </button>
                            <div className="admin-photo-details">
                                <strong>{booked ? upload.ApprovedSite : 'New site photo'}</strong>
                                <time>{captureTime(upload)}</time>
                                <span><MapPin size={14} /> {upload.Latitude}, {upload.Longitude}</span>
                                <div className="admin-photo-actions">
                                    {booked
                                        ? <span className="admin-photo-success">Booked</span>
                                        : <button type="button" className="btn-primary-admin" disabled={removing} onClick={() => setSelected(upload)}>
                                            <CalendarDays size={16} /> Book new site
                                        </button>}
                                    <button type="button" className="admin-photo-delete" disabled={removing}
                                        onClick={() => openRemoval({ all: false, ids: [upload.UploadId] })}><Trash2 size={15} /> Delete</button>
                                </div>
                            </div>
                        </article>
                    );
                })}
            </div>
            {selected && <BookingForm upload={selected} onClose={() => setSelected(null)} onBooked={handleBooked} />}
            {removal && <RemovalDialog target={removal} busy={removing} error={removalError}
                onClose={() => setRemoval(null)} onConfirm={confirmRemoval} />}
        </section>
    );
}
