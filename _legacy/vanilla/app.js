/* Tunnelite dashboard front-end. Vanilla JS, no build step. */

const $ = (sel) => document.querySelector(sel);
const TOKEN_KEY = 'tunnelite_token';
const MAX_LOG = 500;          // keep the client-side log bounded
const RECONNECT_MS = 2000;

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  config: {},
  tunnels: [],
  requests: [],        // newest first
  selectedId: null,
  filter: '',
  errorsOnly: false,
  ws: null,
  reconnect: null,
};

/* ───────────────────────────────── bootstrap ───────────────────────────────── */

init();

async function init() {
  wireGate();
  // A server with no DASHBOARD_TOKEN set returns ok for an empty token.
  if (await checkAuth(state.token)) startApp();
  else showGate();
}

function setScreen(name) {
  document.body.dataset.screen = name;
}

async function checkAuth(token) {
  try {
    const res = await fetch('/__auth' + (token ? `?token=${encodeURIComponent(token)}` : ''));
    if (!res.ok) return false;
    const data = await res.json();
    return !!data.ok;
  } catch {
    return false;
  }
}

/* ─────────────────────────────────── gate ─────────────────────────────────── */

function wireGate() {
  const form = $('#gate-form');
  const input = $('#gate-token');
  const submit = $('#gate-submit');

  input.addEventListener('input', () => hideGateError());

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = input.value.trim();
    if (!token) return;

    submit.disabled = true;
    submit.textContent = 'Checking…';
    hideGateError();

    const ok = await checkAuth(token);

    submit.disabled = false;
    submit.textContent = 'Unlock';

    if (ok) {
      state.token = token;
      localStorage.setItem(TOKEN_KEY, token);
      input.value = '';
      startApp();
    } else {
      showGateError('That token was not accepted.');
      input.select();
    }
  });
}

function showGate(message) {
  teardownWs();
  setScreen('gate');
  if (message) showGateError(message);
  requestAnimationFrame(() => $('#gate-token').focus());
}

function showGateError(msg) {
  const el = $('#gate-error');
  el.textContent = msg;
  el.hidden = false;
}
function hideGateError() {
  $('#gate-error').hidden = true;
}

function lock() {
  state.token = '';
  localStorage.removeItem(TOKEN_KEY);
  state.tunnels = [];
  state.requests = [];
  state.selectedId = null;
  showGate();
}

/* ──────────────────────────────────── app ──────────────────────────────────── */

let wired = false;

async function startApp() {
  setScreen('app');
  $('#lock').hidden = !state.token;

  if (!wired) { wireControls(); wired = true; }

  try {
    state.config = await api('/__api/config');
    $('#base-domain').textContent = state.config.baseDomain || '';
    $('#start-cmd').textContent = startCommand();
  } catch { /* config is cosmetic */ }

  // Initial snapshot — the websocket sends one too, this is the fallback.
  try {
    const [tunnels, requests] = await Promise.all([
      api('/__api/tunnels'),
      api('/__api/requests'),
    ]);
    state.tunnels = tunnels;
    state.requests = requests.slice(0, MAX_LOG);
  } catch (err) {
    if (err && err.status === 401) return lock();
  }

  renderAll();
  connectWs();
  startAgoTicker();
}

function startCommand() {
  const d = state.config.baseDomain || '';
  // Local dev needs no --server flag; a real base domain does.
  if (!d || d.includes('localhost')) return 'node client.js --port 3000';
  const proto = state.config.protocol === 'https' ? 'wss' : 'ws';
  return `node client.js --server ${proto}://${d} --port 3000`;
}

function api(path, opts = {}) {
  const sep = path.includes('?') ? '&' : '?';
  const url = state.token ? `${path}${sep}token=${encodeURIComponent(state.token)}` : path;
  return fetch(url, {
    ...opts,
    headers: state.token ? { Authorization: `Bearer ${state.token}` } : {},
  }).then((r) => {
    if (!r.ok) {
      const err = new Error(`HTTP ${r.status}`);
      err.status = r.status;
      throw err;
    }
    return r.status === 204 ? null : r.json();
  });
}

function wireControls() {
  $('#lock').addEventListener('click', lock);

  $('#filter').addEventListener('input', (e) => {
    state.filter = e.target.value.trim().toLowerCase();
    renderRequests();
  });

  $('#errors-only').addEventListener('click', (e) => {
    state.errorsOnly = !state.errorsOnly;
    e.currentTarget.setAttribute('aria-pressed', String(state.errorsOnly));
    renderRequests();
  });

  $('#clear-log').addEventListener('click', async () => {
    try { await api('/__api/requests', { method: 'DELETE' }); }
    catch (err) { if (err && err.status === 401) return lock(); }
    state.requests = [];
    closeDetail();
    renderAll();
    toast('Request log cleared');
  });

  // One delegated listener for the whole table — rows re-render constantly.
  $('#req-rows').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (!tr) return;
    const r = state.requests.find((x) => x.id === tr.dataset.id);
    if (r) selectRequest(r);
  });

  $('#detail-close').addEventListener('click', closeDetail);
  $('#copy-curl').addEventListener('click', () => {
    const r = state.requests.find((x) => x.id === state.selectedId);
    if (r) copy(toCurl(r), 'cURL copied');
  });

  // Delegated copy buttons (tunnel URLs, start command).
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy], [data-copy-target]');
    if (!btn) return;
    const text = btn.dataset.copy || $(btn.dataset.copyTarget)?.textContent || '';
    if (text) copy(text, 'Copied to clipboard');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.selectedId) closeDetail();
    // "/" focuses the filter, like most inspectors.
    if (e.key === '/' && document.body.dataset.screen === 'app'
        && !/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      $('#filter').focus();
    }
  });
}

/* ───────────────────────────────── websocket ───────────────────────────────── */

function connectWs() {
  teardownWs();

  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const qs = state.token ? `?token=${encodeURIComponent(state.token)}` : '';
  const ws = new WebSocket(`${proto}://${location.host}/__dashboard/ws${qs}`);
  state.ws = ws;

  ws.onopen = () => setConn('live');
  ws.onerror = () => setConn('down');

  ws.onclose = () => {
    if (state.ws !== ws) return;          // superseded by a newer socket
    setConn('down');
    state.reconnect = setTimeout(connectWs, RECONNECT_MS);
  };

  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }

    switch (msg.type) {
      case 'tunnels':
        state.tunnels = msg.data || [];
        renderTunnels();
        renderStats();
        break;

      case 'backlog':
        state.requests = (msg.data || []).slice(0, MAX_LOG);
        renderRequests();
        renderStats();
        break;

      case 'request':
        upsertRequest(msg.data);
        renderRequests();
        renderStats();
        if (state.selectedId === msg.data.id) renderDetail(msg.data);
        break;

      case 'error':
        // Bad/expired token: stop the reconnect loop and ask for a new one.
        if (msg.fatal) { teardownWs(); lock(); showGateError(msg.message || 'Authentication failed.'); }
        break;
    }
  };
}

function teardownWs() {
  clearTimeout(state.reconnect);
  state.reconnect = null;
  if (state.ws) {
    const ws = state.ws;
    state.ws = null;
    ws.onopen = ws.onclose = ws.onerror = ws.onmessage = null;
    try { ws.close(); } catch {}
  }
}

function setConn(status) {
  const dot = $('#conn-dot');
  dot.className = 'dot ' + (status === 'live' ? 'on' : 'off');
  $('#conn-text').textContent = status === 'live' ? 'live' : 'reconnecting';
}

function upsertRequest(r) {
  if (!r || !r.id) return;
  const i = state.requests.findIndex((x) => x.id === r.id);
  if (i === -1) {
    state.requests.unshift(r);
    if (state.requests.length > MAX_LOG) state.requests.length = MAX_LOG;
  } else {
    state.requests[i] = r;
  }
}

/* ────────────────────────────────── render ────────────────────────────────── */

function renderAll() {
  renderStats();
  renderTunnels();
  renderRequests();
}

function renderStats() {
  const reqs = state.requests;
  const errors = reqs.filter((r) => r.error || (r.status && r.status >= 400)).length;
  const bytes = reqs.reduce((n, r) => n + (r.reqBytes || 0) + (r.resBytes || 0), 0);

  $('#stat-tunnels').textContent = state.tunnels.filter((t) => t.online).length;
  $('#stat-requests').textContent = reqs.length;
  $('#stat-errors').textContent = errors;
  $('#stat-bytes').textContent = fmtBytes(bytes);
}

function renderTunnels() {
  const list = $('#tunnel-list');
  $('#tunnel-count').textContent = state.tunnels.length;

  if (!state.tunnels.length) {
    list.innerHTML =
      `<p class="empty"><b>No active tunnels</b>Start the agent and it shows up here.</p>`;
    return;
  }

  list.innerHTML = state.tunnels.map((t) => {
    const host = String(t.url || '').replace(/^https?:\/\//, '');
    return `
    <div class="tunnel-card">
      <div class="tunnel-top">
        <a class="tunnel-url" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>
        <span class="pill ${t.online ? '' : 'off'}">${t.online ? 'online' : 'offline'}</span>
      </div>
      <div class="tunnel-target">→ ${esc(t.target)}${t.client ? ' · ' + esc(t.client) : ''}</div>
      <div class="tunnel-stats">
        <span><b>${t.requests ?? 0}</b> reqs</span>
        <span><b>${fmtBytes(t.bytesIn)}</b> in</span>
        <span><b>${fmtBytes(t.bytesOut)}</b> out</span>
        <span data-ago="${t.createdAt}">${ago(t.createdAt)}</span>
      </div>
      <div class="tunnel-card-foot">
        <button class="btn btn-ghost btn-sm" data-copy="${esc(t.url)}">Copy URL</button>
      </div>
    </div>`;
  }).join('');
}

function renderRequests() {
  const scroller = $('#req-scroll');
  const rows = $('#req-rows');
  const empty = $('#req-empty');
  const atTop = scroller.scrollTop <= 4;
  const keepScroll = scroller.scrollTop;

  const list = state.requests.filter(matchesFilter);

  empty.hidden = list.length > 0;
  empty.innerHTML = !state.requests.length
    ? '<b>Waiting for requests</b>Traffic through your tunnels appears here live.'
    : '<b>No matches</b>Nothing in the log matches this filter.';

  rows.innerHTML = list.map((r) => `
    <tr data-id="${esc(r.id)}" aria-selected="${r.id === state.selectedId}">
      <td>${statusCell(r)}</td>
      <td class="method">${esc(r.method)}</td>
      <td class="path" title="${esc(r.path)}">${esc(r.path)}</td>
      <td class="dim col-tunnel">${esc(r.subdomain)}</td>
      <td class="dim col-size num">${fmtBytes((r.reqBytes || 0) + (r.resBytes || 0))}</td>
      <td class="dim num">${r.durationMs != null ? r.durationMs + 'ms' : '—'}</td>
      <td class="dim num" title="${esc(new Date(r.startedAt).toLocaleString())}">${time(r.startedAt)}</td>
    </tr>`).join('');

  // Newest rows arrive at the top: don't yank the view out from under the user.
  scroller.scrollTop = atTop ? 0 : keepScroll;
}

function matchesFilter(r) {
  if (state.errorsOnly && !(r.error || (r.status && r.status >= 400))) return false;
  const f = state.filter;
  if (!f) return true;
  return (r.path || '').toLowerCase().includes(f)
    || (r.method || '').toLowerCase().includes(f)
    || String(r.status || '').includes(f)
    || (r.subdomain || '').toLowerCase().includes(f);
}

function statusCell(r) {
  if (r.error) return `<span class="status-code s-5" title="${esc(r.error)}">ERR</span>`;
  if (r.status == null) return `<span class="status-code s-pending">···</span>`;
  return `<span class="status-code s-${String(r.status)[0]}">${r.status}</span>`;
}

/* ─────────────────────────────── detail panel ─────────────────────────────── */

function selectRequest(r) {
  state.selectedId = r.id;
  $('#detail').hidden = false;
  renderDetail(r);
  renderRequests();
}

function closeDetail() {
  state.selectedId = null;
  $('#detail').hidden = true;
  renderRequests();
}

function renderDetail(r) {
  $('#detail-title').textContent = `${r.method} ${r.path}`;
  $('#detail-body').innerHTML = `
    <div class="detail-section">
      <h3>Summary</h3>
      <div class="kv">
        <span class="k">Status</span><span class="v">${r.status ?? 'pending'}</span>
        <span class="k">Tunnel</span><span class="v">${esc(r.subdomain)}</span>
        <span class="k">Duration</span><span class="v">${r.durationMs != null ? r.durationMs + ' ms' : '—'}</span>
        <span class="k">Req size</span><span class="v">${fmtBytes(r.reqBytes || 0)}</span>
        <span class="k">Res size</span><span class="v">${fmtBytes(r.resBytes || 0)}</span>
        <span class="k">Started</span><span class="v">${esc(new Date(r.startedAt).toLocaleString())}</span>
        ${r.error ? `<span class="k">Error</span><span class="v err">${esc(r.error)}</span>` : ''}
      </div>
    </div>
    <div class="detail-section">
      <h3>Request headers</h3>
      ${headersKv(r.reqHeaders)}
    </div>
    <div class="detail-section">
      <h3>Response headers</h3>
      ${headersKv(r.resHeaders)}
    </div>`;
}

function headersKv(h) {
  const entries = Object.entries(h || {});
  if (!entries.length) return '<p class="empty" style="padding:4px 0;text-align:left">—</p>';
  return '<div class="kv">' + entries.map(([k, v]) =>
    `<span class="k">${esc(k)}</span><span class="v">${esc(Array.isArray(v) ? v.join(', ') : v)}</span>`
  ).join('') + '</div>';
}

function toCurl(r) {
  const tunnel = state.tunnels.find((t) => t.subdomain === r.subdomain);
  const origin = tunnel ? tunnel.url
    : `${state.config.protocol || location.protocol.replace(':', '')}://${r.subdomain}.${state.config.baseDomain || location.host}`;

  const parts = [`curl -X ${r.method} '${origin}${r.path}'`];
  for (const [k, v] of Object.entries(r.reqHeaders || {})) {
    if (/^(host|content-length|connection|x-forwarded-\w+)$/i.test(k)) continue;
    const val = String(Array.isArray(v) ? v.join(', ') : v).replace(/'/g, `'\\''`);
    parts.push(`  -H '${k}: ${val}'`);
  }
  return parts.join(' \\\n');
}

/* ─────────────────────────────────── utils ─────────────────────────────────── */

let agoTimer = null;
function startAgoTicker() {
  clearInterval(agoTimer);
  agoTimer = setInterval(() => {
    document.querySelectorAll('[data-ago]').forEach((el) => {
      el.textContent = ago(Number(el.dataset.ago));
    });
  }, 10000);
}

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => { el.hidden = true; }, 200);
  }, 1600);
}

async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    // clipboard API needs a secure context; fall back to a hidden textarea
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(msg); }
    catch { toast('Copy failed — select it manually'); }
    ta.remove();
  }
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtBytes(n) {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), u.length - 1);
  return (n / Math.pow(1024, i)).toFixed(i ? 1 : 0) + ' ' + u[i];
}

function time(ts) {
  return new Date(ts).toLocaleTimeString([], { hour12: false });
}

function ago(ts) {
  if (!ts) return '';
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return Math.max(s, 0) + 's ago';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  return Math.floor(s / 86400) + 'd ago';
}
