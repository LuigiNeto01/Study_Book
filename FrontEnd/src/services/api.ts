import axios, { AxiosError } from 'axios';

// Vite proxy: /api → http://localhost:8000
// See vite.config.ts proxy config
export const BASE_URL = '/api';

export const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT automatically from localStorage (where zustand persist stores it)
api.interceptors.request.use((config) => {
  try {
    const raw = localStorage.getItem('auth-storage');
    if (raw) {
      const parsed = JSON.parse(raw);
      const token: string | null = parsed?.state?.token ?? null;
      if (token) config.headers.Authorization = `Bearer ${token}`;
    }
  } catch { /* ignore */ }
  return config;
});

// Normalize errors: always throw { message, status }
api.interceptors.response.use(
  (res) => res,
  (err: AxiosError<{ detail: string | Array<{ msg: string }> }>) => {
    const detail = err.response?.data?.detail;
    let message = 'Ocorreu um erro inesperado.';
    if (typeof detail === 'string') message = detail;
    else if (Array.isArray(detail)) message = detail.map((d) => d.msg).join(', ');
    return Promise.reject({ message, status: err.response?.status });
  }
);
