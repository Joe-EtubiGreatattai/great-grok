/* Tunnelite dashboard front-end. Pure vanilla JS, no build step. */

const $ = (sel) => document.querySelector(sel);
const TOKEN_KEY = 'tunnelite_token';

const state = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  tunnels: [],
  requests: [],        // newest first
  selectedId: null,
  filter: '',
  ws: null,
};

/* ----------------------------------------------------------------- bootstrap */

init();

async function init() {
  // If the server needs no token, /__auth returns ok with no token.
  const ok = await checkAuth(state.token);
  if (ok) {
    showApp();
  } else {
    showGate();
  }
}

async function checkAuth(token) {
  try {
    const res = await fetch('/__auth' + (token ? `?token=${encodeURIComponent(token)}` : ''));
    const data = await res.json();
    return !!data.ok;
  } catch {
    return false;
  }
}

/* --------------------------------------------------------------------- gate */

function showGate() {
  $('#gate').classList.remove('hidden');
  $('#app').classList.add('hidden');
  $('#gate-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = $('#gate-token').value.trim();
    const ok = await checkAuth(token);
    if (ok) {
      state.token = token;
      localStorage.setItem(TOKEN_KEY, token);
      showApp();
    } else {
      $('#gate-error').classList.remove('hidden');
    }
  }, { once: false });
}

/* ---------------------------------------------------------------------- app */

async function showApp() {
  $('#gate').classList.add('hidden');
  $('#app').classList.remove('hidden');

  // config (base domain, protocol)
  try {
    const cfg = await api('/__api/config');
    $('#base-domain').textContent = cfg.baseDomain;
  } catch {}

  // initial data (the WS also sends a snapshot, this is a fallback)
  try {
    state.tunnels = await api('/__api/tunnels');
    state.requests = await api('/__api/requests');
    renderTunnels();
    renderRequests();
  } catch {}

  wireControls();
  connectWs();
}

function api(path) {
  const sep = path.includes('?') ? '&' : '?';
  const url = state.token ? `${path}${sep}token=${encodeURIComponent(state.token)}` : path;
  return fetch(url, { headers: state.token ? { Authorization: `Bearer ${state.token}` } : {} })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); });
}

function wireControls() {
  $('#filter').addEventListener('input', (e) => { state.filter = e.target.value.toLowerCase(); renderRequests(); });
  $('#clear-log').addEventListener('click', async () => {
    try {
      await fetch('/__api/requests' + (state.token ? `?token=${encodeURIComponent(state.token)}` : ''), { method: 'DELETE' });
    } catch {}
    state.requests = [];
    state.selectedId = null;
    renderRequests();
    closeDetail();
  });
  $('#detail-close').addEventListener('click', closeDetail);
}

/* ------------------------------------------------------------- websocket live */

function connectWs() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const url = `${proto}://${location.host}/__dashboard/ws${state.token ? `?token=${encodeURIComponent(state.token)}` : ''}`;
  const ws = new WebSocket(url);
  state.ws = ws;

  ws.onopen = () => setConn(true);
  ws.onclose = () => { setConn(false); setTimeout(connectWs, 2000); };
  ws.onerror = () => setConn(false);

  ws.onmessage = (ev) => {
    let msg;
    try { msg = JSON.parse(ev.data); } catch { return; }

    if (msg.type === 'tunnels') {
      state.tunnels = msg.data;
      renderTunnels();
    } else if (msg.type === 'backlog') {
      state.requests = msg.data;
      renderRequests();
    } else if (msg.type === 'request') {
      upsertRequest(msg.data);
      renderRequests();
      if (state.selectedId === msg.data.id) renderDetail(msg.data);
    }
  };
}

function setConn(on) {
  $('#conn-dot').className = 'dot ' + (on ? 'dot-on' : 'dot-off');
  $('#conn-text').textContent = on ? 'live' : 'reconnecting…';
}

function upsertRequest(r) {
  const i = state.requests.findIndex((x) => x.id === r.id);
  if (i === -1) state.requests.unshift(r);
  else state.requests[i] = r;
}

/* -------------------------------------------------------------- render tunnels */

function renderTunnels() {
  const list = $('#tunnel-list');
  $('#tunnel-count').textContent = state.tunnels.length;

  if (!state.tunnels.length) {
    list.innerHTML = `<p class="empty">No active tunnels.<br><span class="muted small">Run the agent to create one.</span></p>`;
    return;
  }

  list.innerHTML = state.tunnels.map((t) => `
    <div class="tunnel-card">
      <div class="tunnel-top">
        <a class="tunnel-url" href="${esc(t.url)}" target="_blank" rel="noopener">${esc(t.url.replace(/^https?:\/\//, ''))}</a>
        <span class="status-pill ${t.online ? '' : 'off'}">${t.online ? 'online' : 'offline'}</span>
      </div>
      <div class="tunnel-target">→ ${esc(t.target)} · ${esc(t.client || '')}</div>
      <div class="tunnel-stats">
        <span><b>${t.requests}</b> reqs</span>
        <span><b>${fmtBytes(t.bytesIn)}</b> in</span>
        <span><b>${fmtBytes(t.bytesOut)}</b> out</span>
        <span class="muted">${ago(t.createdAt)}</span>
      </div>
      <div><button class="copy-btn" data-url="${esc(t.url)}">Copy URL</button></div>
    </div>`).join('');

  list.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigator.clipboard?.writeText(btn.dataset.url);
      const old = btn.textContent; btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = old; }, 1200);
    });
  });
}

/* ------------------------------------------------------------ render requests */

function renderRequests() {
  const rows = $('#req-rows');
  const empty = $('#req-empty');
  const f = state.filter;
  const list = state.requests.filter((r) =>
    !f ||
    (r.path || '').toLowerCase().includes(f) ||
    (r.method || '').toLowerCase().includes(f) ||
    String(r.status || '').includes(f) ||
    (r.subdomain || '').toLowerCase().includes(f)
  );

  empty.classList.toggle('hidden', list.length > 0);
  empty.textContent = state.requests.length ? 'No requests match your filter.' : 'Waiting for requests…';

  rows.innerHTML = list.map((r) => `
    <tr data-id="${r.id}" class="${r.id === state.selectedId ? 'active' : ''}">
      <td>${statusCell(r.status)}</td>
      <td class="method">${esc(r.method)}</td>
      <td class="path" title="${esc(r.path)}">${esc(r.path)}</td>
      <td class="dim">${esc(r.subdomain)}</td>
      <td class="dim">${fmtBytes((r.reqBytes || 0) + (r.resBytes || 0))}</td>
      <td class="dim">${r.durationMs != null ? r.durationMs + 'ms' : '—'}</td>
      <td class="dim">${time(r.startedAt)}</td>
    </tr>`).join('');

  rows.querySelectorAll('tr').forEach((tr) => {
    tr.addEventListener('click', () => {
      const r = state.requests.find((x) => x.id === tr.dataset.id);
      if (r) selectRequest(r);
    });
  });
}

function statusCell(status) {
  if (status == null) return `<span class="status-code s-pending">···</span>`;
  const cls = 's-' + String(status)[0];
  return `<span class="status-code ${cls}">${status}</span>`;
}

/* ---------------------------------------------------------------- detail panel */

function selectRequest(r) {
  state.selectedId = r.id;
  renderRequests();
  $('#detail').classList.remove('hidden');
  renderDetail(r);
}
function closeDetail() {
  state.selectedId = null;
  $('#detail').classList.add('hidden');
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
        <span class="k">Started</span><span class="v">${new Date(r.startedAt).toLocaleString()}</span>
        ${r.error ? `<span class="k">Error</span><span class="v">${esc(r.error)}</span>` : ''}
      </div>
    </div>
    <div class="detail-section">
      <h3>Request headers</h3>
      ${headersKv(r.reqHeaders)}
    </div>
    <div class="detail-section">
      <h3>Response headers</h3>
      ${r.resHeaders ? headersKv(r.resHeaders) : '<p class="muted small">—</p>'}
    </div>`;
}

function headersKv(h) {
  if (!h || !Object.keys(h).length) return '<p class="muted small">—</p>';
  return '<div class="kv">' + Object.entries(h).map(([k, v]) =>
    `<span class="k">${esc(k)}</span><span class="v">${esc(Array.isArray(v) ? v.join(', ') : v)}</span>`
  ).join('') + '</div>';
}

/* --------------------------------------------------------------------- utils */

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function fmtBytes(n) {
  if (!n) return '0 B';
  const u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), u.length - 1);
  return (n / Math.pow(1024, i)).toFixed(i ? 1 : 0) + ' ' + u[i];
}
function time(ts) {
  return new Date(ts).toLocaleTimeString([], { hour12: false });
}
function ago(ts) {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return s + 's ago';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  return Math.floor(s / 3600) + 'h ago';
}
