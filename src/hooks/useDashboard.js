import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiError,
  api,
  checkAuth,
  clearToken,
  dashboardSocketUrl,
  fetchMe,
  loadToken,
  login as apiLogin,
  register as apiRegister,
  saveToken,
} from '../api.js';

const MAX_LOG = 500;      // keep the in-memory log bounded
const RECONNECT_MS = 2000;

/**
 * Owns everything that talks to the server: the token gate, the REST
 * snapshot and the live websocket feed.
 *
 * screen: 'boot' while the stored token is being checked, then 'gate' | 'app'.
 * conn:   'connecting' | 'live' | 'down'
 */
export function useDashboard() {
  const [screen, setScreen] = useState('boot');
  const [gateError, setGateError] = useState('');
  const [token, setToken] = useState(loadToken);
  const [account, setAccount] = useState({});
  const [config, setConfig] = useState({});
  const [tunnels, setTunnels] = useState([]);
  const [requests, setRequests] = useState([]);
  const [conn, setConn] = useState('connecting');

  const tokenRef = useRef(token);
  tokenRef.current = token;

  /* ---- auth ------------------------------------------------------------ */

  useEffect(() => {
    let alive = true;
    (async () => {
      const ok = await checkAuth(tokenRef.current);
      if (!alive) return;
      if (ok) {
        try {
          const me = await fetchMe(tokenRef.current);
          if (alive) setAccount(me);
        } catch {
          /* /__api/me is best-effort; the dashboard still works without it */
        }
        if (alive) setScreen('app');
      } else {
        setScreen('gate');
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  /** Shared success path for login + register: store JWT, remember account. */
  const enter = useCallback((result) => {
    saveToken(result.token);
    setToken(result.token);
    setAccount({ email: result.email, tunnelToken: result.tunnelToken });
    setGateError('');
    setScreen('app');
  }, []);

  const signIn = useCallback(
    async (email, password) => {
      try {
        enter(await apiLogin(email, password));
        return null;
      } catch (err) {
        return err?.message || 'Could not sign in.';
      }
    },
    [enter],
  );

  const signUp = useCallback(
    async (email, password) => {
      try {
        enter(await apiRegister(email, password));
        return null;
      } catch (err) {
        return err?.message || 'Could not create the account.';
      }
    },
    [enter],
  );

  const lock = useCallback((message = '') => {
    clearToken();
    setToken('');
    setAccount({});
    setTunnels([]);
    setRequests([]);
    setConn('connecting');
    setGateError(message);
    setScreen('gate');
  }, []);

  const dismissGateError = useCallback(() => setGateError(''), []);

  /* ---- initial snapshot ------------------------------------------------ */

  useEffect(() => {
    if (screen !== 'app') return;
    let alive = true;

    (async () => {
      try {
        const cfg = await api('/__api/config', token);
        if (alive) setConfig(cfg);
      } catch {
        /* config is cosmetic — a failure here shouldn't blank the dashboard */
      }
      try {
        const [t, r] = await Promise.all([
          api('/__api/tunnels', token),
          api('/__api/requests', token),
        ]);
        if (!alive) return;
        setTunnels(t);
        setRequests(r.slice(0, MAX_LOG));
      } catch (err) {
        if (alive && err instanceof ApiError && err.status === 401) lock();
      }
    })();

    return () => {
      alive = false;
    };
  }, [screen, token, lock]);

  /* ---- live feed ------------------------------------------------------- */

  useEffect(() => {
    if (screen !== 'app') return;

    let cancelled = false;
    let socket = null;
    let retry = null;

    const connect = () => {
      if (cancelled) return;
      socket = new WebSocket(dashboardSocketUrl(tokenRef.current));

      socket.onopen = () => setConn('live');
      socket.onerror = () => setConn('down');

      socket.onclose = () => {
        if (cancelled) return;
        setConn('down');
        retry = setTimeout(connect, RECONNECT_MS);
      };

      socket.onmessage = (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        switch (msg.type) {
          case 'tunnels':
            setTunnels(msg.data || []);
            break;
          case 'backlog':
            setRequests((msg.data || []).slice(0, MAX_LOG));
            break;
          case 'request':
            setRequests((prev) => upsert(prev, msg.data));
            break;
          case 'error':
            // Bad or expired token: stop retrying and ask for a new one.
            if (msg.fatal) {
              cancelled = true;
              socket?.close();
              lock(msg.message || 'Authentication failed.');
            }
            break;
          default:
            break;
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      clearTimeout(retry);
      if (socket) {
        socket.onclose = null;
        socket.close();
      }
    };
  }, [screen, token, lock]);

  /* ---- actions --------------------------------------------------------- */

  const clearLog = useCallback(async () => {
    try {
      await api('/__api/requests', tokenRef.current, { method: 'DELETE' });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return lock();
    }
    setRequests([]);
  }, [lock]);

  return {
    screen,
    gateError,
    dismissGateError,
    hasToken: Boolean(token),
    account,
    config,
    tunnels,
    requests,
    conn,
    signIn,
    signUp,
    lock,
    clearLog,
  };
}

function upsert(list, request) {
  if (!request?.id) return list;
  const i = list.findIndex((r) => r.id === request.id);
  if (i === -1) return [request, ...list].slice(0, MAX_LOG);
  const next = list.slice();
  next[i] = request;
  return next;
}
