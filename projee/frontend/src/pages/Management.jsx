import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { SUPPORTED_CURRENCY_OPTIONS } from '../constants/currencies';
import {
    AlertCircle,
    ArrowLeft,
    Edit3,
    Plus,
    RefreshCw,
    Save,
    Search,
    Trash2,
} from 'lucide-react';

const monthNames = {
    1: 'Ocak',
    2: 'Şubat',
    3: 'Mart',
    4: 'Nisan',
    5: 'Mayıs',
    6: 'Haziran',
    7: 'Temmuz',
    8: 'Ağustos',
    9: 'Eylül',
    10: 'Ekim',
    11: 'Kasım',
    12: 'Aralık',
};

const configs = {
    lines: {
        table: 'line',
        title: 'Line Yönetimi',
        icon: '🚢',
        searchFields: ['line_adi'],
        columns: [
            { key: 'id', label: 'ID', readonly: true },
            { key: 'line_adi', label: 'Line Adı', required: true },
        ],
        emptyForm: { line_adi: '' },
    },
    suppliers: {
        table: 'tedarikci',
        title: 'Tedarikçi Yönetimi',
        icon: '🏢',
        searchFields: ['tedarikci_adi', 'tedarikci_kodu'],
        columns: [
            { key: 'id', label: 'ID', readonly: true },
            { key: 'tedarikci_adi', label: 'Tedarikçi Adı', required: true },
            { key: 'tedarikci_kodu', label: 'Kod', required: true },
            { key: 'sira_no', label: 'Sıra No', type: 'number' },
            { key: 'aktif', label: 'Aktif', type: 'checkbox' },
            { key: 'tl_ile_odeme', label: 'TL ile Ödeme', type: 'checkbox' },
            { key: 'username', label: 'Kullanıcı Adı' },
            { key: 'password', label: 'Şifre' },
        ],
        emptyForm: {
            tedarikci_adi: '',
            tedarikci_kodu: '',
            sira_no: 0,
            aktif: true,
            tl_ile_odeme: false,
            username: '',
            password: '',
        },
    },
};

const boxStyle = {
    padding: '1.5rem',
    display: 'flex',
    flexDirection: 'column',
    gap: '1rem',
};

const inputStyle = { minHeight: 38 };

const Message = ({ message }) => {
    if (!message.text) return null;
    const color = message.type === 'success' ? 'var(--success-color)' : message.type === 'warning' ? '#f59e0b' : 'var(--danger-color)';
    return (
        <div className="glass" style={{ padding: '1rem 1.25rem', borderColor: color, color, display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <AlertCircle size={18} />
            <span>{message.text}</span>
        </div>
    );
};

const normalizeForForm = (record, config) => {
    const form = {};
    config.columns.forEach((column) => {
        if (column.readonly) return;
        const value = record?.[column.key];
        if (column.type === 'checkbox') {
            form[column.key] = value === 1 || value === true;
        } else {
            form[column.key] = value ?? '';
        }
    });
    return form;
};

const CrudManagement = ({ config }) => {
    const [rows, setRows] = useState([]);
    const [form, setForm] = useState(config.emptyForm);
    const [editing, setEditing] = useState(null);
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState({ type: '', text: '' });
    const [loading, setLoading] = useState(true);

    const showStatus = (type, text) => {
        setStatus({ type, text });
        setTimeout(() => setStatus({ type: '', text: '' }), 4500);
    };

    const fetchRows = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get(`/management/${config.table}`);
            if (res.data.success) {
                setRows(res.data.data || []);
            } else {
                showStatus('danger', res.data.message || 'Veriler alınamadı.');
            }
        } catch {
            showStatus('danger', 'Sunucuya bağlanırken hata oluştu.');
        } finally {
            setLoading(false);
        }
    }, [config.table]);

    useEffect(() => {
        setForm(config.emptyForm);
        setEditing(null);
        setSearch('');
        fetchRows();
    }, [config.table, config.emptyForm, fetchRows]);

    const filteredRows = useMemo(() => {
        const term = search.trim().toLowerCase();
        if (!term) return rows;
        return rows.filter((row) =>
            config.searchFields.some((field) => String(row[field] || '').toLowerCase().includes(term))
        );
    }, [rows, search, config]);

    const updateForm = (column, value) => {
        const nextValue = column.transform === 'uppercase' ? value.toUpperCase() : value;
        setForm((prev) => ({ ...prev, [column.key]: nextValue }));
    };

    const validate = () => {
        const missing = config.columns.find((column) => column.required && !String(form[column.key] || '').trim());
        if (missing) {
            showStatus('danger', `${missing.label} zorunludur.`);
            return false;
        }
        return true;
    };

    const save = async (event) => {
        event.preventDefault();
        if (!validate()) return;

        try {
            const payload = { values: form };
            const res = editing
                ? await api.put(`/management/table/${config.table}/${editing.id}`, payload)
                : await api.post(`/management/${config.table}`, payload);

            if (res.data.success) {
                showStatus('success', res.data.message || 'Kayıt kaydedildi.');
                setForm(config.emptyForm);
                setEditing(null);
                fetchRows();
            } else {
                showStatus('danger', res.data.message || 'Kayıt kaydedilemedi.');
            }
        } catch {
            showStatus('danger', 'Kayıt sırasında sunucu hatası oluştu.');
        }
    };

    const startEdit = (row) => {
        setEditing(row);
        setForm(normalizeForForm(row, config));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const remove = async (row) => {
        if (!window.confirm('Bu kaydı silmek istediğinize emin misiniz?')) return;
        try {
            const res = await api.delete(`/management/table/${config.table}/${row.id}`);
            if (res.data.success) {
                showStatus('success', res.data.message || 'Kayıt silindi.');
                fetchRows();
            } else {
                showStatus('danger', res.data.message || 'Kayıt silinemedi.');
            }
        } catch {
            showStatus('danger', 'Silme sırasında sunucu hatası oluştu.');
        }
    };

    return (
        <>
            <Message message={status} />

            <form className="glass" onSubmit={save} style={boxStyle}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {editing ? <Edit3 size={18} /> : <Plus size={18} />}
                    {editing ? 'Kaydı Düzenle' : 'Yeni Kayıt Ekle'}
                </h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                    {config.columns.filter((column) => !column.readonly).map((column) => (
                        <label key={column.key} style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                            {column.label}{column.required ? ' *' : ''}
                            {column.type === 'checkbox' ? (
                                <input
                                    type="checkbox"
                                    checked={Boolean(form[column.key])}
                                    onChange={(event) => updateForm(column, event.target.checked)}
                                    style={{ width: 18, height: 18 }}
                                />
                            ) : (
                                <input
                                    className="input-field"
                                    style={inputStyle}
                                    type={column.type || 'text'}
                                    value={form[column.key] ?? ''}
                                    onChange={(event) => updateForm(column, event.target.value)}
                                />
                            )}
                        </label>
                    ))}
                </div>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <button className="btn btn-primary" type="submit">
                        <Save size={16} /> {editing ? 'Güncelle' : 'Ekle'}
                    </button>
                    {editing && (
                        <button className="btn" type="button" onClick={() => { setEditing(null); setForm(config.emptyForm); }} style={{ background: 'var(--surface-hover)', color: 'var(--text-primary)' }}>
                            Vazgeç
                        </button>
                    )}
                </div>
            </form>

            <section className="glass" style={boxStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <h3>Kayıt Listesi</h3>
                    <div style={{ position: 'relative', minWidth: 260 }}>
                        <Search size={16} style={{ position: 'absolute', left: 12, top: 11, color: 'var(--text-secondary)' }} />
                        <input className="input-field" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ara" style={{ paddingLeft: 36 }} />
                    </div>
                </div>
                {loading ? (
                    <p style={{ color: 'var(--text-secondary)' }}>Yükleniyor...</p>
                ) : (
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    {config.columns.map((column) => <th key={column.key}>{column.label}</th>)}
                                    <th>İşlem</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredRows.map((row) => (
                                    <tr key={row.id}>
                                        {config.columns.map((column) => (
                                            <td key={column.key}>
                                                {column.type === 'checkbox'
                                                    ? (row[column.key] === 1 || row[column.key] === true ? 'Evet' : 'Hayır')
                                                    : String(row[column.key] ?? '')}
                                            </td>
                                        ))}
                                        <td>
                                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                                <button className="btn" type="button" onClick={() => startEdit(row)} title="Düzenle" style={{ padding: '0.45rem', background: 'var(--surface-hover)', color: 'var(--text-primary)' }}>
                                                    <Edit3 size={16} />
                                                </button>
                                                <button className="btn btn-danger" type="button" onClick={() => remove(row)} title="Sil" style={{ padding: '0.45rem' }}>
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </>
    );
};

const PeriodManagement = () => {
    const [periods, setPeriods] = useState([]);
    const [currencies] = useState(SUPPORTED_CURRENCY_OPTIONS);
    const [year, setYear] = useState('Tümü');
    const [month, setMonth] = useState('Tümü');
    const [status, setStatus] = useState({ type: '', text: '' });
    const [loading, setLoading] = useState(true);

    const fetchData = async () => {
        setLoading(true);
        try {
            const periodRes = await api.get('/management/donem');
            if (periodRes.data.success) setPeriods(periodRes.data.data || []);
        } catch {
            setStatus({ type: 'danger', text: 'Veriler alınamadı.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const years = useMemo(() => ['Tümü', ...new Set(periods.map((item) => item.yil).filter(Boolean))].sort((a, b) => (b === 'Tümü' ? 1 : b - a)), [periods]);
    const filtered = useMemo(() => periods.filter((item) => {
        const matchesYear = year === 'Tümü' || Number(item.yil) === Number(year);
        const matchesMonth = month === 'Tümü' || Number(item.ay) === Number(month);
        return matchesYear && matchesMonth;
    }), [periods, year, month]);

    const updateRow = (id, key, value) => {
        setPeriods((prev) => prev.map((item) => item.id === id ? { ...item, [key]: value } : item));
    };

    const save = async () => {
        try {
            const res = await api.put('/management/donem/bulk/faiz', {
                rows: filtered.map((item) => ({
                    id: item.id,
                    faiz: item.faiz === '' || item.faiz === null ? 0 : Number(item.faiz),
                    para_birimi_kodu: item.para_birimi_kodu || null,
                })),
            });
            setStatus({ type: res.data.success ? 'success' : 'danger', text: res.data.message || 'İşlem tamamlandı.' });
            if (res.data.success) fetchData();
        } catch {
            setStatus({ type: 'danger', text: 'Kaydetme sırasında hata oluştu.' });
        }
    };

    return (
        <>
            <Message message={status} />
            <section className="glass" style={boxStyle}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                    <label style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                        Yıl
                        <select className="input-field" value={year} onChange={(event) => setYear(event.target.value)} style={{ marginTop: '0.5rem' }}>
                            {years.map((item) => <option key={item} value={item}>{item}</option>)}
                        </select>
                    </label>
                    <label style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
                        Ay
                        <select className="input-field" value={month} onChange={(event) => setMonth(event.target.value)} style={{ marginTop: '0.5rem' }}>
                            <option value="Tümü">Tümü</option>
                            {Object.entries(monthNames).map(([key, value]) => <option key={key} value={key}>{key} - {value}</option>)}
                        </select>
                    </label>
                </div>
                {loading ? (
                    <p style={{ color: 'var(--text-secondary)' }}>Yükleniyor...</p>
                ) : (
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Dönem</th>
                                    <th>Yıl</th>
                                    <th>Ay</th>
                                    <th>Para Birimi</th>
                                    <th>Faiz (%)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((item) => (
                                    <tr key={item.id}>
                                        <td>{item.id}</td>
                                        <td>{item.donem}</td>
                                        <td>{item.yil}</td>
                                        <td>{monthNames[item.ay] || item.ay}</td>
                                        <td>
                                            <select className="input-field" value={item.para_birimi_kodu || ''} onChange={(event) => updateRow(item.id, 'para_birimi_kodu', event.target.value)}>
                                                <option value="">Seçiniz</option>
                                                {currencies.map((currency) => <option key={currency.id} value={currency.para_birimi_kodu}>{currency.para_birimi_kodu}</option>)}
                                            </select>
                                        </td>
                                        <td>
                                            <input className="input-field" type="number" step="0.01" value={item.faiz ?? 0} onChange={(event) => updateRow(item.id, 'faiz', event.target.value)} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <button className="btn btn-primary" type="button" onClick={save} style={{ alignSelf: 'flex-start' }}>
                    <Save size={16} /> Değişiklikleri Kaydet
                </button>
            </section>
        </>
    );
};

const DestinationManagement = () => {
    const [rows, setRows] = useState([]);
    const [originalRows, setOriginalRows] = useState([]);
    const [lines, setLines] = useState([]);
    const [locations, setLocations] = useState([]);
    const [status, setStatus] = useState({ type: '', text: '' });
    const [loading, setLoading] = useState(true);

    const fetchData = async () => {
        setLoading(true);
        try {
            const [destRes, lineRes, locationRes] = await Promise.all([
                api.get('/management/destinasyon'),
                api.get('/management/line'),
                api.get('/locations'),
            ]);
            const destData = destRes.data.success ? (destRes.data.data || []) : [];
            setRows(destData);
            setOriginalRows(JSON.parse(JSON.stringify(destData)));
            if (lineRes.data.success) setLines(lineRes.data.data || []);
            if (locationRes.data.success) setLocations(locationRes.data.data || []);
        } catch {
            setStatus({ type: 'danger', text: 'Destinasyonlar alınamadı.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const updateRow = (index, key, value) => {
        setRows((prev) => prev.map((item, rowIndex) => rowIndex === index ? { ...item, [key]: value } : item));
    };

    const addRow = () => {
        const blankRow = {
            destinasyon: '',
            ulke: '',
            line_adi: '',
            aktarma_limani: '',
            transit_sure: '',
            free_time: '',
            is_new: true,
        };
        setRows((prev) => [blankRow, ...prev]);
        setOriginalRows((prev) => [{ ...blankRow }, ...prev]);
        setStatus({ type: '', text: '' });
    };

    const save = async () => {
        const changed = rows
            .map((row, index) => ({ row, original: originalRows[index] }))
            .filter(({ row, original }) => original && JSON.stringify(row) !== JSON.stringify(original))
            .map(({ row, original }) => ({
                id: original.id,
                old_destinasyon: original.destinasyon,
                old_ulke: original.ulke,
                destinasyon: row.destinasyon,
                ulke: row.ulke,
                line_adi: row.line_adi ?? '',
                aktarma_limani: row.aktarma_limani ?? '',
                transit_sure: row.transit_sure ? String(row.transit_sure) : '',
                free_time: row.free_time ? String(row.free_time) : '',
            }));

        const invalid = changed.find((row) => !String(row.destinasyon || '').trim() || !String(row.ulke || '').trim());
        if (invalid) {
            setStatus({ type: 'danger', text: 'Destinasyon ve ülke alanları zorunludur.' });
            return;
        }

        if (changed.length === 0) {
            setStatus({ type: 'warning', text: 'Değişiklik bulunamadı.' });
            return;
        }

        try {
            const res = await api.put('/management/destinasyon/bulk', { rows: changed });
            setStatus({ type: res.data.success ? 'success' : 'danger', text: res.data.message || 'İşlem tamamlandı.' });
            if (res.data.success) fetchData();
        } catch {
            setStatus({ type: 'danger', text: 'Kaydetme sırasında hata oluştu.' });
        }
    };

    const remove = async (row) => {
        if (!window.confirm(`${row.destinasyon} - ${row.ulke} destinasyonuna ait tüm kayıtlar silinsin mi?`)) return;
        try {
            const res = await api.post('/management/destinasyon/delete', {
                id: row.id,
                destinasyon: row.destinasyon,
                ulke: row.ulke,
            });
            setStatus({ type: res.data.success ? 'success' : 'danger', text: res.data.message || 'İşlem tamamlandı.' });
            if (res.data.success) fetchData();
        } catch {
            setStatus({ type: 'danger', text: 'Silme sırasında hata oluştu.' });
        }
    };

    return (
        <>
            <Message message={status} />
            <section className="glass" style={boxStyle}>
                {loading ? (
                    <p style={{ color: 'var(--text-secondary)' }}>Yükleniyor...</p>
                ) : (
                    <div className="table-container">
                        <table>
                            <thead>
                                <tr>
                                    <th>Destinasyon</th>
                                    <th>Ülke</th>
                                    <th>Line</th>
                                    <th>Aktarma Durumu</th>
                                    <th>Transit Süre</th>
                                    <th>Free Time</th>
                                    <th>İşlem</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row, index) => (
                                    <tr key={index}>
                                        <td><select className="input-field" value={locations.find(item => item.destinasyon === row.destinasyon && item.ulke === row.ulke)?.id || ''} onChange={(event) => {
                                            const location = locations.find(item => String(item.id) === event.target.value);
                                            if (location) {
                                                updateRow(index, 'destinasyon', location.destinasyon);
                                                updateRow(index, 'ulke', location.ulke);
                                            }
                                        }}><option value="">Seçiniz</option>{locations.map(item => <option key={item.id} value={item.id}>{item.destinasyon} — {item.ulke}</option>)}</select></td>
                                        <td><input className="input-field" value={row.ulke || ''} readOnly /></td>
                                        <td>
                                            <select className="input-field" value={row.line_adi || ''} onChange={(event) => updateRow(index, 'line_adi', event.target.value)}>
                                                <option value="">Seçiniz</option>
                                                {lines.map((line) => <option key={line.id} value={line.line_adi}>{line.line_adi}</option>)}
                                            </select>
                                        </td>
                                        <td>
                                            <select className="input-field" value={row.aktarma_limani || ''} onChange={(event) => updateRow(index, 'aktarma_limani', event.target.value)}>
                                                <option value="">Seçiniz</option>
                                                <option value="Direkt">Direkt</option>
                                                <option value="Aktarmalı">Aktarmalı</option>
                                            </select>
                                        </td>
                                        <td><input className="input-field" value={row.transit_sure || ''} onChange={(event) => updateRow(index, 'transit_sure', event.target.value)} /></td>
                                        <td><input className="input-field" type="text" value={row.free_time || ''} onChange={(event) => updateRow(index, 'free_time', event.target.value)} placeholder="Örn: 14 gün veya 7+3" /></td>
                                        <td>
                                            <button className="btn btn-danger" type="button" onClick={() => remove(row)} title="Sil" style={{ padding: '0.45rem' }}>
                                                <Trash2 size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <button className="btn btn-primary" type="button" onClick={save}>
                        <Save size={16} /> Değişiklikleri Kaydet
                    </button>
                    <button type="button" onClick={addRow} className="btn" style={{ background: 'var(--surface-hover)', color: 'var(--text-primary)' }}>
                        <Plus size={16} /> Yeni Destinasyon İçin Kayıt Ekle
                    </button>
                </div>
            </section>
        </>
    );
};

const Management = ({ type: forcedType }) => {
    const { user } = useContext(AuthContext);
    const { type: routeType } = useParams();
    const type = forcedType || routeType;
    const config = configs[type];
    const title = type === 'periods' ? 'Dönem Yönetimi' : type === 'destinations' ? 'Teklifler' : config?.title;
    const icon = type === 'periods' ? '📅' : type === 'destinations' ? '🌍' : config?.icon;

    if (!title) {
        return <div className="glass" style={boxStyle}>Sayfa bulunamadı.</div>;
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div className="glass" style={{ padding: '1.25rem 2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <Link to={user?.is_admin ? '/' : '/add'} className="btn" style={{ padding: '0.5rem', background: 'var(--surface-color)', border: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                        <ArrowLeft size={16} />
                    </Link>
                    <div>
                        <h1 style={{ fontSize: '1.75rem', fontWeight: 600 }}>{icon} {title}</h1>
               
                    </div>
                </div>
                <button className="btn" onClick={() => window.location.reload()} style={{ background: 'var(--surface-hover)', color: 'var(--text-primary)' }}>
                    <RefreshCw size={16} /> Yenile
                </button>
            </div>

            {type === 'periods' && <PeriodManagement />}
            {type === 'destinations' && <DestinationManagement />}
            {config && <CrudManagement config={config} />}
        </div>
    );
};

export default Management;
