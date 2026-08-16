import React, { useEffect, useMemo, useState } from 'react';
import { Download, Edit3, Save, Ship, Trash2, Upload, X } from 'lucide-react';
import api from '../api/axios';
import { SUPPORTED_CURRENCIES } from '../constants/currencies';

const currentYear = new Date().getFullYear();
const blankForm = (year = currentYear) => ({
    yil: year, hafta: 1, siparis_numarasi: '', fatura_numarasi: '', musteri_adi: '',
    tasima_yolu: 'Deniz Yolu', yuk_tipi: 'Full', teslim_sekli: '', destinasyon: '', ulke: '',
    tedarikci_kodu: '', tedarikci_adi: '', line_adi: '', konteyner_tipi: '40HC',
    konteyner_adedi: 1, birim_fiyat: '', para_birimi: 'USD', ic_nakliye_dahil: '', notlar: '',
});

const Shipments = () => {
    const [year, setYear] = useState(currentYear);
    const [records, setRecords] = useState([]);
    const [suppliers, setSuppliers] = useState([]);
    const [lines, setLines] = useState([]);
    const [destinations, setDestinations] = useState([]);
    const [form, setForm] = useState(blankForm());
    const [editingId, setEditingId] = useState(null);
    const [message, setMessage] = useState({ type: '', text: '' });
    const [selectedWeek, setSelectedWeek] = useState('Tümü');
    const [search, setSearch] = useState('');
    const [filterDestination, setFilterDestination] = useState('Tümü');
    const [filterSupplier, setFilterSupplier] = useState('Tümü');
    const [filterTransport, setFilterTransport] = useState('Tümü');
    const [filterShipmentType, setFilterShipmentType] = useState('Tümü');
    const [importing, setImporting] = useState(false);

    const loadRecords = async selectedYear => {
        const response = await api.get('/shipments', { params: { yil: selectedYear } });
        if (response.data.success) setRecords(response.data.data || []);
    };

    useEffect(() => {
        Promise.all([
            api.get('/shipment-suppliers'),
            api.get('/management/line'),
            api.get('/locations'),
        ]).then(([supplierRes, lineRes, destinationRes]) => {
            if (supplierRes.data.success) setSuppliers(supplierRes.data.data || []);
            if (lineRes.data.success) setLines(lineRes.data.data || []);
            if (destinationRes.data.success) setDestinations(destinationRes.data.data || []);
        }).catch(() => setMessage({ type: 'danger', text: 'Tanım verileri alınamadı.' }));
    }, []);

    useEffect(() => {
        loadRecords(year).catch(() => setMessage({ type: 'danger', text: 'Sevkiyat kayıtları alınamadı.' }));
        setForm(previous => ({ ...previous, yil: year }));
    }, [year]);

    const weeks = useMemo(() => Array.from({ length: 52 }, (_, index) => {
        const week = index + 1;
        const weekRecords = records.filter(record => Number(record.hafta) === week);
        return {
            week,
            shipmentCount: weekRecords.length,
            containerCount: weekRecords.reduce((sum, record) => sum + Number(record.konteyner_adedi || 0), 0),
        };
    }), [records]);

    const totalContainers = records.reduce((sum, record) => sum + Number(record.konteyner_adedi || 0), 0);
    const filledWeeks = weeks.filter(item => item.shipmentCount > 0).length;

    const filteredRecords = useMemo(() => records.filter(record => {
        const normalizedSearch = search.trim().toLocaleLowerCase('tr-TR');
        const matchesSearch = !normalizedSearch || [record.siparis_numarasi, record.fatura_numarasi, record.musteri_adi]
            .some(value => String(value || '').toLocaleLowerCase('tr-TR').includes(normalizedSearch));
        return (selectedWeek === 'Tümü' || Number(record.hafta) === Number(selectedWeek))
            && (filterDestination === 'Tümü' || `${record.destinasyon}|${record.ulke}` === filterDestination)
            && (filterSupplier === 'Tümü' || record.tedarikci_adi === filterSupplier)
            && (filterTransport === 'Tümü' || record.tasima_yolu === filterTransport)
            && (filterShipmentType === 'Tümü' || record.konteyner_tipi === filterShipmentType)
            && matchesSearch;
    }), [records, selectedWeek, search, filterDestination, filterSupplier, filterTransport, filterShipmentType]);

    const clearFilters = () => {
        setSelectedWeek('Tümü'); setSearch(''); setFilterDestination('Tümü');
        setFilterSupplier('Tümü'); setFilterTransport('Tümü'); setFilterShipmentType('Tümü');
    };

    const excelColumns = [
        ['Yıl', 'yil'], ['Hafta', 'hafta'], ['Sipariş Numarası', 'siparis_numarasi'],
        ['Fatura Numarası', 'fatura_numarasi'], ['Müşteri Adı', 'musteri_adi'],
        ['Taşıma Yolu', 'tasima_yolu'], ['Yük Tipi', 'yuk_tipi'], ['Teslim Şekli', 'teslim_sekli'],
        ['Destinasyon', 'destinasyon'], ['Ülke', 'ulke'], ['Tedarikçi', 'tedarikci_adi'],
        ['Line', 'line_adi'], ['Sevkiyat Tipi', 'konteyner_tipi'], ['Sevkiyat Adedi', 'konteyner_adedi'],
        ['Navlun Fiyatı', 'birim_fiyat'], ['Para Birimi', 'para_birimi'],
        ['İç Nakliye', 'ic_nakliye_dahil'], ['Notlar', 'notlar'],
    ];

    const downloadTemplate = async () => {
        const { default: ExcelJS } = await import('exceljs');
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Gerçekleşen Sevkiyatlar');
        sheet.addRow(excelColumns.map(([header]) => header));
        sheet.addRow([year, 1, 'SIP-001', 'FAT-001', 'Örnek Müşteri', 'Deniz Yolu', 'Full', 'FOB', 'BIZERTE', 'TUNUSIA', 'Örnek Tedarikçi', 'MSC', '40HC', 1, 1000, 'USD', 'Dahil', 'Örnek satırı silerek kendi kayıtlarınızı girin']);
        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
        sheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };
        sheet.columns.forEach((column, index) => {
            column.width = [10, 9, 20, 20, 24, 16, 14, 14, 22, 18, 24, 16, 18, 16, 16, 14, 16, 40][index];
        });
        sheet.views = [{ state: 'frozen', ySplit: 1 }];
        sheet.autoFilter = { from: 'A1', to: 'R1' };
        const buffer = await workbook.xlsx.writeBuffer();
        const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
        const anchor = document.createElement('a');
        anchor.href = url; anchor.download = `gerceklesen_sevkiyatlar_${year}_sablon.xlsx`; anchor.click();
        URL.revokeObjectURL(url);
    };

    const importExcel = async event => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        setImporting(true);
        try {
            const { default: ExcelJS } = await import('exceljs');
            const workbook = new ExcelJS.Workbook();
            await workbook.xlsx.load(await file.arrayBuffer());
            const sheet = workbook.worksheets[0];
            if (!sheet) throw new Error('Excel dosyasında çalışma sayfası bulunamadı.');
            const headers = {};
            sheet.getRow(1).eachCell((cell, columnNumber) => { headers[String(cell.value || '').trim()] = columnNumber; });
            const missingHeaders = excelColumns.map(([header]) => header).filter(header => !headers[header]);
            if (missingHeaders.length) throw new Error(`Eksik sütunlar: ${missingHeaders.join(', ')}`);
            const rows = [];
            sheet.eachRow((row, rowNumber) => {
                if (rowNumber === 1) return;
                const item = {};
                excelColumns.forEach(([header, field]) => { item[field] = row.getCell(headers[header]).value ?? ''; });
                if (Object.values(item).some(value => String(value ?? '').trim() !== '')) rows.push(item);
            });
            const response = await api.post('/shipments/bulk-import', { rows });
            setMessage({ type: 'success', text: response.data.message });
            await loadRecords(year);
        } catch (error) {
            const details = error.response?.data?.data?.errors;
            setMessage({ type: 'danger', text: details?.length ? `${error.response.data.message}: ${details.slice(0, 5).join(' | ')}` : (error.response?.data?.message || error.message || 'Excel aktarılamadı.') });
        } finally {
            setImporting(false);
        }
    };

    const change = (field, value) => setForm(previous => ({ ...previous, [field]: value }));

    const selectDestination = id => {
        const destination = destinations.find(item => String(item.id) === id);
        setForm(previous => ({
            ...previous,
            destinasyon: destination?.destinasyon || '',
            ulke: destination?.ulke || '',
            line_adi: previous.line_adi,
        }));
    };

    const selectSupplier = code => {
        const supplier = suppliers.find(item => String(item.id) === code);
        setForm(previous => ({ ...previous, tedarikci_kodu: code, tedarikci_adi: supplier?.tedarikci_adi || '' }));
    };

    const save = async event => {
        event.preventDefault();
        try {
            const response = editingId
                ? await api.put(`/shipments/${editingId}`, form)
                : await api.post('/shipments', form);
            setMessage({ type: response.data.success ? 'success' : 'danger', text: response.data.message });
            if (response.data.success) {
                setEditingId(null);
                setForm(blankForm(year));
                await loadRecords(year);
            }
        } catch (error) {
            setMessage({ type: 'danger', text: error.response?.data?.message || 'Sevkiyat kaydedilemedi.' });
        }
    };

    const edit = record => {
        setEditingId(record.id);
        setForm({ ...blankForm(year), ...record, birim_fiyat: record.birim_fiyat ?? '' });
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const remove = async record => {
        if (!window.confirm(`${record.destinasyon} sevkiyatı silinsin mi?`)) return;
        const response = await api.delete(`/shipments/${record.id}`);
        setMessage({ type: response.data.success ? 'success' : 'danger', text: response.data.message });
        if (response.data.success) await loadRecords(year);
    };

    return <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div className="glass" style={{ padding: '1.5rem' }}>
            <h1 style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}><Ship /> Gerçekleşen Sevkiyatlar</h1>
            <p style={{ color: 'var(--text-secondary)', marginTop: '0.35rem' }}>Yılın 52 haftasında tamamlanan sevkiyatları kaydedin ve takip edin.</p>
        </div>

        {message.text && <div style={{ padding: '0.9rem 1rem', borderRadius: '8px', background: message.type === 'success' ? 'rgba(16,185,129,.15)' : 'rgba(239,68,68,.15)', color: message.type === 'success' ? '#34d399' : '#f87171' }}>{message.text}</div>}

        <form className="glass" onSubmit={save} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h3>{editingId ? 'Sevkiyatı Düzenle' : 'Yeni Sevkiyat Ekle'}</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '1rem' }}>
                <label>Yıl<input className="input-field" type="number" value={form.yil} onChange={e => change('yil', e.target.value)} required /></label>
                <label>Hafta (1-52)<input className="input-field" type="number" min="1" max="52" value={form.hafta} onChange={e => change('hafta', e.target.value)} required /></label>
                <label>Sipariş Numarası<input className="input-field" value={form.siparis_numarasi || ''} onChange={e => change('siparis_numarasi', e.target.value)} placeholder="Sipariş no" /></label>
                <label>Fatura Numarası<input className="input-field" value={form.fatura_numarasi || ''} onChange={e => change('fatura_numarasi', e.target.value)} placeholder="Fatura no" /></label>
                <label>Müşteri Adı<input className="input-field" value={form.musteri_adi || ''} onChange={e => change('musteri_adi', e.target.value)} placeholder="Müşteri adı" /></label>
                <label>Taşıma Yolu<select className="input-field" value={form.tasima_yolu || 'Deniz Yolu'} onChange={e => change('tasima_yolu', e.target.value)}><option>Deniz Yolu</option><option>Kara Yolu</option></select></label>
                <label>Yük Tipi<select className="input-field" value={form.yuk_tipi || 'Full'} onChange={e => change('yuk_tipi', e.target.value)}><option>Full</option><option>Parsiyel</option></select></label>
                <label>Teslim Şekli<select className="input-field" value={form.teslim_sekli || ''} onChange={e => change('teslim_sekli', e.target.value)}><option value="">Seçiniz</option>{['EXW', 'FAS', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DPU', 'DAP', 'DDP'].map(item => <option key={item} value={item}>{item}</option>)}</select></label>
                <label>Destinasyon<select className="input-field" value={destinations.find(item => item.destinasyon === form.destinasyon && item.ulke === form.ulke)?.id || ''} onChange={e => selectDestination(e.target.value)} required><option value="">Seçiniz</option>{destinations.map(item => <option key={item.id} value={item.id}>{item.destinasyon} — {item.ulke}</option>)}</select></label>
                <label>Ülke<input className="input-field" value={form.ulke || ''} onChange={e => change('ulke', e.target.value)} /></label>
                <label>Tedarikçi<select className="input-field" value={form.tedarikci_kodu || ''} onChange={e => selectSupplier(e.target.value)}><option value="">Seçiniz</option>{suppliers.map(item => <option key={item.id} value={item.id}>{item.tedarikci_adi}</option>)}</select></label>
                <label>Line<select className="input-field" value={form.line_adi || ''} onChange={e => change('line_adi', e.target.value)}><option value="">Seçiniz</option>{lines.map(item => <option key={item.id} value={item.line_adi}>{item.line_adi}</option>)}</select></label>
                <label>Sevkiyat Tipi<select className="input-field" value={form.konteyner_tipi} onChange={e => change('konteyner_tipi', e.target.value)}><option>20DC</option><option>40HC</option><option>Minivan</option><option>Havayolu</option><option>Tır</option></select></label>
                <label>Sevkiyat Adedi<input className="input-field" type="number" min="1" value={form.konteyner_adedi} onChange={e => change('konteyner_adedi', e.target.value)} /></label>
                <label>Navlun Fiyatı<input className="input-field" type="number" min="0" step="0.01" value={form.birim_fiyat} onChange={e => change('birim_fiyat', e.target.value)} /></label>
                <label>Para Birimi<select className="input-field" value={form.para_birimi} onChange={e => change('para_birimi', e.target.value)}>{SUPPORTED_CURRENCIES.map(item => <option key={item}>{item}</option>)}</select></label>
                <label>İç Nakliye<select className="input-field" value={form.ic_nakliye_dahil || ''} onChange={e => change('ic_nakliye_dahil', e.target.value)}><option value="">Seçiniz</option><option>Dahil</option><option>Dahil Değil</option></select></label>
            </div>
            <label>Notlar<textarea className="input-field" rows="2" value={form.notlar || ''} onChange={e => change('notlar', e.target.value)} /></label>
            <div style={{ display: 'flex', gap: '0.75rem' }}><button className="btn btn-primary" type="submit"><Save size={16} /> {editingId ? 'Güncelle' : 'Kaydet'}</button>{editingId && <button className="btn" type="button" onClick={() => { setEditingId(null); setForm(blankForm(year)); }}><X size={16} /> Vazgeç</button>}</div>
        </form>

        <div className="glass" style={{ padding: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div><h3>Toplu Excel Girişi</h3><p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.25rem' }}>Şablonu indirin, satırları doldurun ve aynı sütun başlıklarını değiştirmeden yükleyin.</p></div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn" onClick={downloadTemplate}><Download size={16} /> Excel Şablonu İndir</button>
                <label className="btn btn-primary" style={{ cursor: importing ? 'wait' : 'pointer' }}><Upload size={16} /> {importing ? 'Aktarılıyor...' : 'Excel’den Toplu Aktar'}<input type="file" accept=".xlsx" onChange={importExcel} disabled={importing} style={{ display: 'none' }} /></label>
            </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: '1rem' }}>
            <div className="glass" style={{ padding: '1.25rem' }}><small style={{ color: 'var(--text-secondary)' }}>Toplam Sevkiyat</small><div style={{ fontSize: '1.8rem', fontWeight: 700 }}>{records.length}</div></div>
            <div className="glass" style={{ padding: '1.25rem' }}><small style={{ color: 'var(--text-secondary)' }}>Toplam Sevkiyat Adedi</small><div style={{ fontSize: '1.8rem', fontWeight: 700 }}>{totalContainers}</div></div>
            <div className="glass" style={{ padding: '1.25rem' }}><small style={{ color: 'var(--text-secondary)' }}>Sevkiyat Yapılan Hafta</small><div style={{ fontSize: '1.8rem', fontWeight: 700 }}>{filledWeeks} / 52</div></div>
            <div className="glass" style={{ padding: '1.25rem' }}><small style={{ color: 'var(--text-secondary)' }}>Görüntülenen Yıl</small><input className="input-field" type="number" value={year} onChange={e => setYear(Number(e.target.value))} /></div>
        </div>

        <div className="glass" style={{ padding: '1.5rem' }}><h3 style={{ marginBottom: '0.25rem' }}>52 Haftalık Özet</h3><p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem', marginBottom: '1rem' }}>Bir haftaya tıklayarak o haftanın sevkiyatlarını görüntüleyin.</p><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(90px,1fr))', gap: '0.5rem' }}>{weeks.map(item => <button type="button" onClick={() => setSelectedWeek(item.week)} key={item.week} style={{ padding: '0.7rem', textAlign: 'left', color: 'var(--text-primary)', cursor: 'pointer', border: Number(selectedWeek) === item.week ? '2px solid var(--accent-color)' : '1px solid var(--border-color)', borderRadius: '7px', background: item.shipmentCount ? 'rgba(59,130,246,.15)' : 'var(--surface-color)' }}><strong>{item.week}. Hafta</strong><div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{item.shipmentCount} sevkiyat</div><div style={{ fontSize: '0.75rem' }}>{item.containerCount} adet</div></button>)}</div></div>

        <div className="glass" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}><h3>Sevkiyat Filtreleri</h3><button type="button" className="btn" onClick={clearFilters}><X size={15} /> Temizle</button></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: '1rem' }}>
                <label>Hafta<select className="input-field" value={selectedWeek} onChange={event => setSelectedWeek(event.target.value)}><option>Tümü</option>{weeks.map(item => <option key={item.week} value={item.week}>{item.week}. Hafta ({item.shipmentCount})</option>)}</select></label>
                <label>Sipariş / Fatura / Müşteri<input className="input-field" value={search} onChange={event => setSearch(event.target.value)} placeholder="Arama..." /></label>
                <label>Destinasyon<select className="input-field" value={filterDestination} onChange={event => setFilterDestination(event.target.value)}><option>Tümü</option>{destinations.map(item => <option key={item.id} value={`${item.destinasyon}|${item.ulke}`}>{item.destinasyon} — {item.ulke}</option>)}</select></label>
                <label>Tedarikçi<select className="input-field" value={filterSupplier} onChange={event => setFilterSupplier(event.target.value)}><option>Tümü</option>{suppliers.map(item => <option key={item.id} value={item.tedarikci_adi}>{item.tedarikci_adi}</option>)}</select></label>
                <label>Taşıma Yolu<select className="input-field" value={filterTransport} onChange={event => setFilterTransport(event.target.value)}><option>Tümü</option><option>Deniz Yolu</option><option>Kara Yolu</option></select></label>
                <label>Sevkiyat Tipi<select className="input-field" value={filterShipmentType} onChange={event => setFilterShipmentType(event.target.value)}><option>Tümü</option><option>20DC</option><option>40HC</option><option>Minivan</option><option>Havayolu</option><option>Tır</option></select></label>
            </div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>{filteredRecords.length} / {records.length} sevkiyat gösteriliyor.</div>
        </div>

        <div className="glass" style={{ padding: '1.5rem' }}><h3 style={{ marginBottom: '1rem' }}>{selectedWeek === 'Tümü' ? 'Sevkiyat Kayıtları' : `${selectedWeek}. Hafta Sevkiyatları`}</h3><div className="table-container"><table><thead><tr><th>Hafta</th><th>Sipariş No</th><th>Fatura No</th><th>Müşteri</th><th>Taşıma / Yük</th><th>Teslim Şekli</th><th>Destinasyon</th><th>Tedarikçi</th><th>Line</th><th>Sevkiyat Tipi / Adet</th><th>Navlun Fiyatı</th><th>İç Nakliye</th><th>Not</th><th>İşlem</th></tr></thead><tbody>{filteredRecords.map(record => <tr key={record.id}><td>{record.hafta}</td><td>{record.siparis_numarasi || '-'}</td><td>{record.fatura_numarasi || '-'}</td><td>{record.musteri_adi || '-'}</td><td>{record.tasima_yolu || '-'}<br /><small>{record.yuk_tipi || '-'}</small></td><td>{record.teslim_sekli || '-'}</td><td><strong>{record.destinasyon}</strong><br /><small>{record.ulke}</small></td><td>{record.tedarikci_adi || '-'}</td><td>{record.line_adi || '-'}</td><td>{record.konteyner_tipi || '-'} / {record.konteyner_adedi}</td><td>{record.birim_fiyat != null ? `${record.birim_fiyat.toLocaleString()} ${record.para_birimi || ''}` : '-'}</td><td>{record.ic_nakliye_dahil || '-'}</td><td>{record.notlar || '-'}</td><td><div style={{ display: 'flex', gap: '0.4rem' }}><button className="btn" type="button" onClick={() => edit(record)}><Edit3 size={15} /></button><button className="btn btn-danger" type="button" onClick={() => remove(record)}><Trash2 size={15} /></button></div></td></tr>)}{!filteredRecords.length && <tr><td colSpan="14" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>Filtrelere uygun sevkiyat bulunamadı.</td></tr>}</tbody></table></div></div>
    </div>;
};

export default Shipments;
