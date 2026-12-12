/* Thin wrapper around the Tunnelite dashboard API.
   The token is sent both as a header and a query param: the websocket
   handshake can't carry custom headers, so the server accepts either. */

const TOKEN_KEY = 'tunnelite_token';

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
  const res = await fetch(path, {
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
    const res = await fetch('/__auth' + qs(token));
    if (!res.ok) return false;
    const data = await res.json();
    return !!data.ok;
  } catch {
    return false;
  }
}

export async function api(path, token, options = {}) {
  const res = await fetch(path + qs(token, path), {
    ...options,
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!res.ok) throw new ApiError(res.status);
  return res.status === 204 ? null : res.json();
}

export function dashboardSocketUrl(token) {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/__dashboard/ws${qs(token)}`;
}

function qs(token, path = '') {
  if (!token) return '';
  return `${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
}
