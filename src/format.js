/* Display helpers — pure functions, no DOM. */

export function fmtBytes(n) {
  if (!n) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
  return (n / 1024 ** i).toFixed(i ? 1 : 0) + ' ' + units[i];
}

export const clockTime = (ts) => new Date(ts).toLocaleTimeString([], { hour12: false });

export function ago(ts, now = Date.now()) {
  if (!ts) return '';
  const s = Math.max(Math.floor((now - ts) / 1000), 0);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export const isFailure = (r) => Boolean(r.error) || (r.status != null && r.status >= 400);

export function statusClass(r) {
  if (r.error) return 's-5';
  if (r.status == null) return 's-pending';
  return 's-' + String(r.status)[0];
}

export function statusLabel(r) {
  if (r.error) return 'ERR';
  if (r.status == null) return '···';
  return String(r.status);
}

/** The command that starts an agent against this server. */
export function startCommand(config, token = '') {
  return agentCommand(config, token, { port: 3000 });
}

/** The exact command to launch an agent for a given port/subdomain. */
export function agentCommand(config, token = '', { port = 3000, subdomain = '' } = {}) {
  const p = Number(port) || 3000;
  const sub = subdomain ? ` --subdomain ${subdomain}` : '';
  const tok = token ? ` --token ${token}` : '';
  const domain = config.baseDomain || '';

  // Local/dev: assume the repo is present, so just run the file.
  if (!domain || domain.includes('localhost')) {
    return `node client.js --port ${p}${sub}${tok}`;
  }

  // Production: download the zero-dependency agent, then run it. One paste.
  const proto = config.protocol === 'https' ? 'wss' : 'ws';
  const httpBase = `${config.protocol || 'https'}://${domain}`;
  return `curl -sO ${httpBase}/client.js && node client.js --server ${proto}://${domain} --port ${p}${sub}${tok}`;
}

/** Preview of the public URL a tunnel will get. */
export function tunnelUrlPreview(config, subdomain = '') {
  const domain = config.baseDomain || 'localhost';
  const proto = domain.includes('localhost') ? 'http' : config.protocol || 'https';
  const sub = subdomain || 'your-app';
  return `${proto}://${sub}.${domain.replace(/:\d+$/, (m) => m)}`;
}

/** Keep a typed subdomain to the characters the server will accept. */
export const cleanSubdomain = (s) =>
  String(s || '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

const SKIP_HEADERS = /^(host|content-length|connection|x-forwarded-\w+)$/i;

/** Rebuild a logged request as a cURL command you can paste into a terminal. */
export function toCurl(request, tunnels = [], config = {}) {
  const tunnel = tunnels.find((t) => t.subdomain === request.subdomain);
  const origin =
    tunnel?.url ||
    `${config.protocol || location.protocol.replace(':', '')}://${request.subdomain}.${
      config.baseDomain || location.host
    }`;

  const lines = [`curl -X ${request.method} '${origin}${request.path}'`];
  for (const [key, value] of Object.entries(request.reqHeaders || {})) {
    if (SKIP_HEADERS.test(key)) continue;
    const v = String(Array.isArray(value) ? value.join(', ') : value).replace(/'/g, `'\\''`);
    lines.push(`  -H '${key}: ${v}'`);
  }
  return lines.join(' \\\n');
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // clipboard API needs a secure context (https or localhost)
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      ta.remove();
    }
  }
}
