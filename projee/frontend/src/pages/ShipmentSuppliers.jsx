import React, { useEffect, useState } from 'react';
import { Briefcase, Edit3, Save, Trash2, X } from 'lucide-react';
import api from '../api/axios';

const ShipmentSuppliers = () => {
    const [rows, setRows] = useState([]);
    const [name, setName] = useState('');
    const [editingId, setEditingId] = useState(null);
    const [message, setMessage] = useState({ type: '', text: '' });

    const load = async () => {
        const response = await api.get('/shipment-suppliers');
        if (response.data.success) setRows(response.data.data || []);
    };
    useEffect(() => { load().catch(() => setMessage({ type: 'danger', text: 'Tedarikçiler alınamadı.' })); }, []);

    const save = async event => {
        event.preventDefault();
        try {
            const response = editingId
                ? await api.put(`/shipment-suppliers/${editingId}`, { tedarikci_adi: name })
                : await api.post('/shipment-suppliers', { tedarikci_adi: name });
            setMessage({ type: response.data.success ? 'success' : 'danger', text: response.data.message });
            if (response.data.success) { setName(''); setEditingId(null); await load(); }
        } catch (error) {
            setMessage({ type: 'danger', text: error.response?.data?.message || 'Kayıt işlemi başarısız.' });
        }
    };

    const remove = async row => {
        if (!window.confirm(`${row.tedarikci_adi} silinsin mi?`)) return;
        const response = await api.delete(`/shipment-suppliers/${row.id}`);
        setMessage({ type: response.data.success ? 'success' : 'danger', text: response.data.message });
        if (response.data.success) await load();
    };

    return <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div className="glass" style={{ padding: '1.5rem' }}><h1 style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}><Briefcase /> Tedarikçiler Listesi</h1><p style={{ color: 'var(--text-secondary)', marginTop: '0.35rem' }}>Gerçekleşen Sevkiyatlar sayfasında seçilecek tedarikçileri yönetin.</p></div>
        {message.text && <div style={{ padding: '0.8rem 1rem', borderRadius: '8px', background: message.type === 'success' ? 'rgba(16,185,129,.15)' : 'rgba(239,68,68,.15)' }}>{message.text}</div>}
        <form className="glass" onSubmit={save} style={{ padding: '1.5rem', display: 'grid', gridTemplateColumns: '1fr auto', gap: '1rem', alignItems: 'end' }}>
            <label>Tedarikçi Adı<input className="input-field" value={name} onChange={event => setName(event.target.value)} required /></label>
            <div style={{ display: 'flex', gap: '0.5rem' }}><button className="btn btn-primary"><Save size={16} /> {editingId ? 'Güncelle' : 'Ekle'}</button>{editingId && <button type="button" className="btn" onClick={() => { setEditingId(null); setName(''); }}><X size={16} /></button>}</div>
        </form>
        <div className="glass" style={{ padding: '1.5rem' }}><div className="table-container"><table><thead><tr><th>ID</th><th>Tedarikçi Adı</th><th>İşlem</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.id}</td><td style={{ fontWeight: 600 }}>{row.tedarikci_adi}</td><td><div style={{ display: 'flex', gap: '0.5rem' }}><button className="btn" onClick={() => { setEditingId(row.id); setName(row.tedarikci_adi); }}><Edit3 size={15} /></button><button className="btn btn-danger" onClick={() => remove(row)}><Trash2 size={15} /></button></div></td></tr>)}{!rows.length && <tr><td colSpan="3" style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>Tedarikçi bulunamadı.</td></tr>}</tbody></table></div></div>
    </div>;
};

export default ShipmentSuppliers;
