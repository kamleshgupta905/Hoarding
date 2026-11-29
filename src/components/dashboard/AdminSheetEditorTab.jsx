import React from 'react';
import { motion } from 'motion/react';
import {
    Minimize2, Maximize2, Save, Undo2, Redo2, RefreshCw, Plus,
    Scissors, Copy, X, Trash2, FileDown, Search
} from 'lucide-react';
import { parseCellImageUrls, getDirectDriveLink } from '../../services/dataService';

const AdminSheetEditorTab = ({
    sheetEditorRef,
    visibleSheetColumns,
    hiddenSheetColumnCount,
    sheetRows,
    sheetLastSync,
    toggleSheetFullscreen,
    isSheetFullscreen,
    handleSaveSheetGrid,
    sheetDirty,
    sheetSaving,
    sheetLoading,
    undoSheetChange,
    sheetHistory,
    redoSheetChange,
    sheetFuture,
    loadSheetEditor,
    addSheetRow,
    selectedSheetCell,
    addSheetColumn,
    cutSheetSelection,
    copySheetSelection,
    clearSheetSelection,
    deleteSheetSelection,
    sheetSelection,
    sheetHeaders,
    exportSheetCsv,
    selectedSheetAddress,
    selectedSheetValue,
    updateSheetCellLive,
    rememberSheetState,
    sheetSearch,
    setSheetSearch,
    handleSheetKeyDown,
    selectVisibleSheet,
    isSheetColumnSelected,
    selectSheetColumn,
    toggleSort,
    sortConfig,
    setFilterDropdownCol,
    filterDropdownCol,
    filterConfig,
    getFilterValues,
    applyFilter,
    updateSheetHeader,
    deleteSheetColumn,
    visibleSheetRows,
    isSheetRowSelected,
    rowHeights,
    selectSheetRow,
    deleteSheetRow,
    isImageLikeHeader,
    isUrlValue,
    isSheetCellSelected,
    setPreviewHoarding,
    selectSheetCell,
    handleContextMenu,
    handleSheetPaste,
    contextMenu,
    closeContextMenu
}) => {
    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="dashboard-view"
        >
            <div className="sheet-editor-panel" ref={sheetEditorRef}>
                <div className="sheet-editor-header">
                    <div>
                        <h3>Hoardings Cloud Database</h3>
                        <p>{visibleSheetColumns.length} visible columns, {hiddenSheetColumnCount} hidden backend columns, {sheetRows.length} rows</p>
                        {sheetLastSync && <span>Last synced: {new Date(sheetLastSync).toLocaleString('en-IN')}</span>}
                    </div>
                    <div className="sheet-editor-actions">
                        <button className="sheet-fullscreen-button" onClick={toggleSheetFullscreen} title={isSheetFullscreen ? 'Exit fullscreen' : 'Open grid workspace in fullscreen'}>
                            {isSheetFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
                            {isSheetFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                        </button>
                        <button className="btn-primary-admin" onClick={handleSaveSheetGrid} disabled={!sheetDirty || sheetSaving || sheetLoading}>
                            <Save size={17} /> {sheetSaving ? 'Syncing...' : 'Save Changes'}
                        </button>
                    </div>
                </div>

                <div className="sheet-ribbon">
                    <div className="sheet-ribbon-group">
                        <button onClick={undoSheetChange} disabled={!sheetHistory.length || sheetSaving}><Undo2 size={16} /> Undo</button>
                        <button onClick={redoSheetChange} disabled={!sheetFuture.length || sheetSaving}><Redo2 size={16} /> Redo</button>
                        <button onClick={loadSheetEditor} disabled={sheetLoading || sheetSaving}><RefreshCw size={16} className={sheetLoading ? 'animate-spin' : ''} /> Reload</button>
                    </div>
                    <div className="sheet-ribbon-group">
                        <button onClick={() => addSheetRow(selectedSheetCell.row, 'before')} disabled={sheetLoading || sheetSaving}><Plus size={16} /> Row Above</button>
                        <button onClick={() => addSheetRow(selectedSheetCell.row, 'after')} disabled={sheetLoading || sheetSaving}><Plus size={16} /> Row Below</button>
                        <button onClick={() => addSheetColumn(selectedSheetCell.col, 'before')} disabled={sheetLoading || sheetSaving}><Plus size={16} /> Col Left</button>
                        <button onClick={() => addSheetColumn(selectedSheetCell.col, 'after')} disabled={sheetLoading || sheetSaving}><Plus size={16} /> Col Right</button>
                    </div>
                    <div className="sheet-ribbon-group">
                        <button onClick={cutSheetSelection} disabled={!sheetRows.length || sheetLoading} title="Cut (Ctrl+X)"><Scissors size={16} /> Cut</button>
                        <button onClick={copySheetSelection} disabled={!sheetRows.length || sheetLoading}><Copy size={16} /> Copy</button>
                        <button onClick={clearSheetSelection} disabled={sheetLoading || sheetSaving}><X size={16} /> Clear Selection</button>
                        <button onClick={deleteSheetSelection} disabled={!sheetRows.length || sheetLoading || sheetSaving || (sheetSelection.type === 'column' && sheetHeaders.length <= 1)}><Trash2 size={16} /> Delete Selection</button>
                        <button onClick={exportSheetCsv} disabled={!sheetHeaders.length}><FileDown size={16} /> CSV</button>
                    </div>
                    <div className="sheet-save-state-wrap">
                        <span className={`sheet-save-state ${sheetDirty ? 'dirty' : ''}`}>
                            {sheetDirty ? 'Unsaved changes' : 'All changes saved'}
                        </span>
                    </div>
                </div>

                <div className="sheet-formula-bar">
                    <div className="sheet-name-box">{selectedSheetAddress}</div>
                    <div className="sheet-formula-input">
                        <span>fx</span>
                        <input
                            value={selectedSheetValue}
                            onChange={(e) => updateSheetCellLive(selectedSheetCell.row, selectedSheetCell.col, e.target.value)}
                            onFocus={rememberSheetState}
                        />
                    </div>
                    <div className="sheet-search-box">
                        <Search size={17} />
                        <input
                            value={sheetSearch}
                            onChange={(e) => setSheetSearch(e.target.value)}
                            placeholder="Find in database..."
                        />
                    </div>
                </div>

                <div className="sheet-grid-shell" onKeyDown={handleSheetKeyDown}>
                    {sheetLoading ? (
                        <div className="sheet-empty-state">Loading cloud database...</div>
                    ) : (
                        <table className="sheet-grid-table">
                            <thead>
                                <tr>
                                    <th className={`sheet-row-number ${sheetSelection.type === 'sheet' ? 'selected-axis' : ''}`}>
                                        <button
                                            type="button"
                                            className="sheet-corner-select"
                                            onClick={selectVisibleSheet}
                                            title="Select visible sheet"
                                        >
                                            #
                                        </button>
                                    </th>
                                    {visibleSheetColumns.map(({ header, index: colIndex, label, isSite }) => (
                                        <th key={`header-${colIndex}`} className={`${isSite ? 'sheet-site-column' : ''} ${isSheetColumnSelected(colIndex) ? 'selected-axis' : ''}`}>
                                            <button
                                                type="button"
                                                className="sheet-column-letter"
                                                onClick={() => selectSheetColumn(colIndex)}
                                                title={`Select column ${label}`}
                                            >
                                                {label}
                                            </button>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '1px', marginLeft: '2px' }}>
                                                <button type="button" onClick={(e) => { e.stopPropagation(); toggleSort(colIndex); }} title="Sort" style={{ fontSize: '10px', padding: '0 2px', background: sortConfig && sortConfig.col === colIndex ? '#dbeafe' : 'transparent', border: 'none', cursor: 'pointer', borderRadius: '2px', color: sortConfig && sortConfig.col === colIndex ? '#1d4ed8' : '#94a3b8', lineHeight: 1.5 }}>
                                                    {sortConfig && sortConfig.col === colIndex ? (sortConfig.direction === 'asc' ? '▲' : '▼') : '⇅'}
                                                </button>
                                                <button type="button" onClick={(e) => { e.stopPropagation(); setFilterDropdownCol(filterDropdownCol === colIndex ? null : colIndex); }} title="Filter" style={{ fontSize: '10px', padding: '0 2px', background: filterConfig[colIndex] ? '#fef3c7' : 'transparent', border: 'none', cursor: 'pointer', borderRadius: '2px', color: filterConfig[colIndex] ? '#b45309' : '#94a3b8', lineHeight: 1.5 }}>
                                                    ⏷
                                                </button>
                                            </span>
                                            <div className="sheet-header-cell" style={{ position: 'relative' }}>
                                                {filterDropdownCol === colIndex && (
                                                    <div className="sheet-filter-dropdown" style={{ position: 'absolute', top: '100%', left: 0, zIndex: 100, background: '#fff', border: '1px solid #d1d5db', borderRadius: '6px', boxShadow: '0 4px 12px rgba(0,0,0,0.15)', maxHeight: '200px', overflowY: 'auto', minWidth: '140px' }}>
                                                        {getFilterValues(colIndex).map((v, i) => (
                                                            <button key={i} onClick={(e) => { e.stopPropagation(); applyFilter(colIndex, v); }} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '4px 10px', fontSize: '11px', border: 'none', background: (v === '__ALL__' && !filterConfig[colIndex]) || filterConfig[colIndex] === v ? '#eff6ff' : '#fff', cursor: 'pointer', borderBottom: '1px solid #f1f5f9' }}>
                                                                {v === '__ALL__' ? '✦ Show All' : v}
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                                <input
                                                    value={header}
                                                    onChange={(e) => updateSheetHeader(colIndex, e.target.value)}
                                                    title="Edit header"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => deleteSheetColumn(colIndex)}
                                                    title="Delete column"
                                                    aria-label={`Delete column ${header || colIndex + 1}`}
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </th>
                                    ))}
                                </tr>
                            </thead>
                            <tbody>
                                {visibleSheetRows.map(({ row, index }) => (
                                    <tr key={`sheet-row-${index}`}>
                                        <td className={`sheet-row-number ${isSheetRowSelected(index) ? 'selected-axis' : ''}`} style={{ position: 'relative', ...(rowHeights[index] ? { height: rowHeights[index] } : {}) }}>
                                            <div>
                                                <button
                                                    type="button"
                                                    className="sheet-row-select-button"
                                                    onClick={() => selectSheetRow(index)}
                                                    title={`Select row ${index + 2}`}
                                                >
                                                    {index + 2}
                                                </button>
                                                <button type="button" onClick={() => deleteSheetRow(index)} title="Delete row">
                                                    <Trash2 size={13} />
                                                </button>
                                            </div>
                                        </td>
                                        {visibleSheetColumns.map(({ header, index: colIndex, isSite }) => {
                                            const value = row[colIndex] || '';
                                            const imageLike = isImageLikeHeader(header) || isUrlValue(value);
                                            const selected = isSheetCellSelected(index, colIndex);
                                            return (
                                                <td key={`cell-${index}-${colIndex}`} className={`${imageLike ? 'sheet-link-data-cell' : ''} ${selected ? 'selected' : ''} ${isSite ? 'sheet-site-column' : ''}`}>
                                                    {imageLike && (() => {
                                                        const parsedImages = parseCellImageUrls(value);
                                                        if (parsedImages.length === 0) {
                                                            if (isUrlValue(value)) {
                                                                const clean = getDirectDriveLink(value);
                                                                return (
                                                                    <div className="sheet-cell-link-bar">
                                                                        <button
                                                                            type="button"
                                                                            className="sheet-view-btn"
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                setPreviewHoarding({ ImageURL: clean, "Location ": header || 'Photo' });
                                                                            }}
                                                                            title="Preview image"
                                                                        >
                                                                            View
                                                                        </button>
                                                                        <a href={clean} target="_blank" rel="noreferrer" className="sheet-view-ext" title="Open in new tab">↗</a>
                                                                    </div>
                                                                );
                                                            }
                                                            return null;
                                                        }

                                                        if (parsedImages.length === 1) {
                                                            const item = parsedImages[0];
                                                            return (
                                                                <div className="sheet-cell-link-bar">
                                                                    <button
                                                                        type="button"
                                                                        className="sheet-view-btn"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setPreviewHoarding({ ImageURL: item.url, "Location ": header || 'Photo' });
                                                                        }}
                                                                        title="Click to preview image in full size"
                                                                    >
                                                                        View
                                                                    </button>
                                                                    <a href={item.url} target="_blank" rel="noreferrer" className="sheet-view-ext" title="Open in new tab">↗</a>
                                                                </div>
                                                            );
                                                        }

                                                        // Multiple images in History (older + newly uploaded)
                                                        const latestItem = parsedImages[parsedImages.length - 1];
                                                        return (
                                                            <div className="sheet-cell-link-bar multi">
                                                                <button
                                                                    type="button"
                                                                    className="sheet-view-btn latest"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setPreviewHoarding({ ImageURL: latestItem.url, "Location ": `${header} (Newest Photo)` });
                                                                    }}
                                                                    title="View newly uploaded photo in full preview"
                                                                >
                                                                    View New ✨
                                                                </button>
                                                                <button
                                                                    type="button"
                                                                    className="sheet-view-btn all"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setPreviewHoarding({ ImageURL: parsedImages[0].url, "Location ": `${header} (${parsedImages.length} Photos)` });
                                                                    }}
                                                                    title={`View older photos (Total ${parsedImages.length})`}
                                                                >
                                                                    ({parsedImages.length})
                                                                </button>
                                                                <a href={latestItem.url} target="_blank" rel="noreferrer" className="sheet-view-ext" title="Open new image in new tab">↗</a>
                                                            </div>
                                                        );
                                                    })()}
                                                    <textarea
                                                        value={value}
                                                        onFocus={() => {
                                                            selectSheetCell(index, colIndex);
                                                            rememberSheetState();
                                                        }}
                                                        onClick={() => selectSheetCell(index, colIndex)}
                                                        onContextMenu={(e) => handleContextMenu(e, index, colIndex)}
                                                        onPaste={(e) => handleSheetPaste(e, index, colIndex)}
                                                        onChange={(e) => updateSheetCellLive(index, colIndex, e.target.value)}
                                                        rows={1}
                                                        aria-label={`${header || 'Column'} row ${index + 2}`}
                                                    />
                                                </td>
                                            );
                                        })}
                                    </tr>
                                ))}
                                {visibleSheetRows.length === 0 && (
                                    <tr>
                                        <td className="sheet-empty-state" colSpan={Math.max(visibleSheetColumns.length + 1, 2)}>
                                            No rows match this search.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    )}
                </div>

                {contextMenu && (
                    <div className="sheet-context-menu" style={{ position: 'fixed', left: contextMenu.x, top: contextMenu.y, zIndex: 10000, background: '#fff', border: '1px solid #d1d5db', borderRadius: '8px', boxShadow: '0 8px 24px rgba(0,0,0,0.18)', padding: '4px 0', minWidth: '180px', fontSize: '12px' }}>
                        <button onClick={() => { copySheetSelection(); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>📋 Copy <span style={{ marginLeft: 'auto', color: '#94a3b8', fontSize: '10px' }}>Ctrl+C</span></button>
                        <button onClick={() => { cutSheetSelection(); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>✂️ Cut <span style={{ marginLeft: 'auto', color: '#94a3b8', fontSize: '10px' }}>Ctrl+X</span></button>
                        <button onClick={() => { clearSheetSelection(); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>🗑️ Clear <span style={{ marginLeft: 'auto', color: '#94a3b8', fontSize: '10px' }}>Del</span></button>
                        <div style={{ height: '1px', background: '#e5e7eb', margin: '4px 0' }} />
                        <button onClick={() => { addSheetRow(contextMenu.row, 'before'); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>➕ Insert Row Above</button>
                        <button onClick={() => { addSheetRow(contextMenu.row, 'after'); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>➕ Insert Row Below</button>
                        <button onClick={() => { addSheetColumn(contextMenu.col, 'before'); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>➕ Insert Column Left</button>
                        <button onClick={() => { addSheetColumn(contextMenu.col, 'after'); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>➕ Insert Column Right</button>
                        <div style={{ height: '1px', background: '#e5e7eb', margin: '4px 0' }} />
                        <button onClick={() => { toggleSort(contextMenu.col); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>↕️ Sort Column</button>
                        <button onClick={() => { setFilterDropdownCol(contextMenu.col); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left' }}>🔽 Filter Column</button>
                        <button onClick={() => { deleteSheetRow(contextMenu.row); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', color: '#ef4444' }}>🗑️ Delete Row</button>
                        <button onClick={() => { deleteSheetColumn(contextMenu.col); closeContextMenu(); }} style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', padding: '6px 14px', border: 'none', background: 'none', cursor: 'pointer', textAlign: 'left', color: '#ef4444' }}>🗑️ Delete Column</button>
                    </div>
                )}
            </div>
        </motion.div>
    );
};

export default AdminSheetEditorTab;
