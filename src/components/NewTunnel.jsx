import { useEffect, useState } from 'react';
import { agentCommand, cleanSubdomain, tunnelUrlPreview } from '../format.js';
import CopyButton from './CopyButton.jsx';

/**
 * Guided "create a tunnel" dialog. A tunnel needs a process running on the
 * user's own machine, so the best the dashboard can do is build the exact,
 * copy-paste command (with their token baked in) and show the resulting URL.
 */
export default function NewTunnel({ config, token, onClose, onCopied }) {
  const [port, setPort] = useState('3000');
  const [subdomain, setSubdomain] = useState('');

  // close on Escape
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const sub = cleanSubdomain(subdomain);
  const command = agentCommand(config, token, { port: port || '3000', subdomain: sub });
  const url = tunnelUrlPreview(config, sub);

  return (
    <div className="modal-overlay" onMouseDown={onClose}>
      <div className="modal-card" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2>New tunnel</h2>
          <button className="btn btn-ghost btn-sm icon" aria-label="Close" onClick={onClose}>✕</button>
        </div>

        <p className="modal-sub">
          Pick the local port to expose, then run the command below on the machine
          where your app is running. The tunnel appears here automatically.
        </p>

        <div className="modal-row">
          <div className="field">
            <label className="field-label" htmlFor="nt-port">Local port</label>
            <input
              id="nt-port"
              type="number"
              min="1"
              max="65535"
              value={port}
              onChange={(e) => setPort(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="3000"
            />
          </div>
          <div className="field">
            <label className="field-label" htmlFor="nt-sub">Subdomain <span className="muted">(optional)</span></label>
            <input
              id="nt-sub"
              type="text"
              value={subdomain}
              onChange={(e) => setSubdomain(e.target.value)}
              placeholder="random if blank"
              spellCheck="false"
            />
          </div>
        </div>

        <div className="url-preview">
          <span className="url-label">Public URL</span>
          <code className="mono">{url}</code>
        </div>

        <div className="step-block">
          <div className="foot-label">Run on the machine with your app {reqHint(config)}</div>
          <div className="cmd-row">
            <code className="codeblock mono">{command}</code>
            <CopyButton value={command} copiedMessage="Command copied" onCopied={onCopied} />
          </div>
        </div>

        <ul className="hint-list">
          <li>Needs <b>Node.js 22+</b> — nothing else to install.</li>
          <li>Keep that terminal open; closing it stops the tunnel.</li>
        </ul>
      </div>
    </div>
  );
}

function reqHint(config) {
  const domain = config.baseDomain || '';
  return !domain || domain.includes('localhost') ? '(from the project folder)' : '';
}
