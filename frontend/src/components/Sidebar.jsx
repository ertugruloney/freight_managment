import React, { useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import { LayoutDashboard, LogOut, PlusCircle, Settings, Globe, Briefcase, Ship } from 'lucide-react';

const Sidebar = () => {
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    return (
        <div style={{
            width: '250px',
            background: 'var(--surface-color)',
            borderRight: '1px solid var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            padding: '1.5rem',
            height: '100vh',
            position: 'fixed'
        }}>
            <h2 style={{ marginBottom: '2rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--accent-color)' }}>
                🚢 Navlun
            </h2>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {user?.is_admin && (
                    <Link to="/" className="btn" style={{ justifyContent: 'flex-start', background: 'transparent', color: 'var(--text-primary)' }}>
                        <LayoutDashboard size={18} /> Dashboard
                    </Link>
                )}
                <Link to="/add" className="btn" style={{ justifyContent: 'flex-start', background: 'transparent', color: 'var(--text-primary)' }}>
                    <PlusCircle size={18} /> Teklif Girişi
                </Link>
                {user?.is_admin && (
                    <>
                        <Link to="/lines" className="btn" style={{ justifyContent: 'flex-start', background: 'transparent', color: 'var(--text-primary)' }}>
                            <Settings size={18} /> Line Yönetimi
                        </Link>
                        <Link to="/suppliers" className="btn" style={{ justifyContent: 'flex-start', background: 'transparent', color: 'var(--text-primary)' }}>
                            <Briefcase size={18} /> Tedarikçi Yönetimi
                        </Link>
                        <Link to="/destinations" className="btn" style={{ justifyContent: 'flex-start', background: 'transparent', color: 'var(--text-primary)' }}>
                            <Globe size={18} /> Teklifler
                        </Link>
                        <Link to="/locations" className="btn" style={{ justifyContent: 'flex-start', background: 'transparent', color: 'var(--text-primary)' }}>
                            <PlusCircle size={18} /> Destinasyonlar
                        </Link>
                        <Link to="/shipment-suppliers" className="btn" style={{ justifyContent: 'flex-start', background: 'transparent', color: 'var(--text-primary)' }}>
                            <Briefcase size={18} /> Tedarikçiler Listesi
                        </Link>
                        <Link to="/shipments" className="btn" style={{ justifyContent: 'flex-start', background: 'transparent', color: 'var(--text-primary)' }}>
                            <Ship size={18} /> Gerçekleşen Sevkiyatlar
                        </Link>
                    </>
                )}
            </div>

            <div style={{ marginTop: 'auto', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem' }}>
                <div style={{ marginBottom: '1rem', fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
                    {user?.tedarikci_adi}
                </div>
                <button onClick={handleLogout} className="btn btn-danger" style={{ width: '100%', justifyContent: 'flex-start' }}>
                    <LogOut size={18} /> Çıkış Yap
                </button>
            </div>
        </div>
    );
};

export default Sidebar;
