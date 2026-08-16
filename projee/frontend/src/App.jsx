import React, { useContext } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthContext } from './context/AuthContext';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Add from './pages/Add';
import Management from './pages/Management';
import Shipments from './pages/Shipments';
import Locations from './pages/Locations';
import ShipmentSuppliers from './pages/ShipmentSuppliers';
import Layout from './components/Layout';

const ProtectedRoute = ({ children, adminOnly = false }) => {
    const { user } = useContext(AuthContext);
    if (!user) {
        return <Navigate to="/login" replace />;
    }
    if (adminOnly && !user.is_admin) {
        return <Navigate to="/add" replace />;
    }
    return children;
};

const App = () => {
    return (
        <Router>
            <Routes>
                <Route path="/login" element={<Login />} />
                <Route path="/" element={
                    <ProtectedRoute adminOnly>
                        <Layout>
                            <Dashboard />
                        </Layout>
                    </ProtectedRoute>
                } />
                <Route path="/add" element={
                    <ProtectedRoute>
                        <Layout>
                            <Add />
                        </Layout>
                    </ProtectedRoute>
                } />
                <Route path="/destinations" element={
                    <ProtectedRoute adminOnly>
                        <Layout>
                            <Management type="destinations" />
                        </Layout>
                    </ProtectedRoute>
                } />
                <Route path="/shipments" element={
                    <ProtectedRoute adminOnly>
                        <Layout>
                            <Shipments />
                        </Layout>
                    </ProtectedRoute>
                } />
                <Route path="/locations" element={
                    <ProtectedRoute adminOnly>
                        <Layout><Locations /></Layout>
                    </ProtectedRoute>
                } />
                <Route path="/shipment-suppliers" element={
                    <ProtectedRoute adminOnly>
                        <Layout><ShipmentSuppliers /></Layout>
                    </ProtectedRoute>
                } />
                <Route path="/periods" element={
                    <ProtectedRoute adminOnly>
                        <Navigate to="/" replace />
                    </ProtectedRoute>
                } />
                <Route path="/currencies" element={
                    <ProtectedRoute adminOnly>
                        <Navigate to="/" replace />
                    </ProtectedRoute>
                } />
                <Route path="/:type" element={
                    <ProtectedRoute adminOnly>
                        <Layout>
                            <Management />
                        </Layout>
                    </ProtectedRoute>
                } />
                <Route path="*" element={
                    <ProtectedRoute>
                        <Navigate to="/add" replace />
                    </ProtectedRoute>
                } />
            </Routes>
        </Router>
    );
};

export default App;
