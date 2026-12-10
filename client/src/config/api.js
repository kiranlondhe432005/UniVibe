const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/$/, '');
const rawSocketUrl = (import.meta.env.VITE_SOCKET_URL || '').trim().replace(/\/$/, '');

export const API_URL = rawApiUrl || '/api';

export const SOCKET_URL =
  rawSocketUrl ||
  (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5000');

export function resolveBackendUrl(path) {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (rawSocketUrl) {
    return `${rawSocketUrl}${normalized}`;
  }
  return normalized;
}
