import React from 'react';
import { motion } from 'motion/react';
import {
    RefreshCw, Layers, Search, Calendar, ExternalLink, MapPin,
    ArrowRightLeft, RotateCcw, X, Edit3, Trash2
} from 'lucide-react';
import RenewalAlertRadar from '../RenewalAlertRadar';
import {
    getSiteBookingSlots, calculateProRataRental, parseBookingDate, getDisplacedBookingSlots
} from '../../services/dataService';
import { matchesAllKeywordsFuzzy } from '../../core/fuzzySearch';

const AVATAR_BGS = ['#ffd5dc', '#ffdfbf', '#b6e3f4', '#c0aede', '#d1d4f9', '#fed7aa', '#fbcfe8', '#e9d5ff'];

const AdminBookingsLeadsTab = ({
    hoardings,
    clientStatusFilter,
    setClientStatusFilter,
    clientSearchTerm,
    setClientSearchTerm,
    handleSyncAllBookingsToCloud,
    isSyncingBookingsToCloud,
    setIsBulkBookingOpen,
    setSelectedHoarding,
    setFormData,
    setIsEditModalOpen,
    handleOpenRenewalBooking,
    handleStatusClick,
    navigate,
    setShiftingSlotTarget,
    handleRestoreDisplacedSlot,
    handleDismissDisplacedSlot,
    setEditingSlotTarget,
    handleRemoveSlot
}) => {
    const allBookings = [];
    const todayStr = new Date().toISOString().split('T')[0];

    hoardings.forEach(h => {
        const slots = getSiteBookingSlots(h);
        slots.forEach(slot => {
            const proRata = calculateProRataRental(
                h['Rental Per Month'] || h['Avg Monthly Cost (INR)'] || 0,
                slot.start,
                slot.end
            );
            const parsedStart = parseBookingDate(slot.start);
            const parsedEnd = parseBookingDate(slot.end);
            const now = new Date();
            const todayZero = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

            let daysRemaining = null;
            let isTodayActive = false;
            let isUpcoming = false;
            let isCompleted = false;
            let isExpiringSoon = false;
            let isCritical = false;
            const isOverdue = false;

            if (parsedEnd) {
                const endZero = new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate()).getTime();
                daysRemaining = Math.round((endZero - todayZero) / (1000 * 60 * 60 * 24));
            }

            if (parsedStart && parsedEnd) {
                const startZero = new Date(parsedStart.getFullYear(), parsedStart.getMonth(), parsedStart.getDate()).getTime();
                const endZero = new Date(parsedEnd.getFullYear(), parsedEnd.getMonth(), parsedEnd.getDate()).getTime();
                if (todayZero >= startZero && todayZero <= endZero) {
                    isTodayActive = true;
                    if (daysRemaining !== null) {
                        if (daysRemaining <= 5) isCritical = true;
                        if (daysRemaining <= 15) isExpiringSoon = true;
                    }
                } else if (todayZero < startZero) {
                    isUpcoming = true;
                } else if (todayZero > endZero) {
                    isCompleted = true;
                }
            } else if (parsedEnd) {
                if (daysRemaining !== null && daysRemaining >= 0) {
                    isTodayActive = true;
                    if (daysRemaining <= 5) isCritical = true;
                    if (daysRemaining <= 15) isExpiringSoon = true;
                } else if (daysRemaining !== null && daysRemaining < 0) {
                    isCompleted = true;
                }
            } else {
                isTodayActive = Boolean(slot.start && slot.end && slot.start <= todayStr && slot.end >= todayStr);
                isUpcoming = Boolean(slot.start && slot.start > todayStr);
                isCompleted = Boolean(slot.end && slot.end < todayStr);
            }

            allBookings.push({
                site: h,
                slot: slot,
                clientName: String(slot.client || h.BookedBy || 'Client').trim(),
                location: String(h['Location '] || h.Location || h['Locality Site Location'] || 'Unknown Location'),
                city: String(h.City || 'Unknown'),
                facing: String(h.Facing || h['Traffic View'] || '').trim(),
                trafficFrom: String(h['Traffic From'] || '').trim(),
                trafficTo: String(h['Traffic To'] || '').trim(),
                trafficFlow: (h['Traffic From'] && h['Traffic To']) ? `${h['Traffic From']} → ${h['Traffic To']}` : (h['Traffic From'] || h['Traffic To'] || ''),
                latLong: String(h['Lat-Long'] || h['Lat Long (Concatenated)'] || (h.Latitude && h.Longitude ? `${h.Latitude}, ${h.Longitude}` : '')).trim(),
                monthlyPrice: Number(h['Rental Per Month'] || h['Avg Monthly Cost (INR)'] || 0) || 0,
                proRataAmount: slot.amount || proRata.total,
                proRataDays: slot.days || proRata.days,
                start: slot.start,
                end: slot.end,
                parsedStart,
                parsedEnd,
                daysRemaining,
                isTodayActive,
                isUpcoming,
                isCompleted,
                isExpiringSoon,
                isCritical,
                isOverdue
            });
        });
    });

    // Load displaced & overridden bookings
    const displacedList = getDisplacedBookingSlots();
    displacedList.forEach(disp => {
        const originalSite = hoardings.find(h =>
            (disp.siteId && (h._SiteID === disp.siteId || h.UniqueID === disp.siteId || h.ID === disp.siteId)) ||
            (disp.siteSL && String(h.SL) === String(disp.siteSL)) ||
            (disp.siteLocation && (h['Location '] === disp.siteLocation || h.Location === disp.siteLocation))
        ) || {
            SL: disp.siteSL || '?',
            'Location ': disp.siteLocation || 'Original Location',
            City: disp.siteCity || 'Unknown',
            Facing: disp.siteFacing || 'N/A'
        };

        const proRata = calculateProRataRental(
            originalSite['Rental Per Month'] || originalSite['Avg Monthly Cost (INR)'] || 0,
            disp.start || disp.originalStart,
            disp.end || disp.originalEnd
        );

        allBookings.push({
            site: originalSite,
            slot: {
                id: disp.slotId || disp.id,
                client: disp.client || disp.clientName || 'Overridden Client',
                start: disp.start || disp.originalStart,
                end: disp.end || disp.originalEnd,
                amount: disp.amount || proRata.total,
                days: disp.days || proRata.days
            },
            displacedData: disp,
            isDisplaced: true,
            clientName: String(disp.client || disp.clientName || 'Overridden Client').trim(),
            location: String(disp.siteLocation || originalSite['Location '] || originalSite.Location || 'Unknown Location'),
            city: String(disp.siteCity || originalSite.City || 'Unknown'),
            facing: String(disp.siteFacing || originalSite.Facing || '').trim(),
            trafficFrom: String(originalSite['Traffic From'] || '').trim(),
            trafficTo: String(originalSite['Traffic To'] || '').trim(),
            trafficFlow: (originalSite['Traffic From'] && originalSite['Traffic To']) ? `${originalSite['Traffic From']} → ${originalSite['Traffic To']}` : (originalSite['Traffic From'] || originalSite['Traffic To'] || ''),
            latLong: String(originalSite['Lat-Long'] || originalSite['Lat Long (Concatenated)'] || '').trim(),
            monthlyPrice: Number(originalSite['Rental Per Month'] || originalSite['Avg Monthly Cost (INR)'] || 0) || 0,
            proRataAmount: disp.amount || proRata.total,
            proRataDays: disp.days || proRata.days,
            start: disp.start || disp.originalStart,
            end: disp.end || disp.originalEnd,
            isTodayActive: false,
            isUpcoming: false,
            isCompleted: false,
            isExpiringSoon: false,
            isCritical: false,
            isOverdue: false,
            daysRemaining: null
        });
    });

    const totalBookingsCount = allBookings.length;
    const activeBookingsCount = allBookings.filter(b => b.isTodayActive && !b.isDisplaced).length;
    const expiringBookingsCount = allBookings.filter(b => b.isExpiringSoon && !b.isDisplaced).length;
    const upcomingBookingsCount = allBookings.filter(b => b.isUpcoming && !b.isDisplaced).length;
    const completedBookingsCount = allBookings.filter(b => b.isCompleted && !b.isDisplaced).length;
    const displacedBookingsCount = allBookings.filter(b => b.isDisplaced).length;

    const filteredBookings = allBookings.filter(b => {
        if (clientStatusFilter === 'active' && (!b.isTodayActive || b.isDisplaced)) return false;
        if (clientStatusFilter === 'expiring' && (!b.isExpiringSoon || b.isDisplaced)) return false;
        if (clientStatusFilter === 'upcoming' && (!b.isUpcoming || b.isDisplaced)) return false;
        if (clientStatusFilter === 'completed' && (!b.isCompleted || b.isDisplaced)) return false;
        if (clientStatusFilter === 'displaced' && !b.isDisplaced) return false;

        const search = clientSearchTerm.trim();
        if (!search) return true;
        const clientTarget = `${b.clientName} ${b.location} ${b.city} ${b.facing}`;
        return matchesAllKeywordsFuzzy(clientTarget, search);
    });

    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="tab-content clients-tab"
            style={{
                padding: '24px 32px 60px',
                background: '#f3f4f6',
                minHeight: 'calc(100vh - 72px)',
                fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
            }}
        >
            {/* 🌟 Header Section */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '14px' }}>
                <div>
                    <h1 style={{ fontSize: '1.625rem', fontWeight: 700, color: '#111827', margin: '0 0 2px 0', letterSpacing: '-0.02em' }}>
                        Clients & Booking
                    </h1>
                    <p style={{ color: '#6b7280', fontSize: '0.8125rem', margin: 0, fontWeight: 400 }}>
                        {allBookings.length} active & scheduled bookings across all media locations
                    </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <button
                        type="button"
                        onClick={handleSyncAllBookingsToCloud}
                        disabled={isSyncingBookingsToCloud}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '10px 18px',
                            borderRadius: '10px',
                            background: isSyncingBookingsToCloud ? '#94a3b8' : '#2563eb',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '0.86rem',
                            border: 'none',
                            cursor: isSyncingBookingsToCloud ? 'not-allowed' : 'pointer',
                            boxShadow: isSyncingBookingsToCloud ? 'none' : '0 4px 12px rgba(37, 99, 235, 0.25)',
                            transition: 'all 0.2s ease'
                        }}
                        title="Push all active desktop bookings to Google Cloud so they appear immediately on Web"
                    >
                        <RefreshCw size={16} className={isSyncingBookingsToCloud ? 'animate-spin' : ''} />
                        {isSyncingBookingsToCloud ? 'Syncing...' : 'Sync to Web / Cloud'}
                    </button>
                    <button
                        type="button"
                        onClick={() => setIsBulkBookingOpen(true)}
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '10px 20px',
                            borderRadius: '10px',
                            background: '#10b981',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '0.86rem',
                            border: 'none',
                            cursor: 'pointer',
                            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.25)'
                        }}
                        title="Open Multi-Client Bulk Campaign Onboarding Wizard"
                    >
                        <Layers size={16} /> Bulk Campaign Onboarding
                    </button>
                </div>
            </div>

            {/* 🚨 15-Days Renewal Predictor Radar */}
            <div style={{ marginBottom: '22px' }}>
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
            </div>

            {/* 🔍 Search Box & Slot Status Filter Bar */}
            <div style={{ background: '#ffffff', borderRadius: '16px', padding: '16px 20px', marginBottom: '20px', border: '1px solid #f3f4f6', boxShadow: '0 1px 3px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ background: '#f3f4f6', borderRadius: '9999px', padding: '10px 20px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Search size={18} color="#9ca3af" />
                    <input
                        type="text"
                        placeholder="Search bookings by client, location, facing or city..."
                        value={clientSearchTerm}
                        onChange={(e) => setClientSearchTerm(e.target.value)}
                        style={{ border: 'none', background: 'transparent', outline: 'none', width: '100%', fontSize: '0.9rem', color: '#111827', fontWeight: 500 }}
                    />
                    {clientSearchTerm && (
                        <button onClick={() => setClientSearchTerm('')} style={{ color: '#9ca3af', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer', background: 'transparent', border: 'none' }}>✕</button>
                    )}
                </div>

                {/* 🎛️ Slot Status Filter Chips */}
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                        type="button"
                        onClick={() => setClientStatusFilter('All')}
                        style={{
                            padding: '7px 14px',
                            borderRadius: '20px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: 'none',
                            cursor: 'pointer',
                            background: clientStatusFilter === 'All' ? '#111827' : '#f3f4f6',
                            color: clientStatusFilter === 'All' ? '#ffffff' : '#4b5563',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '7px',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <span>All Slots</span>
                        <span style={{
                            fontSize: '0.7rem',
                            background: clientStatusFilter === 'All' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.06)',
                            padding: '2px 7px',
                            borderRadius: '10px'
                        }}>{totalBookingsCount}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setClientStatusFilter('active')}
                        style={{
                            padding: '7px 14px',
                            borderRadius: '20px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: clientStatusFilter === 'active' ? '1px solid #dc2626' : '1px solid #fee2e2',
                            cursor: 'pointer',
                            background: clientStatusFilter === 'active' ? '#ef4444' : '#fef2f2',
                            color: clientStatusFilter === 'active' ? '#ffffff' : '#b91c1c',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '7px',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: clientStatusFilter === 'active' ? '#fff' : '#ef4444' }}></span>
                        <span>Active Today</span>
                        <span style={{
                            fontSize: '0.7rem',
                            background: clientStatusFilter === 'active' ? 'rgba(255,255,255,0.2)' : '#fee2e2',
                            padding: '2px 7px',
                            borderRadius: '10px'
                        }}>{activeBookingsCount}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setClientStatusFilter('expiring')}
                        style={{
                            padding: '7px 14px',
                            borderRadius: '20px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: clientStatusFilter === 'expiring' ? '1px solid #d97706' : '1px solid #fef3c7',
                            cursor: 'pointer',
                            background: clientStatusFilter === 'expiring' ? '#f59e0b' : '#fffbeb',
                            color: clientStatusFilter === 'expiring' ? '#ffffff' : '#b45309',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '7px',
                            transition: 'all 0.15s ease'
                        }}
                        title="View bookings expiring within the next 15 days"
                    >
                        <span>⚠️</span>
                        <span>Expiring Soon (≤15d)</span>
                        <span style={{
                            fontSize: '0.7rem',
                            background: clientStatusFilter === 'expiring' ? 'rgba(255,255,255,0.2)' : '#fef3c7',
                            padding: '2px 7px',
                            borderRadius: '10px'
                        }}>{expiringBookingsCount}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setClientStatusFilter('upcoming')}
                        style={{
                            padding: '7px 14px',
                            borderRadius: '20px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: clientStatusFilter === 'upcoming' ? '1px solid #d97706' : '1px solid #fef3c7',
                            cursor: 'pointer',
                            background: clientStatusFilter === 'upcoming' ? '#f59e0b' : '#fffbeb',
                            color: clientStatusFilter === 'upcoming' ? '#ffffff' : '#b45309',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '7px',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <span>⏳</span>
                        <span>Upcoming Slots</span>
                        <span style={{
                            fontSize: '0.7rem',
                            background: clientStatusFilter === 'upcoming' ? 'rgba(255,255,255,0.2)' : '#fef3c7',
                            padding: '2px 7px',
                            borderRadius: '10px'
                        }}>{upcomingBookingsCount}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setClientStatusFilter('completed')}
                        style={{
                            padding: '7px 14px',
                            borderRadius: '20px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: 'none',
                            cursor: 'pointer',
                            background: clientStatusFilter === 'completed' ? '#6b7280' : '#f3f4f6',
                            color: clientStatusFilter === 'completed' ? '#ffffff' : '#6b7280',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '7px',
                            transition: 'all 0.15s ease'
                        }}
                    >
                        <span>🏁</span>
                        <span>Completed</span>
                        <span style={{
                            fontSize: '0.7rem',
                            background: clientStatusFilter === 'completed' ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.06)',
                            padding: '2px 7px',
                            borderRadius: '10px'
                        }}>{completedBookingsCount}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => setClientStatusFilter('displaced')}
                        style={{
                            padding: '7px 14px',
                            borderRadius: '20px',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            border: clientStatusFilter === 'displaced' ? '1px solid #7c3aed' : '1px solid #ede9fe',
                            cursor: 'pointer',
                            background: clientStatusFilter === 'displaced' ? '#8b5cf6' : '#f5f3ff',
                            color: clientStatusFilter === 'displaced' ? '#ffffff' : '#6d28d9',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '7px',
                            transition: 'all 0.15s ease'
                        }}
                        title="View bookings displaced or trimmed by override bookings"
                    >
                        <span>⚡</span>
                        <span>Overridden / Displaced</span>
                        <span style={{
                            fontSize: '0.7rem',
                            background: clientStatusFilter === 'displaced' ? 'rgba(255,255,255,0.2)' : '#ede9fe',
                            padding: '2px 7px',
                            borderRadius: '10px'
                        }}>{displacedBookingsCount}</span>
                    </button>
                </div>
            </div>

            {/* 📋 Bookings Table */}
            <div style={{ background: '#ffffff', borderRadius: '16px', padding: '20px 24px', border: '1px solid #f3f4f6', boxShadow: '0 1px 3px rgba(0,0,0,0.03)', overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '940px' }}>
                    <thead>
                        <tr style={{ borderBottom: '1px solid #f3f4f6' }}>
                            <th style={{ padding: '14px 16px', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', width: '210px' }}>CLIENT / ADVERTISER</th>
                            <th style={{ padding: '14px 16px', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', width: '250px' }}>SITE LOCATION</th>
                            <th style={{ padding: '14px 16px', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', width: '170px' }}>FACING / TRAFFIC</th>
                            <th style={{ padding: '14px 16px', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', width: '150px' }}>RENTAL / VALUE</th>
                            <th style={{ padding: '14px 16px', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', width: '180px' }}>BOOKING DATES</th>
                            <th style={{ padding: '14px 16px', fontSize: '0.75rem', fontWeight: 600, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.05em', width: '130px', textAlign: 'center' }}>ACTION</th>
                        </tr>
                    </thead>
                    <tbody>
                        {filteredBookings.length === 0 ? (
                            <tr>
                                <td colSpan={6} style={{ padding: '60px 20px', textAlign: 'center' }}>
                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                                        <div style={{ width: '52px', height: '52px', borderRadius: '50%', background: '#f3f4f6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#9ca3af' }}>
                                            <Calendar size={24} />
                                        </div>
                                        <strong style={{ fontSize: '1rem', color: '#111827', fontWeight: 600 }}>No Bookings Found</strong>
                                        <p style={{ color: '#6b7280', fontSize: '0.8125rem', margin: 0, maxWidth: '400px' }}>
                                            {clientSearchTerm ? 'No bookings match your search query.' : 'Booked hoarding sites will appear here.'}
                                        </p>
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            filteredBookings.map((b, idx) => {
                                const clientName = b.clientName;
                                const avatarBg = AVATAR_BGS[idx % AVATAR_BGS.length];
                                const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(clientName)}`;
                                const start = b.start ? new Date(b.start).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : 'Unknown';
                                const end = b.end ? new Date(b.end).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Ongoing';

                                return (
                                    <tr
                                        key={`${b.site.SL || idx}-${b.slot.id || idx}`}
                                        style={{
                                            borderBottom: idx === filteredBookings.length - 1 ? 'none' : '1px solid #f3f4f6',
                                            transition: 'background 0.15s ease'
                                        }}
                                        onMouseEnter={(e) => e.currentTarget.style.background = '#f9fafb'}
                                        onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                                    >
                                        {/* CLIENT (Avatar + Name) */}
                                        <td style={{ padding: '16px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                                                <div style={{
                                                    width: '42px', height: '42px', borderRadius: '50%', backgroundColor: avatarBg, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: '0 2px 6px rgba(0,0,0,0.06)'
                                                }}>
                                                    <img src={avatarUrl} alt={clientName} style={{ width: '100%', height: '100%', objectFit: 'contain' }} onError={(e) => e.currentTarget.style.display = 'none'} />
                                                </div>
                                                <div>
                                                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#111827' }}>
                                                        {clientName}
                                                    </div>
                                                    <div style={{ fontSize: '0.75rem', color: '#6b7280', fontWeight: 500 }}>
                                                        SL #{b.site.SL || idx + 1}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>

                                        {/* SITE LOCATION, CITY & LAT-LONG */}
                                        <td style={{ padding: '16px' }}>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const slVal = b.site?.SL || b.sl;
                                                    const facingVal = b.site?.Facing || b.facing;
                                                    const idVal = b.site?._SiteID || b.siteId;
                                                    const q = [
                                                        slVal ? `sl=${encodeURIComponent(slVal)}` : '',
                                                        facingVal ? `facing=${encodeURIComponent(facingVal)}` : '',
                                                        idVal ? `id=${encodeURIComponent(idVal)}` : ''
                                                    ].filter(Boolean).join('&');
                                                    navigate(`/${encodeURIComponent(b.city || b.site?.City || 'city')}/${encodeURIComponent(b.location || '')}${q ? '?' + q : ''}`);
                                                }}
                                                title="Open the public site page a client would see"
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    background: 'none',
                                                    border: 'none',
                                                    padding: 0,
                                                    marginBottom: '4px',
                                                    fontSize: '0.9rem',
                                                    color: '#111827',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    textAlign: 'left'
                                                }}
                                                onMouseEnter={e => { e.currentTarget.style.color = '#4338ca'; e.currentTarget.style.textDecoration = 'underline'; }}
                                                onMouseLeave={e => { e.currentTarget.style.color = '#111827'; e.currentTarget.style.textDecoration = 'none'; }}
                                            >
                                                {b.location}
                                                <ExternalLink size={12} style={{ flexShrink: 0, opacity: 0.55 }} />
                                            </button>

                                            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '6px' }}>
                                                {b.city && (
                                                    <span style={{ fontSize: '0.72rem', color: '#374151', background: '#f3f4f6', padding: '2px 8px', borderRadius: '4px', fontWeight: 600, border: '1px solid #e5e7eb' }}>
                                                        {b.city}
                                                    </span>
                                                )}
                                                <span style={{ fontSize: '0.75rem', color: '#6b7280', fontWeight: 500 }}>
                                                    {b.site.Media || 'Unipole'} • {b.site.Dimensions || (b.site.Width && b.site.Height ? `${b.site.Width}×${b.site.Height} ft` : (b.site.Width || ''))}
                                                </span>
                                            </div>

                                            {b.latLong && (
                                                <a
                                                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.latLong)}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    style={{
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '4px',
                                                        fontSize: '0.72rem',
                                                        color: '#dc2626',
                                                        background: '#fef2f2',
                                                        padding: '2px 8px',
                                                        borderRadius: '4px',
                                                        textDecoration: 'none',
                                                        fontWeight: 600,
                                                        border: '1px solid #fee2e2',
                                                        transition: 'all 0.15s ease'
                                                    }}
                                                    title="Open in Google Maps"
                                                >
                                                    <MapPin size={11} color="#dc2626" />
                                                    <span>{b.latLong}</span>
                                                </a>
                                            )}
                                        </td>

                                        {/* FACING & TRAFFIC FLOW */}
                                        <td style={{ padding: '16px' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', alignItems: 'flex-start' }}>
                                                <span style={{ padding: '3px 9px', background: '#e0e7ff', borderRadius: '6px', fontSize: '0.75rem', fontWeight: 700, color: '#4338ca', border: '1px solid #c7d2fe' }}>
                                                    {b.facing || 'N/A'}
                                                </span>
                                                {b.trafficFlow && (
                                                    <div style={{
                                                        fontSize: '0.72rem',
                                                        color: '#475569',
                                                        background: '#f8fafc',
                                                        padding: '3px 8px',
                                                        borderRadius: '5px',
                                                        border: '1px solid #e2e8f0',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        gap: '4px',
                                                        fontWeight: 500,
                                                        lineHeight: 1.3
                                                    }}>
                                                        <span>{b.trafficFlow}</span>
                                                    </div>
                                                )}
                                            </div>
                                        </td>

                                        {/* RENTAL / VALUE (Pro-Rata) */}
                                        <td style={{ padding: '16px' }}>
                                            <div style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#10b981' }}>
                                                ₹{Number(b.proRataAmount).toLocaleString('en-IN')}
                                            </div>
                                            <div style={{ fontSize: '0.72rem', color: '#6b7280' }}>
                                                ₹{Number(b.monthlyPrice).toLocaleString('en-IN')}/mo • {b.proRataDays} days
                                            </div>
                                        </td>

                                        {/* BOOKING DATES */}
                                        <td style={{ padding: '16px' }}>
                                            <div style={{ fontSize: '0.8125rem', color: '#1e293b', fontWeight: 600 }}>
                                                {start} → {end}
                                            </div>
                                            <div style={{ marginTop: '3px' }}>
                                                {b.isDisplaced ? (
                                                    <span style={{ fontSize: '0.68rem', padding: '2px 7px', background: '#ede9fe', color: '#6d28d9', borderRadius: '4px', fontWeight: 700, border: '1px solid #ddd6fe', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                        ⚡ Displaced ({b.displacedData?.status || 'Overridden'})
                                                    </span>
                                                ) : b.isTodayActive ? (
                                                    b.daysRemaining !== null ? (
                                                        b.daysRemaining <= 0 ? (
                                                            <span style={{ fontSize: '0.68rem', padding: '2px 8px', background: '#fee2e2', color: '#991b1b', borderRadius: '4px', fontWeight: 800, border: '1px solid #fca5a5', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                🔴 Expires Today!
                                                            </span>
                                                        ) : b.daysRemaining === 1 ? (
                                                            <span style={{ fontSize: '0.68rem', padding: '2px 8px', background: '#fee2e2', color: '#991b1b', borderRadius: '4px', fontWeight: 800, border: '1px solid #fca5a5', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                🔴 Expires Tomorrow!
                                                            </span>
                                                        ) : b.daysRemaining <= 5 ? (
                                                            <span style={{ fontSize: '0.68rem', padding: '2px 8px', background: '#fee2e2', color: '#b91c1c', borderRadius: '4px', fontWeight: 800, border: '1px solid #fca5a5', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                🔴 Critical: {b.daysRemaining}d left
                                                            </span>
                                                        ) : b.daysRemaining <= 15 ? (
                                                            <span style={{ fontSize: '0.68rem', padding: '2px 8px', background: '#fef3c7', color: '#92400e', borderRadius: '4px', fontWeight: 700, border: '1px solid #fde68a', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                🟡 Expiring in {b.daysRemaining}d
                                                            </span>
                                                        ) : (
                                                            <span style={{ fontSize: '0.68rem', padding: '2px 8px', background: '#dcfce7', color: '#166534', borderRadius: '4px', fontWeight: 700, border: '1px solid #bbf7d0', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                                                ● Active ({b.daysRemaining}d left)
                                                            </span>
                                                        )
                                                    ) : (
                                                        <span style={{ fontSize: '0.68rem', padding: '2px 8px', background: '#fee2e2', color: '#b91c1c', borderRadius: '4px', fontWeight: 700 }}>
                                                            ● Active Today
                                                        </span>
                                                    )
                                                ) : b.isUpcoming ? (
                                                    <span style={{ fontSize: '0.68rem', padding: '2px 8px', background: '#fef3c7', color: '#b45309', borderRadius: '4px', fontWeight: 700 }}>
                                                        ⏳ Upcoming Slot
                                                    </span>
                                                ) : (
                                                    <span style={{ fontSize: '0.68rem', padding: '2px 8px', background: '#f1f5f9', color: '#64748b', borderRadius: '4px', fontWeight: 600 }}>
                                                        🏁 Completed
                                                    </span>
                                                )}
                                            </div>
                                        </td>

                                        {/* ACTION */}
                                        <td style={{ padding: '16px', textAlign: 'center' }}>
                                            {b.isDisplaced ? (
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setShiftingSlotTarget({ fromSite: b.site, slot: b.slot, isDisplaced: true })}
                                                        style={{
                                                            background: '#e0e7ff',
                                                            border: 'none',
                                                            borderRadius: '6px',
                                                            padding: '6px 8px',
                                                            color: '#4338ca',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'background 0.15s ease'
                                                        }}
                                                        title="Shift / Reallocate this displaced booking to another available hoarding site"
                                                    >
                                                        <ArrowRightLeft size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRestoreDisplacedSlot(b.site, b.displacedData?.id)}
                                                        style={{
                                                            background: '#dcfce7',
                                                            border: 'none',
                                                            borderRadius: '6px',
                                                            padding: '6px 8px',
                                                            color: '#15803d',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'background 0.15s ease'
                                                        }}
                                                        title="Restore this displaced booking back into original site schedule"
                                                    >
                                                        <RotateCcw size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDismissDisplacedSlot(b.displacedData?.id)}
                                                        style={{
                                                            background: '#f1f5f9',
                                                            border: 'none',
                                                            borderRadius: '6px',
                                                            padding: '6px 8px',
                                                            color: '#64748b',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'background 0.15s ease'
                                                        }}
                                                        title="Dismiss displaced record"
                                                    >
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            ) : (
                                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingSlotTarget({ site: b.site, slot: b.slot })}
                                                        style={{
                                                            background: '#fef3c7',
                                                            border: 'none',
                                                            borderRadius: '6px',
                                                            padding: '6px 8px',
                                                            color: '#b45309',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'background 0.15s ease'
                                                        }}
                                                        title="Edit client name, booking dates, price or status"
                                                    >
                                                        <Edit3 size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setShiftingSlotTarget({ fromSite: b.site, slot: b.slot })}
                                                        style={{
                                                            background: '#e0e7ff',
                                                            border: 'none',
                                                            borderRadius: '6px',
                                                            padding: '6px 8px',
                                                            color: '#4338ca',
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'background 0.15s ease'
                                                        }}
                                                        title="Shift this booking to an alternate hoarding site"
                                                    >
                                                        <ArrowRightLeft size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemoveSlot(b.site, b.slot.id)}
                                                        style={{
                                                            background: '#fee2e2',
                                                            border: 'none',
                                                            borderRadius: '6px',
                                                            padding: '6px 8px',
                                                            color: '#dc2626',
                                                            fontSize: '0.75rem',
                                                            fontWeight: 700,
                                                            cursor: 'pointer',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            justifyContent: 'center',
                                                            transition: 'background 0.15s ease'
                                                        }}
                                                        title="Delete / Release this booking slot"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </div>
        </motion.div>
    );
};

export default AdminBookingsLeadsTab;
