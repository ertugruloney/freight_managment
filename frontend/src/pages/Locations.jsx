import React, { useEffect, useState } from 'react';
import { Edit3, Globe, Save, Trash2, X } from 'lucide-react';
import api from '../api/axios';

const Locations = () => {
    const [rows, setRows] = useState([]);
    const [form, setForm] = useState({ destinasyon: '', ulke: '' });
    const [editingId, setEditingId] = useState(null);
    const [message, setMessage] = useState({ type: '', text: '' });

    const load = async () => {
        const response = await api.get('/locations');
        if (response.data.success) setRows(response.data.data || []);
    };

    useEffect(() => { load().catch(() => setMessage({ type: 'danger', text: 'Destinasyonlar alınamadı.' })); }, []);

    const save = async event => {
        event.preventDefault();
        try {
            const response = editingId ? await api.put(`/locations/${editingId}`, form) : await api.post('/locations', form);
            setMessage({ type: response.data.success ? 'success' : 'danger', text: response.data.message });
            if (response.data.success) { setEditingId(null); setForm({ destinasyon: '', ulke: '' }); await load(); }
        } catch (error) {
            setMessage({ type: 'danger', text: error.response?.data?.message || 'Kayıt işlemi başarısız.' });
        }
    };

    const remove = async row => {
        if (!window.confirm(`${row.destinasyon} - ${row.ulke} silinsin mi?`)) return;
        const response = await api.delete(`/locations/${row.id}`);
        setMessage({ type: response.data.success ? 'success' : 'danger', text: response.data.message });
        if (response.data.success) await load();
    };

    return <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
        <div className="glass" style={{ padding: '1.5rem' }}><h1 style={{ display: 'flex', gap: '0.6rem', alignItems: 'center' }}><Globe /> Destinasyonlar</h1><p style={{ color: 'var(--text-secondary)', marginTop: '0.35rem' }}>Tüm sayfalarda kullanılacak destinasyon ve ülke ana listesini yönetin.</p></div>
        {message.text && <div style={{ padding: '0.8rem 1rem', borderRadius: '8px', background: message.type === 'success' ? 'rgba(16,185,129,.15)' : 'rgba(239,68,68,.15)' }}>{message.text}</div>}
        <form className="glass" onSubmit={save} style={{ padding: '1.5rem', display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '1rem', alignItems: 'end' }}>
            <label>Destinasyon<input className="input-field" value={form.destinasyon} onChange={e => setForm(previous => ({ ...previous, destinasyon: e.target.value }))} required /></label>
            <label>Ülke<input className="input-field" value={form.ulke} onChange={e => setForm(previous => ({ ...previous, ulke: e.target.value }))} required /></label>
            <div style={{ display: 'flex', gap: '0.5rem' }}><button className="btn btn-primary"><Save size={16} /> {editingId ? 'Güncelle' : 'Ekle'}</button>{editingId && <button type="button" className="btn" onClick={() => { setEditingId(null); setForm({ destinasyon: '', ulke: '' }); }}><X size={16} /></button>}</div>
        </form>
        <div className="glass" style={{ padding: '1.5rem' }}><div className="table-container"><table><thead><tr><th>ID</th><th>Destinasyon</th><th>Ülke</th><th>İşlem</th></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td>{row.id}</td><td style={{ fontWeight: 600 }}>{row.destinasyon}</td><td>{row.ulke}</td><td><div style={{ display: 'flex', gap: '0.5rem' }}><button className="btn" onClick={() => { setEditingId(row.id); setForm({ destinasyon: row.destinasyon, ulke: row.ulke }); }}><Edit3 size={15} /></button><button className="btn btn-danger" onClick={() => remove(row)}><Trash2 size={15} /></button></div></td></tr>)}</tbody></table></div></div>
    </div>;
};

export default Locations;
