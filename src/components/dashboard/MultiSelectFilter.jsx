import React, { useState, useEffect, useRef } from 'react';

const MultiSelectFilter = ({ label, options, selected, onChange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const dropdownRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const selectedArr = Array.isArray(selected) ? selected : (selected ? [selected] : ['All']);
    const isAll = selectedArr.includes('All') || (!selected && selected !== '');

    const cleanOptions = (options || []).filter(opt => opt && opt !== 'All');
    const filteredOptions = cleanOptions.filter(opt =>
        String(opt).toLowerCase().includes(searchTerm.toLowerCase())
    );

    const toggleOption = (opt) => {
        if (opt === 'All') {
            onChange(['All']);
            return;
        }
        let next;
        if (isAll) {
            next = [opt];
        } else if (selectedArr.includes(opt)) {
            next = selectedArr.filter(s => s !== opt);
        } else {
            next = [...selectedArr.filter(s => s !== 'All'), opt];
        }
        onChange(next);
    };

    const toggleSelectAll = () => {
        if (isAll) {
            onChange([]);
        } else {
            onChange(['All']);
        }
    };

    const displayText = isAll
        ? 'All'
        : selectedArr.length === 0
            ? 'None'
            : selectedArr.length === 1
                ? selectedArr[0]
                : `${selectedArr[0]} (+${selectedArr.length - 1})`;

    return (
        <div className="inventory-filter-group" ref={dropdownRef} style={{ position: 'relative' }}>
            <label>{label}</label>
            <div
                role="button"
                tabIndex={0}
                onClick={() => setIsOpen(!isOpen)}
                onKeyDown={(e) => e.key === 'Enter' && setIsOpen(!isOpen)}
                style={{
                    padding: '7px 10px',
                    borderRadius: '8px',
                    border: isOpen ? '1.5px solid #6366f1' : '1px solid #d1d5db',
                    background: '#fff',
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontWeight: isAll ? 400 : 600,
                    color: isAll ? '#4b5563' : '#1e293b',
                    boxShadow: isOpen ? '0 0 0 3px rgba(99, 102, 241, 0.15)' : 'none',
                    transition: 'all 0.15s ease',
                    userSelect: 'none',
                    minHeight: '36px'
                }}
            >
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '120px' }}>
                    {displayText}
                </span>
                <span style={{ fontSize: '9px', color: '#9ca3af', marginLeft: '6px' }}>{isOpen ? '▲' : '▼'}</span>
            </div>

            {isOpen && (
                <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 4px)',
                    left: 0,
                    zIndex: 1050,
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                    boxShadow: '0 12px 30px -4px rgba(0,0,0,0.15), 0 4px 6px -2px rgba(0,0,0,0.05)',
                    width: '230px',
                    maxHeight: '270px',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden'
                }}>
                    {cleanOptions.length > 5 && (
                        <div style={{ padding: '6px 8px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
                            <input
                                type="text"
                                placeholder={`Search ${label}...`}
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                style={{
                                    width: '100%',
                                    padding: '5px 8px',
                                    fontSize: '0.78rem',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '6px',
                                    outline: 'none',
                                    background: '#fff'
                                }}
                                onClick={(e) => e.stopPropagation()}
                            />
                        </div>
                    )}
                    <div style={{ padding: '5px 10px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', background: '#f8fafc' }}>
                        <button
                            type="button"
                            onClick={toggleSelectAll}
                            style={{ background: 'none', border: 'none', color: '#6366f1', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                        >
                            {isAll ? 'Deselect All' : 'Select All'}
                        </button>
                        <span style={{ color: '#64748b', fontWeight: 500 }}>
                            {isAll ? `${cleanOptions.length} Items` : `${selectedArr.length} Selected`}
                        </span>
                    </div>
                    <div style={{ overflowY: 'auto', flex: 1, padding: '4px 0', maxHeight: '180px' }}>
                        <label
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                padding: '6px 12px',
                                fontSize: '0.82rem',
                                cursor: 'pointer',
                                background: isAll ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                                fontWeight: isAll ? 700 : 400
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <input
                                type="checkbox"
                                checked={isAll}
                                onChange={() => toggleOption('All')}
                                style={{ cursor: 'pointer', accentColor: '#6366f1' }}
                            />
                            <span>All</span>
                        </label>
                        {filteredOptions.map(opt => {
                            const isChecked = !isAll && selectedArr.includes(opt);
                            return (
                                <label
                                    key={opt}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '8px',
                                        padding: '5px 12px',
                                        fontSize: '0.82rem',
                                        cursor: 'pointer',
                                        background: isChecked ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                                        color: isChecked ? '#4338ca' : '#1f2937',
                                        fontWeight: isChecked ? 600 : 400
                                    }}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={() => toggleOption(opt)}
                                        style={{ cursor: 'pointer', accentColor: '#6366f1' }}
                                    />
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt}</span>
                                </label>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

export default MultiSelectFilter;
