import React from 'react';
import Sidebar from './Sidebar';

const Layout = ({ children }) => {
    return (
        <div style={{ display: 'flex', width: '100%', minHeight: '100vh' }}>
            <Sidebar />
            <div style={{ flex: 1, marginLeft: '250px', padding: '2rem', overflowY: 'auto' }}>
                <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
                    {children}
                </div>
            </div>
        </div>
    );
};

export default Layout;
