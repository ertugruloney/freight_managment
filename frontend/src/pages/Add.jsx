import React, { useState, useEffect, useContext, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { ArrowLeft, Save, Plus, HelpCircle, FileText, AlertCircle, RefreshCw } from 'lucide-react';
import { SUPPORTED_CURRENCIES } from '../constants/currencies';

const IC_NAKLIYE_OPTIONS = ['Dahil', 'Dahil Değil'];

const getActiveSubmissionPeriodNames = (periodRows) => {
    const now = new Date();
    let activeYear = now.getFullYear();
    let activeMonth = now.getMonth() + 1;
    if (now.getDate() >= 20) {
        activeMonth += 1;
        if (activeMonth > 12) {
            activeMonth = 1;
            activeYear += 1;
        }
    }
    return periodRows
        .filter((period) => Number(period.yil) === activeYear && Number(period.ay) === activeMonth)
        .map((period) => period.donem);
};

const Add = () => {
    const { user } = useContext(AuthContext);
    const navigate = useNavigate();

    // Lookups
    const [tedarikciler, setTedarikciler] = useState([]);
    const [lines, setLines] = useState([]);
    const [currencies] = useState(SUPPORTED_CURRENCIES);
    const [periods, setPeriods] = useState([]);
    const [destinations, setDestinations] = useState([]);
    const [locations, setLocations] = useState([]);

    // Selection state
    const [selectedPeriod, setSelectedPeriod] = useState('');
    const [selectedSupplier, setSelectedSupplier] = useState('');

    // Single Form state
    const [singleDest, setSingleDest] = useState('');
    const [singleCountry, setSingleCountry] = useState('');
    const [singleLine, setSingleLine] = useState('');
    const [singleFreeTime, setSingleFreeTime] = useState('');
    const [singleAktarma, setSingleAktarma] = useState('');
    const [singleTransitSure, setSingleTransitSure] = useState('');
    const [singleCurrency, setSingleCurrency] = useState('');
    const [singleIcNakliye, setSingleIcNakliye] = useState('');
    const [singlePrice20, setSinglePrice20] = useState('');
    const [singlePrice40, setSinglePrice40] = useState('');
    const [singleNote, setSingleNote] = useState('');

    // Bulk Grid state
    const [bulkData, setBulkData] = useState([]);

    // UI state
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const singleSubmissionInProgress = useRef(false);
    const [msg, setMsg] = useState({ type: '', text: '' });
    const [tabMode, setTabMode] = useState('grid'); // 'grid' or 'single'

    useEffect(() => {
        // Redirect if not authenticated
        if (!user) {
            navigate('/login');
            return;
        }

        // Set default supplier for non-admin
        if (!user.is_admin) {
            setSelectedSupplier(user.tedarikci_kodu);
        }

        fetchLookups();
    }, [user]);

    const fetchLookups = async () => {
        setLoading(true);
        try {
            // Get suppliers
            const navlunRes = await api.get('/navlun/');
            if (navlunRes.data.success) {
                setTedarikciler(navlunRes.data.data.tedarikciler || []);
            }

            // Get lines
            const linesRes = await api.get('/management/line');
            if (linesRes.data.success) setLines(linesRes.data.data.map(l => l.line_adi));

            // Get periods
            const periodsRes = await api.get('/management/donem');
            if (periodsRes.data.success) {
                const periodRows = periodsRes.data.data || [];
                const periodNames = user?.is_admin
                    ? periodRows.map((period) => period.donem)
                    : getActiveSubmissionPeriodNames(periodRows);
                setPeriods(periodNames);
                setSelectedPeriod((prev) => (prev && periodNames.includes(prev) ? prev : periodNames[0] || ''));
            }

            // Get destinations
            const destRes = await api.get('/management/destinasyon');
            if (destRes.data.success) setDestinations(destRes.data.data);

            const locationRes = await api.get('/locations');
            if (locationRes.data.success) setLocations(locationRes.data.data || []);

        } catch (error) {
            console.error("Yükleme hatası", error);
            showMsg('danger', 'Gerekli tanımlamalar sunucudan çekilemedi.');
        } finally {
            setLoading(false);
        }
    };

    const showMsg = (type, text) => {
        setMsg({ type, text });
        setTimeout(() => setMsg({ type: '', text: '' }), 5000);
    };

    const supplierFields = ['line_adi', 'aktarma_limani', 'transit_sure', 'free_time', 'para_birimi', 'ic_nakliye_dahil', 'fiyat_20dc', 'fiyat_40hc'];
    const destinationDefaultFields = ['line_adi', 'aktarma_limani', 'transit_sure', 'free_time'];
    const isBlankChoice = (value) => {
        if (value === null || value === undefined) return true;
        const normalized = String(value).trim().toLocaleLowerCase('tr-TR');
        return normalized === '' || normalized === '-' || normalized === 'seçiniz' || normalized === 'seciniz';
    };
    const cleanChoice = (value) => (isBlankChoice(value) ? '' : value);
    const firstFilledChoice = (...values) => {
        const found = values.find((value) => !isBlankChoice(value));
        return found ?? '';
    };
    const hasFilledValue = (value) => !isBlankChoice(value);
    const isLockedCell = (row, field) => !user?.is_admin && hasFilledValue(row.original_values?.[field]);
    const isLockedRow = (row) => !user?.is_admin && supplierFields.every((field) => isLockedCell(row, field));
    // Load bulk grid data when supplier, period, or destination list changes
    useEffect(() => {
        if (!selectedPeriod || !selectedSupplier) {
            setBulkData([]);
            return;
        }
        loadGridData();
    }, [selectedPeriod, selectedSupplier, destinations]);

    const loadGridData = async () => {
        try {
            // Fetch all records for the selected period
            const res = await api.get('/navlun/');
            if (res.data.success) {
                const allRecords = res.data.data.kayitlar.filter(r => r.donem === selectedPeriod);
                const activeDestSet = new Set();
                const destinationDefaults = new Map(destinations.map(d => [d.id, d]));

                // Map existing records
                const mapped = allRecords.map(r => {
                    const rowKey = r.destination_id;
                    const defaults = destinationDefaults.get(rowKey) || {};
                    const valueOrDefault = (field) => firstFilledChoice(r[`${selectedSupplier}_${field}`], defaults[field]);
                    activeDestSet.add(rowKey);
                    return {
                        id: r.id,
                        destination_id: r.destination_id,
                        destinasyon: r.destinasyon,
                        ulke: r.ulke,
                        donem: selectedPeriod,
                        line_adi: valueOrDefault('line_adi'),
                        aktarma_limani: valueOrDefault('aktarma_limani'),
                        transit_sure: valueOrDefault('transit_sure'),
                        free_time: valueOrDefault('free_time'),
                        para_birimi: r[`${selectedSupplier}_para_birimi`] || '',
                        ic_nakliye_dahil: r[`${selectedSupplier}_ic_nakliye_dahil`] || '',
                        fiyat_20dc: r[`${selectedSupplier}_20dc`] || '',
                        fiyat_40hc: r[`${selectedSupplier}_40hc`] || '',
                        original_values: {
                            line_adi: valueOrDefault('line_adi'),
                            aktarma_limani: valueOrDefault('aktarma_limani'),
                            transit_sure: valueOrDefault('transit_sure'),
                            free_time: valueOrDefault('free_time'),
                            para_birimi: r[`${selectedSupplier}_para_birimi`] || '',
                            ic_nakliye_dahil: r[`${selectedSupplier}_ic_nakliye_dahil`] || '',
                            fiyat_20dc: r[`${selectedSupplier}_20dc`] || '',
                            fiyat_40hc: r[`${selectedSupplier}_40hc`] || '',
                        }
                    };
                });

                // Add missing destinations as blank rows
                const missing = destinations
                    .filter(d => !activeDestSet.has(d.id))
                    .map(d => ({
                        id: null,
                        destination_id: d.id,
                        destinasyon: d.destinasyon,
                        ulke: d.ulke,
                        donem: selectedPeriod,
                        line_adi: cleanChoice(d.line_adi),
                        aktarma_limani: cleanChoice(d.aktarma_limani),
                        transit_sure: cleanChoice(d.transit_sure),
                        free_time: cleanChoice(d.free_time),
                        para_birimi: '',
                        ic_nakliye_dahil: '',
                        fiyat_20dc: '',
                        fiyat_40hc: '',
                        original_values: destinationDefaultFields.reduce((values, field) => ({
                            ...values,
                            [field]: cleanChoice(d[field]),
                        }), {})
                    }));

                setBulkData([...mapped, ...missing]);
            }
        } catch (err) {
            console.error("Tablo verisi yüklenemedi", err);
            showMsg('danger', 'Teklif tablosu yüklenirken hata oluştu.');
        }
    };

    const handleBulkCellChange = (index, field, value) => {
        setBulkData(prev => prev.map((row, idx) => {
            if (idx === index) {
                if (isLockedCell(row, field)) {
                    showMsg('danger', 'Dolu alanlar değiştirilemez. Sadece boş bırakılan bilgileri doldurabilirsiniz.');
                    return row;
                }
                return { ...row, [field]: value };
            }
            return row;
        }));
    };

    const handleSaveBulk = async () => {
        if (!selectedPeriod || !selectedSupplier) {
            showMsg('danger', 'Lütfen dönem ve tedarikçi seçiniz.');
            return;
        }

        setSubmitting(true);
        try {
            // Filter only rows that have at least one field filled
            const recordsToSave = bulkData
                .filter(row => {
                    if (!user.is_admin && supplierFields.every((field) => !hasFilledValue(row[field]) || isLockedCell(row, field))) {
                        return false;
                    }
                    return row.line_adi || row.aktarma_limani || row.transit_sure || row.free_time || row.para_birimi || row.ic_nakliye_dahil || row.fiyat_20dc || row.fiyat_40hc;
                })
                .map(row => ({
                    id: row.id,
                    destination_id: row.destination_id,
                    destinasyon: row.destinasyon,
                    ulke: row.ulke,
                    donem: row.donem,
                    line_adi: row.line_adi || null,
                    aktarma_limani: row.aktarma_limani || null,
                    transit_sure: row.transit_sure ? String(row.transit_sure) : null,
                    free_time: row.free_time ? String(row.free_time) : null,
                    para_birimi: row.para_birimi || null,
                    ic_nakliye_dahil: row.ic_nakliye_dahil || null,
                    fiyat_20dc: row.fiyat_20dc ? parseFloat(row.fiyat_20dc) : null,
                    fiyat_40hc: row.fiyat_40hc ? parseFloat(row.fiyat_40hc) : null,
                }));

            if (recordsToSave.length === 0) {
                showMsg('warning', 'Kaydedilecek herhangi bir yeni teklif girilmedi.');
                setSubmitting(false);
                return;
            }

            const res = await api.post('/navlun/bulk_save', {
                tedarikci_kodu: selectedSupplier,
                records: recordsToSave
            });

            if (res.data.success) {
                showMsg('success', res.data.message || 'Tüm teklifler başarıyla kaydedildi!');
                await loadGridData();
            } else {
                showMsg('danger', res.data.message || 'Teklifler kaydedilemedi.');
            }
        } catch (error) {
            console.error("Bulk save error", error);
            showMsg('danger', 'Sunucuya bağlanırken hata oluştu.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSaveSingle = async (e) => {
        e.preventDefault();
        if (submitting || singleSubmissionInProgress.current) return;
        if (!singleDest || !singleCountry || !selectedPeriod || !selectedSupplier) {
            showMsg('danger', 'Zorunlu alanları (Destinasyon, Ülke, Dönem) doldurunuz.');
            return;
        }

        singleSubmissionInProgress.current = true;
        setSubmitting(true);
        try {
            const payload = {
                destinasyon: singleDest,
                ulke: singleCountry,
                donem: selectedPeriod,
                tedarikci_kodu: selectedSupplier,
                line_adi: singleLine || null,
                aktarma_limani: singleAktarma || null,
                transit_sure: singleTransitSure ? String(singleTransitSure) : null,
                free_time: singleFreeTime ? String(singleFreeTime) : null,
                para_birimi: singleCurrency || null,
                ic_nakliye_dahil: singleIcNakliye || null,
                fiyat_20dc: singlePrice20 ? parseFloat(singlePrice20) : null,
                fiyat_40hc: singlePrice40 ? parseFloat(singlePrice40) : null,
                ozel_not: singleNote || null
            };

            const res = await api.post('/navlun/add', payload);

            if (res.data.success) {
                showMsg('success', res.data.message || 'Yeni kayıt başarıyla oluşturuldu!');
                // Reset single form
                setSingleDest('');
                setSingleCountry('');
                setSingleLine('');
                setSingleFreeTime('');
                setSingleAktarma('');
                setSingleTransitSure('');
                setSingleCurrency('');
                setSingleIcNakliye('');
                setSinglePrice20('');
                setSinglePrice40('');
                setSingleNote('');
            } else {
                showMsg('danger', res.data.message || 'Kayıt eklenemedi.');
            }
        } catch (error) {
            console.error("Single save error", error);
            showMsg('danger', 'Veri kaydedilirken hata oluştu.');
        } finally {
            singleSubmissionInProgress.current = false;
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh', flexDirection: 'column', gap: '1rem' }}>
                <RefreshCw className="animate-spin" size={40} style={{ color: 'var(--accent-color)' }} />
                <p style={{ color: 'var(--text-secondary)' }}>Sayfa yükleniyor...</p>
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
            {/* Top Navigation Panel */}
            <div className="glass" style={{ padding: '1.25rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <Link to="/" className="btn" style={{ padding: '0.5rem', background: 'var(--surface-color)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                        <ArrowLeft size={16} />
                    </Link>
                    <div>
                        <h1 style={{ fontSize: '1.75rem', fontWeight: 600 }}>➕ Yeni Kayıt Ekle</h1>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: '0.25rem' }}>
                            Tedarikçiler için navlun tekliflerini ve yeni destinasyonları sisteme girin.
                        </p>
                    </div>
                </div>
            </div>

            {/* Notification message */}
            {msg.text && (
                <div className="glass" style={{
                    padding: '1rem 1.5rem',
                    borderColor: msg.type === 'success' ? 'var(--success-color)' : msg.type === 'warning' ? '#f59e0b' : 'var(--danger-color)',
                    color: msg.type === 'success' ? 'var(--success-color)' : msg.type === 'warning' ? '#f59e0b' : 'var(--danger-color)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem'
                }}>
                    <AlertCircle size={20} />
                    <span>{msg.text}</span>
                </div>
            )}

            {/* Selection Panel */}
            <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                <h3 style={{ fontSize: '1.1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
                    🔑 Kayıt Hedefi & Kimlik
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Dönem (Zorunlu) *</label>
	                        <select
	                            className="input-field"
	                            value={selectedPeriod}
	                            onChange={(e) => setSelectedPeriod(e.target.value)}
	                            disabled={!user?.is_admin}
	                        >
	                            {!periods.length && (
	                                <option value="">
	                                    {user?.is_admin ? 'Dönem bulunamadı' : 'Aktif teklif dönemi bulunamadı'}
	                                </option>
	                            )}
                            {periods.map(p => (
                                <option key={p} value={p}>{p}</option>
                            ))}
                        </select>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Tedarikçi (Zorunlu) *</label>
                        <select
                            className="input-field"
                            value={selectedSupplier}
                            onChange={(e) => setSelectedSupplier(e.target.value)}
                            disabled={!user.is_admin}
                        >
                            <option value="">Seçiniz...</option>
                            {tedarikciler.map(t => (
                                <option key={t.tedarikci_kodu} value={t.tedarikci_kodu}>{t.tedarikci_adi}</option>
                            ))}
                        </select>
                    </div>
                </div>
            </div>

            {/* Mode selection tabs */}
            <div style={{ display: 'flex', gap: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>
                <button
                    onClick={() => setTabMode('grid')}
                    className="btn"
                    style={{
                        background: tabMode === 'grid' ? 'var(--accent-color)' : 'transparent',
                        color: tabMode === 'grid' ? 'white' : 'var(--text-secondary)',
                        fontWeight: 600
                    }}
                >
                    <FileText size={16} /> Excel Tipi Teklif Girişi
                </button>
                <button
                    onClick={() => setTabMode('single')}
                    className="btn"
                    style={{
                        background: tabMode === 'single' ? 'var(--accent-color)' : 'transparent',
                        color: tabMode === 'single' ? 'white' : 'var(--text-secondary)',
                        fontWeight: 600
                    }}
                >
                    <Plus size={16} /> Tekil Yeni Kayıt Ekle
                </button>
            </div>

            {/* Content body based on Mode */}
            {tabMode === 'grid' ? (
                // Bulk Grid Mode
                <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                        <div>
                            <h3 style={{ fontSize: '1.2rem', fontWeight: 600 }}>📋 Toplu Teklif Giriş Tablosu</h3>
                            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                                Seçili dönemdeki tüm destinasyonlar listelenmiştir. Tekliflerinizi doğrudan hücrelere girip kaydedebilirsiniz.
                            </p>
                        </div>
                        {selectedPeriod && selectedSupplier && (
                            <button
                                onClick={handleSaveBulk}
                                disabled={submitting}
                                className="btn btn-primary"
                            >
                                <Save size={16} /> {submitting ? 'Kaydediliyor...' : 'Tüm Teklifleri Kaydet'}
                            </button>
                        )}
                    </div>

                    {!selectedPeriod || !selectedSupplier ? (
                        <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                            ⚠️ Devam etmek için lütfen önce üst panelden <strong>Dönem</strong> ve <strong>Tedarikçi</strong> seçiniz.
                        </div>
                    ) : (
                        <div className="table-container" style={{ maxHeight: '600px', overflowY: 'auto', width: '100%' }}>
                            <table style={{ borderCollapse: 'separate', borderSpacing: 0, width: '100%' }}>
                                <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                                    <tr>
                                        <th style={{ minWidth: '180px' }}>Destinasyon</th>
                                        <th style={{ minWidth: '120px' }}>Ülke</th>
                                        <th style={{ minWidth: '150px' }}>Line</th>
                                        <th style={{ minWidth: '150px' }}>Aktarma Durumu</th>
                                        <th style={{ minWidth: '110px' }}>Transit Süre</th>
                                        <th style={{ minWidth: '100px' }}>Free Time</th>
                                        <th style={{ minWidth: '100px' }}>Para Birimi</th>
                                        <th style={{ minWidth: '140px' }}>İç Nakliye</th>
                                        <th style={{ minWidth: '110px' }}>20''DC Fiyat</th>
                                        <th style={{ minWidth: '110px' }}>40''HC Fiyat</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {bulkData.map((row, idx) => (
                                        <tr key={idx} style={{ opacity: isLockedRow(row) ? 0.7 : 1 }}>
                                            <td style={{ fontWeight: '500' }}>{row.destinasyon}</td>
                                            <td>{row.ulke}</td>
                                            <td>
                                                <select
                                                    value={row.line_adi}
                                                    onChange={(e) => handleBulkCellChange(idx, 'line_adi', e.target.value)}
                                                    disabled={isLockedCell(row, 'line_adi')}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                                                >
                                                    <option value="" style={{ background: 'var(--surface-color)' }}>-</option>
                                                    {lines.map(line => (
                                                        <option key={line} value={line} style={{ background: 'var(--surface-color)' }}>{line}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td>
                                                <select
                                                    value={row.aktarma_limani}
                                                    onChange={(e) => handleBulkCellChange(idx, 'aktarma_limani', e.target.value)}
                                                    disabled={isLockedCell(row, 'aktarma_limani')}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                                                >
                                                    <option value="" style={{ background: 'var(--surface-color)' }}>-</option>
                                                    <option value="Direkt" style={{ background: 'var(--surface-color)' }}>Direkt</option>
                                                    <option value="Aktarmalı" style={{ background: 'var(--surface-color)' }}>Aktarmalı</option>
                                                </select>
                                            </td>
                                            <td>
                                                <input
                                                    type="text"
                                                    value={row.transit_sure}
                                                    onChange={(e) => handleBulkCellChange(idx, 'transit_sure', e.target.value)}
                                                    disabled={isLockedCell(row, 'transit_sure')}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', textAlign: 'center' }}
                                                    placeholder="-"
                                                />
                                            </td>
                                            <td>
                                                <input
                                                    type="text"
                                                    value={row.free_time}
                                                    onChange={(e) => handleBulkCellChange(idx, 'free_time', e.target.value)}
                                                    disabled={isLockedCell(row, 'free_time')}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', textAlign: 'center' }}
                                                    placeholder="-"
                                                />
                                            </td>
                                            <td>
                                                <select
                                                    value={row.para_birimi}
                                                    onChange={(e) => handleBulkCellChange(idx, 'para_birimi', e.target.value)}
                                                    disabled={isLockedCell(row, 'para_birimi')}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                                                >
                                                    <option value="" style={{ background: 'var(--surface-color)' }}>-</option>
                                                    {currencies.map(curr => (
                                                        <option key={curr} value={curr} style={{ background: 'var(--surface-color)' }}>{curr}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td>
                                                <select
                                                    value={row.ic_nakliye_dahil}
                                                    onChange={(e) => handleBulkCellChange(idx, 'ic_nakliye_dahil', e.target.value)}
                                                    disabled={isLockedCell(row, 'ic_nakliye_dahil')}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', cursor: 'pointer' }}
                                                >
                                                    <option value="" style={{ background: 'var(--surface-color)' }}>-</option>
                                                    {IC_NAKLIYE_OPTIONS.map(option => (
                                                        <option key={option} value={option} style={{ background: 'var(--surface-color)' }}>{option}</option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td>
                                                <input
                                                    type="number"
                                                    value={row.fiyat_20dc}
                                                    onChange={(e) => handleBulkCellChange(idx, 'fiyat_20dc', e.target.value === '' ? '' : parseFloat(e.target.value))}
                                                    disabled={isLockedCell(row, 'fiyat_20dc')}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', textAlign: 'right' }}
                                                    placeholder="-"
                                                />
                                            </td>
                                            <td>
                                                <input
                                                    type="number"
                                                    value={row.fiyat_40hc}
                                                    onChange={(e) => handleBulkCellChange(idx, 'fiyat_40hc', e.target.value === '' ? '' : parseFloat(e.target.value))}
                                                    disabled={isLockedCell(row, 'fiyat_40hc')}
                                                    style={{ width: '100%', background: 'transparent', border: 'none', color: 'var(--text-primary)', outline: 'none', textAlign: 'right' }}
                                                    placeholder="-"
                                                />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            ) : (
                // Single Form Mode
                <form onSubmit={handleSaveSingle} className="glass" style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
                    <div>
                        <h3 style={{ fontSize: '1.2rem', fontWeight: 600 }}>📝 Tekil Yeni Navlun Kayıt Formu</h3>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                            Sistemde bulunmayan yeni bir destinasyon veya liman için tek bir kayıt ekleyin.
                        </p>
                    </div>

                    {!selectedPeriod || !selectedSupplier ? (
                        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                            ⚠️ Devam etmek için lütfen önce en üst panelden <strong>Dönem</strong> ve <strong>Tedarikçi</strong> seçiniz.
                        </div>
                    ) : (
                        <>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Destinasyon *</label>
                                    <select className="input-field" value={locations.find(item => item.destinasyon === singleDest && item.ulke === singleCountry)?.id || ''} onChange={(e) => {
                                        const location = locations.find(item => String(item.id) === e.target.value);
                                        setSingleDest(location?.destinasyon || '');
                                        setSingleCountry(location?.ulke || '');
                                    }} required>
                                        <option value="">Seçiniz...</option>
                                        {locations.map(item => <option key={item.id} value={item.id}>{item.destinasyon} — {item.ulke}</option>)}
                                    </select>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Ülke *</label>
                                    <input className="input-field" value={singleCountry} readOnly />
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Line (Armatör)</label>
                                    <select
                                        className="input-field"
                                        value={singleLine}
                                        onChange={(e) => setSingleLine(e.target.value)}
                                    >
                                        <option value="">Seçiniz...</option>
                                        {lines.map(line => (
                                            <option key={line} value={line}>{line}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Aktarma Durumu</label>
                                    <select
                                        className="input-field"
                                        value={singleAktarma}
                                        onChange={(e) => setSingleAktarma(e.target.value)}
                                    >
                                        <option value="">Seçiniz...</option>
                                        <option value="Direkt">Direkt</option>
                                        <option value="Aktarmalı">Aktarmalı</option>
                                    </select>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Transit Süre</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="Örn: 18 gün"
                                        value={singleTransitSure}
                                        onChange={(e) => setSingleTransitSure(e.target.value)}
                                    />
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Free Time</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="Örn: 14 veya 7+3"
                                        value={singleFreeTime}
                                        onChange={(e) => setSingleFreeTime(e.target.value)}
                                    />
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Para Birimi</label>
                                    <select
                                        className="input-field"
                                        value={singleCurrency}
                                        onChange={(e) => setSingleCurrency(e.target.value)}
                                    >
                                        <option value="">Seçiniz...</option>
                                        {currencies.map(curr => (
                                            <option key={curr} value={curr}>{curr}</option>
                                        ))}
                                    </select>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>İç Nakliye</label>
                                    <select
                                        className="input-field"
                                        value={singleIcNakliye}
                                        onChange={(e) => setSingleIcNakliye(e.target.value)}
                                    >
                                        <option value="">Seçiniz...</option>
                                        {IC_NAKLIYE_OPTIONS.map(option => (
                                            <option key={option} value={option}>{option}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1.5rem' }}>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>20''DC Fiyat</label>
                                    <input
                                        type="number"
                                        className="input-field"
                                        placeholder="0.00"
                                        value={singlePrice20}
                                        onChange={(e) => setSinglePrice20(e.target.value)}
                                    />
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>40''HC Fiyat</label>
                                    <input
                                        type="number"
                                        className="input-field"
                                        placeholder="0.00"
                                        value={singlePrice40}
                                        onChange={(e) => setSinglePrice40(e.target.value)}
                                    />
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                    <label style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Özel Not</label>
                                    <input
                                        type="text"
                                        className="input-field"
                                        placeholder="Ek not giriniz..."
                                        value={singleNote}
                                        onChange={(e) => setSingleNote(e.target.value)}
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={submitting}
                                className="btn btn-primary"
                                style={{ alignSelf: 'flex-start', padding: '0.75rem 1.5rem', marginTop: '1rem' }}
                            >
                                <Save size={18} /> {submitting ? 'Kaydediliyor...' : 'Kaydı Ekle & Kaydet'}
                            </button>
                        </>
                    )}
                </form>
            )}

            {/* Hint message */}
           
        </div>
    );
};

export default Add;
