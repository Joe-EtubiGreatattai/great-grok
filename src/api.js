/* Thin wrapper around the Tunnelite dashboard API.
   The token is sent both as a header and a query param: the websocket
   handshake can't carry custom headers, so the server accepts either. */

const TOKEN_KEY = 'tunnelite_token';

/* Where the backend lives. When the dashboard is served by the Tunnelite
   server itself (self-hosted) or via the local Vite proxy, that's same-origin
   (''). When it's hosted elsewhere — e.g. on Vercel — it must call the backend
   by its absolute URL. Override at build time with VITE_API_BASE. */
const API_BASE = (import.meta.env.VITE_API_BASE || inferBackend()).replace(/\/$/, '');

function inferBackend() {
  if (typeof location === 'undefined') return '';
  const h = location.hostname;
  if (h === 'localhost' || h === '127.0.0.1') return ''; // Vite dev proxy
  if (h === 'tun.techtree.lifestyle') return '';         // served by the backend
  return 'https://tun.techtree.lifestyle';               // hosted elsewhere (Vercel, …)
}

const url = (path) => API_BASE + path;

export const loadToken = () => localStorage.getItem(TOKEN_KEY) || '';
export const saveToken = (t) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class ApiError extends Error {
  constructor(status, message) {
    super(message || `HTTP ${status}`);
    this.status = status;
  }
}

/** POST JSON to an auth endpoint. Returns { token, email, tunnelToken }. */
async function postJson(path, body) {
  const res = await fetch(url(path), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error);
  return data;
}

export const register = (email, password) => postJson('/__api/auth/register', { email, password });
export const login = (email, password) => postJson('/__api/auth/login', { email, password });
export const fetchMe = (token) => api('/__api/me', token);

/** A server started without DASHBOARD_TOKEN answers ok for an empty token. */
export async function checkAuth(token) {
  try {
    const res = await fetch(url('/__auth') + qs(token));
    if (!res.ok) return false;
    const data = await res.json();
    return !!data.ok;
  } catch {
    return false;
  }
}

export async function api(path, token, options = {}) {
  const res = await fetch(url(path) + qs(token, path), {
    ...options,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new ApiError(res.status);
  return res.status === 204 ? null : res.json();
}

export function dashboardSocketUrl(token) {
  // Point the websocket at the backend host (API_BASE), falling back to the
  // current origin when the dashboard is served by the backend itself.
  const base = API_BASE || location.origin;
  const u = new URL(base);
  const proto = u.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${u.host}/__dashboard/ws${qs(token)}`;
}

function qs(token, path = '') {
  if (!token) return '';
  return `${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
}
