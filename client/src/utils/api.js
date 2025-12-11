import axios from 'axios';

const api = axios.create({
  baseURL: 'http://127.0.0.1:5001',
  headers: {
    'Content-Type': 'application/json'
  }
});

// Interceptor to add token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers['x-auth-token'] = token;
    } else {
      console.warn('API Request made without token:', config.url);
    }
    return config;
  },
  (error) => Promise.reject(error)
);

export default api;
