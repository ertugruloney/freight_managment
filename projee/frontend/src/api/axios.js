import axios from 'axios';

const api = axios.create({
    baseURL: import.meta.env.VITE_API_URL || '/api',
    headers: {
        'Content-Type': 'application/json'
    }
});

api.interceptors.request.use((config) => {
    if (config.url?.includes('/auth/login')) {
        return config;
    }

    const storedUser = localStorage.getItem('user');
    if (storedUser) {
        try {
            const user = JSON.parse(storedUser);
            config.headers['X-User-Id'] = user.id;
            config.headers['X-Supplier-Code'] = user.tedarikci_kodu;
            config.headers['X-Is-Admin'] = user.is_admin ? 'true' : 'false';
        } catch {
            localStorage.removeItem('user');
        }
    }
    return config;
});

export default api;
