import React from 'react';
import { Calendar, X } from 'lucide-react';
import {
    getSiteBookingSlots, checkBookingConflict, calculateProRataRental
} from '../../services/dataService';

const AdminQuickBookingModal = ({
    quickBookingTarget,
    setQuickBookingTarget,
    handleConfirmQuickBooking,
    handleRemoveSlot
}) => {
    if (!quickBookingTarget) return null;

    const siteSlots = getSiteBookingSlots(quickBookingTarget.site);
    const conflict = checkBookingConflict(siteSlots, quickBookingTarget.startDate, quickBookingTarget.endDate);
    const monthlyRent = quickBookingTarget.site["Rental Per Month"] || quickBookingTarget.site["Avg Monthly Cost (INR)"] || 0;
    const proRata = calculateProRataRental(monthlyRent, quickBookingTarget.startDate, quickBookingTarget.endDate);

    return (
        <div
            className="admin-modal-overlay"
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                width: '100vw',
                height: '100vh',
                zIndex: 99999,
                background: 'rgba(15, 23, 42, 0.65)',
                backdropFilter: 'blur(6px)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '16px'
            }}
            onClick={() => setQuickBookingTarget(null)}
        >
            <div
                className="quick-booking-card"
                style={{
                    maxWidth: '490px',
                    width: '100%',
                    borderRadius: '20px',
                    background: '#ffffff',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
                    border: '1px solid #e2e8f0',
                    maxHeight: 'min(90vh, 700px)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden'
                }}
                onClick={e => e.stopPropagation()}
            >
                {/* 🏷️ Fixed Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 24px 14px 24px', borderBottom: '1px solid #f1f5f9', flexShrink: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ background: '#fee2e2', color: '#ef4444', padding: '10px', borderRadius: '12px', display: 'flex' }}>
                            <Calendar size={22} />
                        </div>
                        <div>
                            <h3 style={{ margin: 0, fontSize: '1.18rem', fontWeight: 800, color: '#0f172a' }}>Schedule Hoarding Slot</h3>
                            <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>
                                {quickBookingTarget.site["Locality Site Location"] || quickBookingTarget.site["Location "] || quickBookingTarget.site.Location}
                                {quickBookingTarget.site.Facing ? ` • ${quickBookingTarget.site.Facing}` : ''}
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={() => setQuickBookingTarget(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: '4px' }}>
                        <X size={20} />
                    </button>
                </div>

                <form
                    onSubmit={handleConfirmQuickBooking}
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        flex: 1,
                        minHeight: 0,
                        overflow: 'hidden',
                        margin: 0
                    }}
                >
                    {/* 📜 Smooth Scrollable Body Without Visible Scrollbar */}
                    <div
                        className="no-scrollbar"
                        style={{
                            padding: '20px 24px',
                            overflowY: 'auto',
                            flex: 1,
                            minHeight: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '14px',
                            scrollbarWidth: 'none',
                            msOverflowStyle: 'none'
                        }}
                    >
                        {/* 📅 Existing Reserved Slots on This Site */}
                        {siteSlots.length > 0 && (
                            <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px' }}>
                                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Calendar size={13} color="#64748b" />
                                    Existing Reserved Slots ({siteSlots.length}):
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                    {siteSlots.map(s => {
                                        const sFmt = new Date(s.start).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
                                        const eFmt = new Date(s.end).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
                                        return (
                                            <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '6px 10px' }}>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', display: 'inline-block' }}></span>
                                                    <strong style={{ fontSize: '0.82rem', color: '#0f172a' }}>{s.client}</strong>
                                                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>({sFmt} → {eFmt})</span>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveSlot(quickBookingTarget.site, s.id)}
                                                    style={{ background: '#fee2e2', border: 'none', borderRadius: '6px', padding: '3px 8px', color: '#b91c1c', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                                                    title="Release this booking slot"
                                                >
                                                    Release
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                <label style={{ fontSize: '0.84rem', fontWeight: 700, color: '#334155' }}>
                                    Client / Advertiser Name <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                {quickBookingTarget.clientName.trim() && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', color: '#059669', fontWeight: 600 }}>
                                        <div style={{
                                            width: '24px',
                                            height: '24px',
                                            borderRadius: '50%',
                                            backgroundColor: '#ffd5dc',
                                            overflow: 'hidden',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
                                        }}>
                                            <img
                                                src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(quickBookingTarget.clientName.trim())}`}
                                                alt="avatar"
                                                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                            />
                                        </div>
                                        <span>Character Avatar</span>
                                    </div>
                                )}
                            </div>
                            <input
                                type="text"
                                required
                                placeholder="e.g. Tata Motors, Samsung, Krishna"
                                value={quickBookingTarget.clientName}
                                onChange={(e) => setQuickBookingTarget({ ...quickBookingTarget, clientName: e.target.value })}
                                style={{ width: '100%', padding: '10px 14px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.9rem', outline: 'none' }}
                                autoFocus
                            />
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                                    Booking Start <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={quickBookingTarget.startDate}
                                    onChange={(e) => setQuickBookingTarget({ ...quickBookingTarget, startDate: e.target.value })}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.86rem', outline: 'none' }}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                                    Booking End <span style={{ color: '#ef4444' }}>*</span>
                                </label>
                                <input
                                    type="date"
                                    required
                                    value={quickBookingTarget.endDate}
                                    onChange={(e) => setQuickBookingTarget({ ...quickBookingTarget, endDate: e.target.value })}
                                    style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid #cbd5e1', fontSize: '0.86rem', outline: 'none' }}
                                />
                            </div>
                        </div>

                        {/* ⚠️ Collision Error Alert / ⚡ Override Controls */}
                        {conflict.conflict && (
                            <div style={{
                                background: quickBookingTarget.isOverride ? '#fffbeb' : '#fef2f2',
                                border: `1px solid ${quickBookingTarget.isOverride ? '#fde68a' : '#fca5a5'}`,
                                borderRadius: '10px',
                                padding: '10px 12px',
                                color: quickBookingTarget.isOverride ? '#92400e' : '#991b1b'
                            }}>
                                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px' }}>
                                    <div style={{ fontSize: '1.1rem', lineHeight: 1 }}>{quickBookingTarget.isOverride ? '⚡' : '🚫'}</div>
                                    <div style={{ flex: 1 }}>
                                        <div style={{ fontWeight: 800, fontSize: '0.82rem' }}>
                                            {quickBookingTarget.isOverride ? 'Override Booking Active' : 'Slot Collision Detected!'}
                                        </div>
                                        <div style={{ fontSize: '0.76rem', marginTop: '2px', color: quickBookingTarget.isOverride ? '#b45309' : '#b91c1c' }}>
                                            {conflict.reason}. {quickBookingTarget.isOverride ? 'Existing slots will be adjusted according to your override mode.' : 'You can enable override or select alternate dates.'}
                                        </div>

                                        {/* Override Controls */}
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', marginTop: '8px' }}>
                                            <label style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, color: '#92400e' }}>
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(quickBookingTarget.isOverride)}
                                                    onChange={(e) => setQuickBookingTarget({
                                                        ...quickBookingTarget,
                                                        isOverride: e.target.checked,
                                                        overrideMode: quickBookingTarget.overrideMode || 'trim'
                                                    })}
                                                    style={{ accentColor: '#d97706', width: '15px', height: '15px' }}
                                                />
                                                <span>⚡ Enable Override Booking</span>
                                            </label>

                                            {quickBookingTarget.isOverride && (
                                                <select
                                                    value={quickBookingTarget.overrideMode || 'trim'}
                                                    onChange={(e) => setQuickBookingTarget({ ...quickBookingTarget, overrideMode: e.target.value })}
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

                                        {quickBookingTarget.isOverride && (
                                            <div style={{ marginTop: '8px' }}>
                                                <input
                                                    type="text"
                                                    placeholder="Reason for override (e.g. VIP client, priority booking)..."
                                                    value={quickBookingTarget.overrideReason || ''}
                                                    onChange={(e) => setQuickBookingTarget({ ...quickBookingTarget, overrideReason: e.target.value })}
                                                    style={{
                                                        width: '100%',
                                                        padding: '6px 10px',
                                                        borderRadius: '6px',
                                                        border: '1px solid #fcd34d',
                                                        fontSize: '0.8rem',
                                                        background: '#ffffff',
                                                        color: '#1e293b'
                                                    }}
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 💰 Pro-Rata Rental Breakdown */}
                        {(!conflict.conflict || quickBookingTarget.isOverride) && quickBookingTarget.startDate && quickBookingTarget.endDate && (
                            <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <div>
                                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#166534' }}>
                                        {proRata.days} Days Campaign
                                    </div>
                                    <div style={{ fontSize: '0.74rem', color: '#15803d' }}>
                                        ₹{proRata.dayRate.toLocaleString('en-IN')}/day • ₹{Number(monthlyRent).toLocaleString('en-IN')}/mo
                                    </div>
                                </div>
                                <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '1.05rem', fontWeight: 800, color: '#15803d' }}>
                                        ₹{proRata.total.toLocaleString('en-IN')}
                                    </div>
                                    <div style={{ fontSize: '0.7rem', color: '#16a34a', fontWeight: 600 }}>
                                        Pro-Rata Rental
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 🔘 Pinned / Sticky Footer Actions */}
                    <div style={{
                        display: 'flex',
                        justifyContent: 'flex-end',
                        gap: '10px',
                        padding: '14px 24px',
                        borderTop: '1px solid #f1f5f9',
                        background: '#ffffff',
                        flexShrink: 0
                    }}>
                        <button
                            type="button"
                            onClick={() => setQuickBookingTarget(null)}
                            style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: '0.86rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={(!quickBookingTarget.isOverride && conflict.conflict) || !quickBookingTarget.clientName.trim()}
                            style={{
                                padding: '10px 22px',
                                borderRadius: '10px',
                                border: 'none',
                                background: (!quickBookingTarget.isOverride && conflict.conflict) ? '#94a3b8' : quickBookingTarget.isOverride ? '#d97706' : '#ef4444',
                                color: '#ffffff',
                                fontSize: '0.86rem',
                                fontWeight: 800,
                                cursor: (!quickBookingTarget.isOverride && conflict.conflict) ? 'not-allowed' : 'pointer',
                                boxShadow: (!quickBookingTarget.isOverride && conflict.conflict) ? 'none' : quickBookingTarget.isOverride ? '0 4px 14px rgba(217, 119, 6, 0.35)' : '0 4px 14px rgba(239, 68, 68, 0.35)',
                                opacity: (!quickBookingTarget.isOverride && conflict.conflict) ? 0.7 : 1
                            }}
                        >
                            {conflict.conflict && quickBookingTarget.isOverride ? '⚡ Confirm Override Booking' : conflict.conflict ? 'Cannot Book (Date Clash)' : 'Confirm Booking'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default AdminQuickBookingModal;
