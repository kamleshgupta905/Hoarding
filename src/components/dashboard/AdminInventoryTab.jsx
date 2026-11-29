import React from 'react';
import { motion } from 'motion/react';
import {
    Plus, Download, Filter, Star, FileSpreadsheet, Presentation,
    Loader2, ChevronDown, Search, Calendar, Trash2, ExternalLink,
    Settings, CheckCircle, MapPin
} from 'lucide-react';
import MultiSelectFilter from './MultiSelectFilter';
import GeoRadiusSelector from './GeoRadiusSelector';
import {
    exportProposalExcel, PROPOSAL_COLUMNS, getImageUrl, resolveSiteLiveStatus
} from '../../services/dataService';

const AdminInventoryTab = ({
    hoardings,
    filteredInventory,
    setFormData,
    setSelectedAssetFile,
    setIsAddModalOpen,
    isInventoryFilterOpen,
    setIsInventoryFilterOpen,
    showOnlyStarred,
    setShowOnlyStarred,
    setSearchTerm,
    starredSites,
    handleDownloadStarredExcel,
    isPptGenerating,
    handleDownloadStarredPpt,
    pptProgressText,
    setIsStarredMapModalOpen,
    isSearchCategoryDropdownOpen,
    setIsSearchCategoryDropdownOpen,
    inventorySearchCategories,
    setInventorySearchCategories,
    searchCategoryOptions,
    toggleSearchCategory,
    searchTerm,
    resetInventoryFiltersForStarred,
    handleClearAllStarred,
    setIsStarredBookingModalOpen,
    handleStarAllFiltered,
    inventoryCities,
    inventoryCityFilter,
    setInventoryCityFilter,
    setInventoryLocalityFilter,
    inventoryStatusFilter,
    setInventoryStatusFilter,
    inventoryStatuses,
    filterStartDate,
    setFilterStartDate,
    filterEndDate,
    setFilterEndDate,
    inventoryLocalities,
    inventoryLocalityFilter,
    inventoryMediaFormats,
    inventoryMediaFilter,
    setInventoryMediaFilter,
    inventorySizes,
    inventorySizeFilter,
    setInventorySizeFilter,
    inventoryCategories,
    inventoryCategoryFilter,
    setInventoryCategoryFilter,
    inventoryPriceFilter,
    setInventoryPriceFilter,
    inventoryPriceRanges,
    setBulkDeleteTarget,
    selectedProposalHeaders,
    setSelectedProposalHeaders,
    toggleProposalHeader,
    isAllFilteredSelected,
    toggleAllFilteredSelection,
    getProposalKey,
    selectedProposalKeys,
    toggleProposalSelection,
    isSiteStarred,
    toggleStarSite,
    setPreviewHoarding,
    navigate,
    handleStatusClick,
    openEditModal,
    showToast,
    selectedProposalSites,
    setSelectedProposalKeys,
    handleDownloadProposal,
    handleDownloadProposalPpt
}) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="inventory-view-container"
        >
            <div className="inventory-card">
                <div className="inventory-header" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', width: '100%' }}>
                        <div>
                            <h3 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 700, color: '#111827', letterSpacing: '-0.02em' }}>Master Asset Inventory</h3>
                            <p style={{ margin: '2px 0 0', color: '#6b7280', fontSize: '0.8125rem', fontWeight: 400 }}>{filteredInventory.length} active hoarding assets across operational regions</p>
                        </div>
                        <div className="inventory-actions">
                            <button className="qm-btn-primary qm-btn-sm" onClick={() => {
                                setFormData({});
                                setSelectedAssetFile(null);
                                setIsAddModalOpen(true);
                            }}>
                                <Plus size={14} /> Add New Asset
                            </button>
                            <button className="btn-icon qm-btn-icon-sm" title="Export Full Inventory" onClick={() => exportProposalExcel(hoardings)}>
                                <Download size={14} />
                            </button>
                            <button
                                className={`btn-icon qm-btn-icon-sm ${isInventoryFilterOpen ? 'active-accent' : ''}`}
                                onClick={() => setIsInventoryFilterOpen(!isInventoryFilterOpen)}
                                title="Toggle Filters"
                            >
                                <Filter size={14} />
                            </button>

                            {/* ⭐ Starred Sites Filter Toggle */}
                            <button
                                className={`star-filter-toggle-btn ${showOnlyStarred ? 'active' : ''}`}
                                onClick={() => {
                                    const next = !showOnlyStarred;
                                    setShowOnlyStarred(next);
                                    if (next) setSearchTerm('');
                                }}
                                title={showOnlyStarred ? "Show all inventory assets" : "Show only star-marked shortlisted sites"}
                            >
                                <Star size={14} fill={showOnlyStarred ? "#f59e0b" : "none"} color={showOnlyStarred ? "#f59e0b" : "#64748b"} />
                                <span>Starred ({starredSites.length})</span>
                            </button>

                            {/* 📥 1-Click Excel Download for Starred */}
                            <button
                                className="starred-excel-btn"
                                disabled={starredSites.length === 0}
                                onClick={handleDownloadStarredExcel}
                                title={starredSites.length === 0 ? "Star some sites first to download Excel" : "1-Click Download Starred Sites Excel"}
                                style={{ background: '#059669', opacity: starredSites.length === 0 ? 0.5 : 1 }}
                            >
                                <FileSpreadsheet size={14} />
                                <span>Excel ({starredSites.length})</span>
                            </button>

                            {/* 📊 1-Click PPT Download for Starred (Master 4:3 Format) */}
                            <button
                                className="starred-ppt-btn"
                                disabled={starredSites.length === 0 || isPptGenerating}
                                onClick={handleDownloadStarredPpt}
                                title={starredSites.length === 0 ? "Star some sites first to download PPT" : "1-Click Download Starred Sites PPT (Master 4:3 format)"}
                                style={{ background: '#ea580c', opacity: (starredSites.length === 0 || isPptGenerating) ? 0.6 : 1 }}
                            >
                                {isPptGenerating ? <Loader2 size={14} className="spin-animate" /> : <Presentation size={14} />}
                                <span>{isPptGenerating ? (pptProgressText || 'Packaging...') : `PPT (${starredSites.length})`}</span>
                            </button>

                            {/* 🗺️ Google Map Icon for Starred Sites */}
                            <button
                                className="btn-icon qm-btn-icon-sm"
                                disabled={starredSites.length === 0}
                                onClick={() => setIsStarredMapModalOpen(true)}
                                title={starredSites.length === 0 ? "Star some sites first to view on Google Map" : `View ${starredSites.length} Starred Sites on Real GPS Google Map & Download`}
                                style={{
                                    background: '#ffffff',
                                    border: '1.5px solid #4285f4',
                                    borderRadius: '8px',
                                    padding: '5px 7px',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: starredSites.length === 0 ? 'not-allowed' : 'pointer',
                                    opacity: starredSites.length === 0 ? 0.4 : 1,
                                    transition: 'all 0.15s ease'
                                }}
                            >
                                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                    <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z" fill="#EA4335" />
                                    <circle cx="12" cy="9" r="3" fill="#FFFFFF" />
                                </svg>
                            </button>
                        </div>
                    </div>

                    {/* 🔍 Category-Aware Multi-Field Search Bar */}
                    <div style={{
                        background: '#ffffff',
                        borderRadius: '12px',
                        padding: '5px 12px 5px 6px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        width: '100%',
                        maxWidth: '720px',
                        marginTop: '6px',
                        border: '1.5px solid #e2e8f0',
                        boxShadow: '0 1px 4px rgba(0, 0, 0, 0.04)',
                        transition: 'border-color 0.2s ease, box-shadow 0.2s ease'
                    }}>
                        {/* Multi-Select Category Dropdown with Checkboxes */}
                        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', flexShrink: 0 }}>
                            <button
                                type="button"
                                onClick={() => setIsSearchCategoryDropdownOpen(prev => !prev)}
                                style={{
                                    background: '#f1f5f9',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '8px',
                                    padding: '7px 12px',
                                    fontSize: '0.82rem',
                                    fontWeight: 600,
                                    color: '#334155',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    transition: 'all 0.15s ease'
                                }}
                                title="Click to select search categories"
                                aria-label="Select search categories"
                            >
                                <span>
                                    {!inventorySearchCategories || inventorySearchCategories.includes('all') || inventorySearchCategories.length === 0
                                        ? 'All Fields'
                                        : inventorySearchCategories.length === 1
                                            ? (searchCategoryOptions.find(o => o.id === inventorySearchCategories[0])?.label || '1 Field')
                                            : `${inventorySearchCategories.length} Fields`}
                                </span>
                                <ChevronDown size={14} color="#64748b" style={{ transform: isSearchCategoryDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
                            </button>

                            {isSearchCategoryDropdownOpen && (
                                <>
                                    <div
                                        style={{ position: 'fixed', inset: 0, zIndex: 998 }}
                                        onClick={() => setIsSearchCategoryDropdownOpen(false)}
                                    />
                                    <div style={{
                                        position: 'absolute',
                                        top: 'calc(100% + 6px)',
                                        left: 0,
                                        background: '#ffffff',
                                        border: '1px solid #e2e8f0',
                                        borderRadius: '10px',
                                        boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.06)',
                                        padding: '6px',
                                        zIndex: 999,
                                        minWidth: '200px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '2px',
                                        maxHeight: '340px',
                                        overflowY: 'auto'
                                    }}>
                                        {searchCategoryOptions.map(opt => {
                                            const isChecked = opt.id === 'all'
                                                ? (!inventorySearchCategories || inventorySearchCategories.includes('all') || inventorySearchCategories.length === 0)
                                                : (Array.isArray(inventorySearchCategories) && inventorySearchCategories.includes(opt.id));
                                            return (
                                                <label
                                                    key={opt.id}
                                                    onClick={(e) => e.stopPropagation()}
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: '8px',
                                                        padding: '6px 10px',
                                                        borderRadius: '6px',
                                                        cursor: 'pointer',
                                                        fontSize: '0.82rem',
                                                        fontWeight: isChecked ? 600 : 500,
                                                        color: isChecked ? '#1e40af' : '#334155',
                                                        background: isChecked ? '#eff6ff' : 'transparent',
                                                        transition: 'background 0.12s ease',
                                                        userSelect: 'none'
                                                    }}
                                                    onMouseEnter={(e) => {
                                                        if (!isChecked) e.currentTarget.style.background = '#f8fafc';
                                                    }}
                                                    onMouseLeave={(e) => {
                                                        if (!isChecked) e.currentTarget.style.background = 'transparent';
                                                    }}
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={isChecked}
                                                        onChange={() => toggleSearchCategory(opt.id)}
                                                        style={{
                                                            width: '15px',
                                                            height: '15px',
                                                            accentColor: '#2563eb',
                                                            cursor: 'pointer',
                                                            margin: 0
                                                        }}
                                                    />
                                                    <span>{opt.label}</span>
                                                </label>
                                            );
                                        })}
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Search Input Box */}
                        <div style={{ display: 'flex', alignItems: 'center', flex: 1, gap: '8px', padding: '0 4px', minWidth: 0 }}>
                            <Search size={16} color="#94a3b8" style={{ flexShrink: 0 }} />
                            <input
                                type="text"
                                placeholder={
                                    !inventorySearchCategories || inventorySearchCategories.includes('all') || inventorySearchCategories.length === 0
                                        ? 'Search location, city, client, facing, area, size or any keyword...'
                                        : inventorySearchCategories.length === 1
                                            ? `Search by ${searchCategoryOptions.find(o => o.id === inventorySearchCategories[0])?.label || 'field'}...`
                                            : `Search in ${inventorySearchCategories.length} selected fields...`
                                }
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    outline: 'none',
                                    width: '100%',
                                    fontSize: '0.88rem',
                                    color: '#0f172a',
                                    fontWeight: 500
                                }}
                            />
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    title="Clear search"
                                    style={{
                                        color: '#94a3b8',
                                        fontSize: '0.75rem',
                                        fontWeight: 700,
                                        cursor: 'pointer',
                                        background: '#f1f5f9',
                                        border: 'none',
                                        borderRadius: '50%',
                                        width: '20px',
                                        height: '20px',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        padding: 0,
                                        flexShrink: 0
                                    }}
                                >
                                    ✕
                                </button>
                            )}
                        </div>

                        {/* Match Count Badge */}
                        {searchTerm && (
                            <span style={{
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                color: '#4f46e5',
                                background: '#eef2ff',
                                padding: '3px 8px',
                                borderRadius: '9999px',
                                whiteSpace: 'nowrap',
                                border: '1px solid #c7d2fe',
                                flexShrink: 0
                            }}>
                                {filteredInventory.length} found
                            </span>
                        )}
                    </div>

                    {/* ⭐ Starred Selection & Bulk Actions Ribbon */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginTop: '2px', width: '100%' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {showOnlyStarred ? (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 14px', background: '#fef3c7', borderRadius: '8px', border: '1px solid #fde68a', fontSize: '0.82rem', color: '#92400e', flexWrap: 'wrap' }}>
                                    <Star size={14} fill="#f59e0b" color="#f59e0b" />
                                    {filteredInventory.length < starredSites.length ? (
                                        <span>Showing <strong>{filteredInventory.length}</strong> of <strong>{starredSites.length}</strong> Starred Sites</span>
                                    ) : (
                                        <span>Viewing <strong>{starredSites.length}</strong> Starred Sites</span>
                                    )}
                                    {filteredInventory.length < starredSites.length && (
                                        <button
                                            type="button"
                                            onClick={resetInventoryFiltersForStarred}
                                            style={{ marginLeft: '4px', background: '#d97706', color: '#ffffff', border: 'none', borderRadius: '4px', padding: '2px 8px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                                            title="Reset active search & filters to show all starred sites"
                                        >
                                            Show All ({starredSites.length}) Starred
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setShowOnlyStarred(false)}
                                        style={{ marginLeft: '6px', background: 'none', border: 'none', color: '#b45309', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
                                    >
                                        Show All Sites
                                    </button>
                                    {starredSites.length > 0 && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={handleClearAllStarred}
                                                style={{ marginLeft: '6px', background: 'none', border: 'none', color: '#ef4444', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
                                            >
                                                Clear Stars
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setIsStarredBookingModalOpen(true)}
                                                style={{
                                                    marginLeft: '8px',
                                                    background: 'linear-gradient(to right, #4f46e5, #4338ca)',
                                                    color: '#ffffff',
                                                    border: 'none',
                                                    borderRadius: '6px',
                                                    padding: '4px 11px',
                                                    fontSize: '0.78rem',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '5px',
                                                    boxShadow: '0 2px 4px rgba(79, 70, 229, 0.25)'
                                                }}
                                                title="Open Google Cloud bulk booking for starred sites"
                                            >
                                                <Calendar size={13} />
                                                Book ({starredSites.length}) Sites
                                            </button>
                                        </>
                                    )}
                                </div>
                            ) : (
                                starredSites.length > 0 && (
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: '#64748b' }}>
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#b45309', fontWeight: 600 }}>
                                            <Star size={14} fill="#f59e0b" color="#f59e0b" /> {starredSites.length} Starred
                                        </span>
                                        <span>•</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setShowOnlyStarred(true);
                                                setSearchTerm('');
                                            }}
                                            style={{ background: 'none', border: 'none', color: '#4f46e5', fontWeight: 600, cursor: 'pointer', textDecoration: 'underline' }}
                                        >
                                            View Starred Only
                                        </button>
                                        <span>•</span>
                                        <button
                                            type="button"
                                            onClick={handleClearAllStarred}
                                            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                                            title="Clear all stars"
                                        >
                                            Clear
                                        </button>
                                        <span>•</span>
                                        <button
                                            type="button"
                                            onClick={() => setIsStarredBookingModalOpen(true)}
                                            style={{
                                                background: 'linear-gradient(to right, #4f46e5, #4338ca)',
                                                color: '#ffffff',
                                                border: 'none',
                                                borderRadius: '6px',
                                                padding: '4px 10px',
                                                fontSize: '0.76rem',
                                                fontWeight: 700,
                                                cursor: 'pointer',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                gap: '4px',
                                                boxShadow: '0 2px 4px rgba(79, 70, 229, 0.25)'
                                            }}
                                            title="Open Google Cloud bulk booking for starred sites"
                                        >
                                            <Calendar size={12} />
                                            Book ({starredSites.length}) Sites
                                        </button>
                                    </div>
                                )
                            )}
                        </div>

                        {/* Star all currently filtered sites action */}
                        {filteredInventory.length > 0 && !showOnlyStarred && (
                            <button
                                type="button"
                                onClick={handleStarAllFiltered}
                                style={{
                                    background: '#ffffff',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '7px',
                                    padding: '4px 10px',
                                    fontSize: '0.78rem',
                                    fontWeight: 600,
                                    color: '#334155',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px'
                                }}
                                title="Star all sites in the current filter"
                            >
                                <Star size={13} fill="#f59e0b" color="#f59e0b" />
                                <span>Star All Filtered ({filteredInventory.length})</span>
                            </button>
                        )}
                    </div>
                </div>

                {isInventoryFilterOpen && (
                    <div className="inventory-filters animate-in">
                        <MultiSelectFilter
                            label="Region / City"
                            options={inventoryCities}
                            selected={inventoryCityFilter}
                            onChange={(val) => {
                                setInventoryCityFilter(val);
                                setInventoryLocalityFilter(['All']);
                            }}
                        />
                        <div className="inventory-filter-group">
                            <label>Geospatial Catchment</label>
                            <GeoRadiusSelector />
                        </div>
                        <div className="inventory-filter-group">
                            <label>Live Status</label>
                            <select
                                value={inventoryStatusFilter}
                                onChange={(e) => setInventoryStatusFilter(e.target.value)}
                            >
                                {inventoryStatuses.map(status => (
                                    <option key={status} value={status}>{status}</option>
                                ))}
                            </select>
                        </div>
                        <div className="inventory-filter-group">
                            <label>Campaign Start Date</label>
                            <input
                                type="date"
                                value={filterStartDate}
                                onChange={(e) => setFilterStartDate(e.target.value)}
                                style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '0.84rem', outline: 'none' }}
                            />
                        </div>
                        <div className="inventory-filter-group">
                            <label>Campaign End Date</label>
                            <input
                                type="date"
                                value={filterEndDate}
                                onChange={(e) => setFilterEndDate(e.target.value)}
                                style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #d1d5db', fontSize: '0.84rem', outline: 'none' }}
                            />
                        </div>
                        <MultiSelectFilter
                            label="Locality"
                            options={inventoryLocalities}
                            selected={inventoryLocalityFilter}
                            onChange={setInventoryLocalityFilter}
                        />
                        <MultiSelectFilter
                            label="Media Format"
                            options={inventoryMediaFormats}
                            selected={inventoryMediaFilter}
                            onChange={setInventoryMediaFilter}
                        />
                        <MultiSelectFilter
                            label="Size"
                            options={inventorySizes}
                            selected={inventorySizeFilter}
                            onChange={setInventorySizeFilter}
                        />
                        <MultiSelectFilter
                            label="Site Category"
                            options={inventoryCategories}
                            selected={inventoryCategoryFilter}
                            onChange={setInventoryCategoryFilter}
                        />
                        <div className="inventory-filter-group">
                            <label>Price Range</label>
                            <select value={inventoryPriceFilter} onChange={(e) => setInventoryPriceFilter(e.target.value)}>
                                {inventoryPriceRanges.map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </select>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                                className="btn-reset-filters"
                                onClick={() => {
                                    setInventoryCityFilter(['All']);
                                    setInventoryStatusFilter('All');
                                    setFilterStartDate('');
                                    setFilterEndDate('');
                                    setInventoryLocalityFilter(['All']);
                                    setInventoryMediaFilter(['All']);
                                    setInventorySizeFilter(['All']);
                                    setInventoryCategoryFilter(['All']);
                                    setInventoryPriceFilter('All');
                                    setSearchTerm('');
                                    setInventorySearchCategories(['all']);
                                }}
                            >
                                Reset Filters
                            </button>

                            <button
                                className="btn-danger-admin"
                                style={{ padding: '8px 14px', fontSize: '0.84rem' }}
                                disabled={!Array.isArray(inventoryCityFilter) || inventoryCityFilter.length === 0 || inventoryCityFilter.includes('All')}
                                title={Array.isArray(inventoryCityFilter) && inventoryCityFilter.includes('All') ? 'Choose a city filter first' : `Delete selected city data`}
                                onClick={() => {
                                    const selectedCities = Array.isArray(inventoryCityFilter) ? inventoryCityFilter.filter(c => c && c !== 'All') : [];
                                    setBulkDeleteTarget({
                                        type: 'city',
                                        city: selectedCities.join(', '),
                                        cities: selectedCities
                                    });
                                }}
                            >
                                <Trash2 size={15} /> Delete {Array.isArray(inventoryCityFilter) ? (inventoryCityFilter.includes('All') || inventoryCityFilter.length === 0 ? 'City' : inventoryCityFilter.filter(c => c !== 'All').join(', ')) : 'City'}
                            </button>

                            <button
                                className="btn-danger-admin strong"
                                style={{ padding: '8px 14px', fontSize: '0.84rem' }}
                                onClick={() => setBulkDeleteTarget({ type: 'all' })}
                                title="Delete all hoarding data"
                            >
                                <Trash2 size={15} /> Delete All
                            </button>
                        </div>
                        <div className="proposal-header-picker">
                            <div className="proposal-header-picker-top">
                                <span>Proposal Headers</span>
                                <div>
                                    <button type="button" onClick={() => setSelectedProposalHeaders(PROPOSAL_COLUMNS.map(([label]) => label))}>All</button>
                                    <button type="button" onClick={() => setSelectedProposalHeaders(['Image Link', 'S. No.', 'City', 'Locality', 'Location ', 'Traffic From', 'Traffic To', 'Size (Large/ Medium/ Small)', 'Avg. monthly Cost', 'STATUS'])}>Basic</button>
                                </div>
                            </div>
                            <div className="proposal-header-options">
                                {PROPOSAL_COLUMNS.map(([label]) => (
                                    <label key={label}>
                                        <input
                                            type="checkbox"
                                            checked={selectedProposalHeaders.includes(label)}
                                            onChange={() => toggleProposalHeader(label)}
                                        />
                                        <span>{label}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                <div className="table-wrapper">
                    <table className="admin-table">
                        <thead>
                            <tr>
                                <th className="select-col">
                                    <input
                                        type="checkbox"
                                        checked={isAllFilteredSelected}
                                        onChange={toggleAllFilteredSelection}
                                        aria-label="Select all filtered sites"
                                    />
                                </th>
                                <th className="star-col" style={{ width: '48px', textAlign: 'center', padding: '14px 6px' }} title="Star Mark / Shortlist for 1-Click Excel & PPT">
                                    <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                                        <Star size={16} fill="#f59e0b" color="#f59e0b" />
                                    </div>
                                </th>
                                <th className="image-col">Image</th>
                                <th>Media Asset Details</th>
                                <th>Market / Region</th>
                                <th>Commercials</th>
                                <th>Live Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredInventory.length === 0 ? (
                                <tr>
                                    <td colSpan={8} style={{ textAlign: 'center', padding: '48px 24px', backgroundColor: '#f8fafc' }}>
                                        <div style={{ maxWidth: '440px', margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                                            <div style={{ width: '48px', height: '48px', borderRadius: '50%', backgroundColor: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}>
                                                <Search size={24} />
                                            </div>
                                            <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#1e293b' }}>
                                                {searchTerm ? `No hoarding sites match "${searchTerm}"` : 'No hoarding sites match the selected filters'}
                                            </h4>
                                            <p style={{ margin: 0, fontSize: '13px', color: '#64748b', lineHeight: 1.5 }}>
                                                Total {hoardings.length} hoarding sites available in database. Try clearing your search query or resetting filters.
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSearchTerm('');
                                                    setInventoryCityFilter(['All']);
                                                    setInventoryStatusFilter('All');
                                                    setFilterStartDate('');
                                                    setFilterEndDate('');
                                                    setInventoryLocalityFilter(['All']);
                                                    setInventoryMediaFilter(['All']);
                                                    setInventorySizeFilter(['All']);
                                                    setInventoryCategoryFilter(['All']);
                                                    setInventoryPriceFilter('All');
                                                    setInventorySearchCategories(['all']);
                                                    if (typeof setShowOnlyStarred === 'function') setShowOnlyStarred(false);
                                                }}
                                                style={{
                                                    marginTop: '8px',
                                                    padding: '8px 18px',
                                                    backgroundColor: '#2563eb',
                                                    color: '#ffffff',
                                                    border: 'none',
                                                    borderRadius: '6px',
                                                    fontSize: '13px',
                                                    fontWeight: 600,
                                                    cursor: 'pointer',
                                                    boxShadow: '0 2px 6px rgba(37, 99, 235, 0.2)'
                                                }}
                                            >
                                                Clear Search & Reset Filters
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                filteredInventory.map((h, i) => {
                                    const sKey = getProposalKey(h) || i;
                                    return (
                                        <tr key={sKey}>
                                            <td className="select-col">
                                                <input
                                                    type="checkbox"
                                                    checked={selectedProposalKeys.includes(getProposalKey(h))}
                                                    onChange={() => toggleProposalSelection(getProposalKey(h))}
                                                    aria-label={`Select ${h["Location "]}`}
                                                />
                                            </td>
                                            <td className="star-col" style={{ width: '56px', textAlign: 'center', padding: '12px 8px' }}>
                                                <button
                                                    type="button"
                                                    className={`star-mark-btn ${isSiteStarred(h) ? 'starred' : ''}`}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        toggleStarSite(h);
                                                    }}
                                                    title={isSiteStarred(h) ? "⭐ Click to Remove Star" : "☆ Click to Star Mark (Add to Shortlist)"}
                                                >
                                                    <Star
                                                        size={18}
                                                        fill={isSiteStarred(h) ? "#f59e0b" : "#f1f5f9"}
                                                        color={isSiteStarred(h) ? "#f59e0b" : "#64748b"}
                                                        strokeWidth={isSiteStarred(h) ? 2 : 1.75}
                                                    />
                                                </button>
                                            </td>
                                            <td className="image-col">
                                                <img
                                                    className="inventory-thumbnail"
                                                    src={getImageUrl(h)}
                                                    alt={h["Location "]}
                                                    loading="lazy"
                                                    onClick={() => setPreviewHoarding(h)}
                                                    title="Open full screen preview"
                                                    onError={(e) => {
                                                        const el = e.target;
                                                        const currentSrc = el.src || '';

                                                        // 1. Try Drive thumbnail endpoint if file ID is present
                                                        if (!el.dataset.triedDriveThumb) {
                                                            el.dataset.triedDriveThumb = 'true';
                                                            const fileIdMatch = currentSrc.match(/lh3\.googleusercontent\.com\/d\/([^/?#\s]+)/) ||
                                                                currentSrc.match(/\/file\/d\/([^/?#\s]+)/) ||
                                                                currentSrc.match(/[?&]id=([^&#/\s]+)/);
                                                            if (fileIdMatch && fileIdMatch[1]) {
                                                                el.src = `https://drive.google.com/thumbnail?id=${fileIdMatch[1]}&sz=w400`;
                                                                return;
                                                            }
                                                        }

                                                        // 2. Try site history photo if available
                                                        if (!el.dataset.triedHistory && Array.isArray(h.History) && h.History.length > 0) {
                                                            el.dataset.triedHistory = 'true';
                                                            const histUrl = typeof h.History[0] === 'object' ? (h.History[0].url || h.History[0].preview) : h.History[0];
                                                            if (histUrl && histUrl !== currentSrc) {
                                                                el.src = histUrl;
                                                                return;
                                                            }
                                                        }

                                                        // 3. Retry once after 1.5s for transient Drive propagation
                                                        if (!el.dataset.retriedOnce) {
                                                            el.dataset.retriedOnce = 'true';
                                                            setTimeout(() => {
                                                                if (el && el.parentElement) {
                                                                    el.src = `${currentSrc.split('?')[0]}?retry=${Date.now()}`;
                                                                }
                                                            }, 1500);
                                                            return;
                                                        }

                                                        // 4. Final placeholder
                                                        el.src = 'https://placehold.co/120x84?text=No+Image';
                                                    }}
                                                />
                                            </td>
                                            <td>
                                                <div
                                                    className="asset-title"
                                                    style={{ cursor: 'pointer', transition: 'color 0.2s', fontWeight: '700', fontSize: '14px' }}
                                                    onClick={() => {
                                                        const q = [
                                                            h.SL ? `sl=${encodeURIComponent(h.SL)}` : '',
                                                            h.Facing ? `facing=${encodeURIComponent(h.Facing)}` : '',
                                                            h._SiteID ? `id=${encodeURIComponent(h._SiteID)}` : ''
                                                        ].filter(Boolean).join('&');
                                                        navigate(`/${encodeURIComponent(h.City || 'city')}/${encodeURIComponent(h["Location "] || h.Location || h["Locality Site Location"] || '')}${q ? '?' + q : ''}`);
                                                    }}
                                                    title="Open site detail page"
                                                >
                                                    {h["Locality Site Location"] || h["Location "] || h["Location"] || "Hoarding Site"}
                                                </div>
                                                <div className="asset-meta" style={{ marginTop: '3px', fontSize: '12px', color: '#6366f1' }}>
                                                    {h.Facing && <span style={{ fontWeight: '600' }}>Facing: {h.Facing}</span>}
                                                    {h["Traffic From"] && <span style={{ color: '#64748b' }}> • {h["Traffic From"]} ➔ {h["Traffic To"] || ''}</span>}
                                                    {(h.Latitude && h.Longitude) && <span style={{ color: '#94a3b8', fontSize: '11px' }}> • 📍 {h.Latitude}, {h.Longitude}</span>}
                                                </div>
                                            </td>
                                            <td>
                                                <div className="asset-region" style={{ fontWeight: '700', color: '#1e293b', fontSize: '13px' }}>
                                                    {h.City || 'Meerut'}
                                                </div>
                                                <div className="asset-meta" style={{ marginTop: '2px', fontSize: '12px', color: '#475569' }}>
                                                    <span style={{ fontWeight: '600', color: '#334155' }}>{h["Locality"] || h["Area"] || h.City}</span>
                                                    {(h.Width && h.Height) ? ` • ${h.Width}x${h.Height} ft` : (h.Size ? ` • ${h.Size}` : '')}
                                                    {(h["Type of Site (Unipole/Billboard)"] || h["Type"] || h.Media) ? ` • ${h["Type of Site (Unipole/Billboard)"] || h["Type"] || h.Media}` : ''}
                                                </div>
                                            </td>
                                            <td className="asset-price">
                                                ₹{Number(h["Avg Monthly Cost (INR)"] || h["Rental Per Month"] || 0).toLocaleString('en-IN')}
                                                <span style={{ fontSize: '11px', color: '#94a3b8', display: 'block', fontWeight: '500' }}>/ month</span>
                                                {h.Facing && (
                                                    <span style={{ fontSize: '10px', color: '#4338ca', background: '#e0e7ff', padding: '1px 6px', borderRadius: '4px', display: 'inline-block', marginTop: '3px', fontWeight: '600' }}>
                                                        {h.Facing}
                                                    </span>
                                                )}
                                            </td>
                                            <td>
                                                {(() => {
                                                    const live = resolveSiteLiveStatus(h);
                                                    return (
                                                        <div>
                                                            <span
                                                                onClick={() => handleStatusClick(h)}
                                                                style={{
                                                                    padding: '4px 10px',
                                                                    borderRadius: '20px',
                                                                    fontSize: '0.75rem',
                                                                    fontWeight: 700,
                                                                    color: live.badgeColor,
                                                                    background: live.badgeBg,
                                                                    border: `1px solid ${live.badgeBorder}`,
                                                                    display: 'inline-flex',
                                                                    alignItems: 'center',
                                                                    gap: '5px',
                                                                    cursor: 'pointer'
                                                                }}
                                                                title="Click to view schedules or book slot"
                                                            >
                                                                <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: live.badgeColor }}></span>
                                                                {live.text}
                                                            </span>

                                                            {live.status === 'Booked' && live.slot && (
                                                                <div className="table-booking-info" style={{ fontSize: '10px', marginTop: '4px', color: '#808191' }}>
                                                                    {live.slot.client && (
                                                                        <div title="Client Name" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' }}>
                                                                            <div style={{
                                                                                width: '20px',
                                                                                height: '20px',
                                                                                borderRadius: '50%',
                                                                                backgroundColor: ['#ffd5dc', '#ffdfbf', '#b6e3f4', '#c0aede', '#d1d4f9', '#fed7aa', '#fbcfe8', '#e9d5ff'][(live.slot.client.length + (parseInt(h.SL, 10) || 0)) % 8],
                                                                                overflow: 'hidden',
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                justifyContent: 'center',
                                                                                flexShrink: 0,
                                                                                boxShadow: '0 1px 3px rgba(0,0,0,0.08)'
                                                                            }}>
                                                                                <img
                                                                                    src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(live.slot.client)}`}
                                                                                    alt={live.slot.client}
                                                                                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                                                                />
                                                                            </div>
                                                                            <span style={{ fontWeight: 700, color: '#111827' }}>{live.slot.client}</span>
                                                                        </div>
                                                                    )}
                                                                    {live.slot.start && <div title="Start Date">Start: {new Date(live.slot.start).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>}
                                                                    {live.slot.end && <div title="Expiry Date">📅 {new Date(live.slot.end).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</div>}
                                                                </div>
                                                            )}

                                                            {live.status === 'Upcoming' && live.slot && (
                                                                <div style={{ fontSize: '10px', marginTop: '4px', color: '#b45309', fontWeight: 600 }}>
                                                                    ⏳ {live.subtext}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </td>
                                            <td>
                                                <div className="action-row">
                                                    <button
                                                        className="btn-icon-small view"
                                                        onClick={() => {
                                                            const q = [
                                                                h.SL ? `sl=${encodeURIComponent(h.SL)}` : '',
                                                                h.Facing ? `facing=${encodeURIComponent(h.Facing)}` : '',
                                                                h._SiteID ? `id=${encodeURIComponent(h._SiteID)}` : ''
                                                            ].filter(Boolean).join('&');
                                                            navigate(`/${encodeURIComponent(h.City || 'city')}/${encodeURIComponent(h["Location "] || h.Location || h["Locality Site Location"] || '')}${q ? '?' + q : ''}`);
                                                        }}
                                                        title="View Detail Page"
                                                        style={{ color: '#6c5dd3' }}
                                                    >
                                                        <ExternalLink size={16} />
                                                    </button>
                                                    <button
                                                        className="btn-icon-small edit"
                                                        onClick={() => openEditModal(h)}
                                                        title="Edit Site Details (Location, Size, Price, Photo)"
                                                    >
                                                        <Settings size={16} />
                                                    </button>
                                                    <button
                                                        className={`btn-icon-small ${(h.STATUS === 'Booked' || h.STATUS === 'Occupied') ? 'occupied-btn' : 'available-btn'}`}
                                                        onClick={() => handleStatusClick(h)}
                                                        title="📅 Multi-Slot Date Booking & Schedule Manager"
                                                    >
                                                        {(h.STATUS === 'Booked' || h.STATUS === 'Occupied') ? <CheckCircle size={16} /> : <Calendar size={16} />}
                                                    </button>
                                                    <button
                                                        className="btn-icon-small map"
                                                        onClick={() => {
                                                            const lat = h.Latitude ? String(h.Latitude).trim() : '';
                                                            const lng = h.Longitude ? String(h.Longitude).trim() : '';
                                                            const hasValidCoords = lat && lng && !isNaN(Number(lat)) && !isNaN(Number(lng)) && Number(lat) !== 0 && Number(lng) !== 0;

                                                            if (hasValidCoords) {
                                                                window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lat)},${encodeURIComponent(lng)}`, '_blank', 'noopener,noreferrer');
                                                            } else {
                                                                const locName = h["Locality Site Location"] || h["Location "] || h.Location || '';
                                                                const cityName = h.City || h.city || '';
                                                                const queryStr = [locName, cityName].filter(Boolean).join(', ');
                                                                if (queryStr) {
                                                                    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryStr)}`, '_blank', 'noopener,noreferrer');
                                                                } else {
                                                                    showToast("Location coordinates or address not found for this site", "warning");
                                                                }
                                                            }
                                                        }}
                                                        title="📍 View Real Location on Google Maps"
                                                        style={{ color: '#0284c7' }}
                                                    >
                                                        <MapPin size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {selectedProposalSites.length > 0 && (
                    <div className="proposal-panel">
                        <div className="proposal-panel-header">
                            <div>
                                <h4>Client Proposal Selection</h4>
                                <p>{selectedProposalSites.length} selected site(s). Export uses clean image links, hides Drive/ImageURL columns, and includes {selectedProposalHeaders.length} selected header(s).</p>
                            </div>
                            <div className="proposal-panel-actions">
                                <button className="btn-reset-filters" onClick={() => setSelectedProposalKeys([])}>Clear</button>
                                <button className="btn-primary-admin" onClick={handleDownloadProposal}>
                                    <Download size={18} /> Download Excel
                                </button>
                                <button
                                    className="btn-primary-admin"
                                    onClick={handleDownloadProposalPpt}
                                    disabled={isPptGenerating}
                                    style={{ background: '#ea580c', borderColor: '#ea580c', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                                    title="Download Master 4:3 PowerPoint Presentation for selected proposal sites"
                                >
                                    {isPptGenerating ? <Loader2 size={18} className="spin-animate" /> : <Presentation size={18} />}
                                    <span>{isPptGenerating ? (pptProgressText || 'Packaging...') : `Download PPT (${selectedProposalSites.length})`}</span>
                                </button>
                            </div>
                        </div>
                        <div className="proposal-preview-table">
                            <table>
                                <thead>
                                    <tr>
                                        <th>S. No.</th>
                                        <th>City</th>
                                        <th>Locality</th>
                                        <th>Location</th>
                                        <th>Traffic</th>
                                        <th>Status</th>
                                        <th>Booking</th>
                                        <th>Cost</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {selectedProposalSites.map((site, idx) => (
                                        <tr key={`${site["Location "]}-${idx}`}>
                                            <td>{idx + 1}</td>
                                            <td>{site.City}</td>
                                            <td>{site["Area"]}</td>
                                            <td>{site["Location "]}</td>
                                            <td>{[site["Traffic From"], site["Traffic To"]].filter(Boolean).join(' to ')}</td>
                                            <td>{site.STATUS || 'Available'}</td>
                                            <td>
                                                {site.STATUS === 'Occupied'
                                                    ? [site.BookingStart, site.BookingEnd].filter(Boolean).join(' to ') || site.BookedBy || 'Occupied'
                                                    : 'Available'}
                                            </td>
                                            <td>₹{Number(site["Rental Per Month"] || 0).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </motion.div>
    );
};

export default AdminInventoryTab;
