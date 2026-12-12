import { useState } from 'react';
import { ago, fmtBytes } from '../format.js';
import { useNow } from '../hooks/useNow.js';
import CopyButton from './CopyButton.jsx';
import NewTunnel from './NewTunnel.jsx';

export default function TunnelList({ tunnels, config, token, onCopied }) {
  const now = useNow();
  const [showNew, setShowNew] = useState(false);

  return (
    <aside className="panel">
      <div className="panel-head">
        <h2>Tunnels</h2>
        <div className="head-actions">
          <span className="tunnel-count" aria-label={`${tunnels.length} ${tunnels.length === 1 ? 'tunnel' : 'tunnels'}`}>
            {tunnels.length}
          </span>
          <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
            + New tunnel
          </button>
        </div>
      </div>

      <div className="tunnel-list scroll">
        {tunnels.length === 0 ? (
          <div className="empty">
            <b>No active tunnels yet</b>
            <span className="muted">Create one — it only takes a single command.</span>
            <button className="btn btn-primary empty-action" onClick={() => setShowNew(true)}>
              + New tunnel
            </button>
          </div>
        ) : (
          tunnels.map((tunnel) => (
            <TunnelCard key={tunnel.subdomain} tunnel={tunnel} now={now} onCopied={onCopied} />
          ))
        )}
      </div>

      {showNew && (
        <NewTunnel
          config={config}
          token={token}
          onClose={() => setShowNew(false)}
          onCopied={onCopied}
        />
      )}
    </aside>
  );
}

function TunnelCard({ tunnel, now, onCopied }) {
  const host = String(tunnel.url || '').replace(/^https?:\/\//, '');

  return (
    <article className={`tunnel-card${tunnel.online ? ' is-online' : ''}`}>
      <div className="tunnel-top">
        <a className="tunnel-url" href={tunnel.url} target="_blank" rel="noopener noreferrer">
          {host}
        </a>
        <span className={`tunnel-state ${tunnel.online ? '' : 'off'}`}>
          {tunnel.online ? 'Online' : 'Offline'}
        </span>
      </div>

      <div className="tunnel-route">
        <span className="tunnel-route-label">Local app</span>
        <code className="tunnel-target">{tunnel.target}</code>
        {tunnel.client && <span className="tunnel-client">Agent {tunnel.client}</span>}
      </div>

      <div className="tunnel-stats">
        <span>
          <b>{tunnel.requests ?? 0}</b><small>requests</small>
        </span>
        <span>
          <b>{fmtBytes(tunnel.bytesIn)}</b><small>received</small>
        </span>
        <span>
          <b>{fmtBytes(tunnel.bytesOut)}</b><small>sent</small>
        </span>
        <span>
          <b>{ago(tunnel.createdAt, now)}</b><small>started</small>
        </span>
      </div>

      <div className="tunnel-card-foot">
        <CopyButton value={tunnel.url} label="Copy URL" copiedMessage="Tunnel URL copied" onCopied={onCopied} />
      </div>
    </article>
  );
}
