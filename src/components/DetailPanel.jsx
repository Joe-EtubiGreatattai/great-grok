import { fmtBytes, toCurl } from '../format.js';
import CopyButton from './CopyButton.jsx';

export default function DetailPanel({ request, tunnels, config, onClose, onCopied }) {
  return (
    <aside className="detail" aria-label="Request detail">
      <div className="detail-head">
        <span className="detail-title mono">
          {request.method} {request.path}
        </span>
        <div className="detail-actions">
          <CopyButton
            value={toCurl(request, tunnels, config)}
            label="Copy as cURL"
            copiedMessage="cURL copied"
            onCopied={onCopied}
          />
          <button type="button" className="btn btn-ghost btn-sm icon" aria-label="Close detail" onClick={onClose}>
            ✕
          </button>
        </div>
      </div>

      <div className="detail-body scroll">
        <Section title="Summary">
          <dl className="kv">
            <Field label="Status" value={request.status ?? 'pending'} />
            <Field label="Tunnel" value={request.subdomain} />
            <Field label="Duration" value={request.durationMs != null ? `${request.durationMs} ms` : '—'} />
            <Field label="Request size" value={fmtBytes(request.reqBytes || 0)} />
            <Field label="Response size" value={fmtBytes(request.resBytes || 0)} />
            <Field label="Started" value={new Date(request.startedAt).toLocaleString()} />
            {request.error && <Field label="Error" value={request.error} danger />}
          </dl>
        </Section>

        <Section title="Request headers">
          <Headers headers={request.reqHeaders} />
        </Section>

        <Section title="Response headers">
          <Headers headers={request.resHeaders} />
        </Section>
      </div>
    </aside>
  );
}

function Section({ title, children }) {
  return (
    <div className="detail-section">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

function Field({ label, value, danger = false }) {
  return (
    <>
      <dt className="k">{label}</dt>
      <dd className={`v${danger ? ' err' : ''}`}>{value}</dd>
    </>
  );
}

function Headers({ headers }) {
  const entries = Object.entries(headers || {});
  if (entries.length === 0) return <p className="none">—</p>;

  return (
    <dl className="kv">
      {entries.map(([key, value]) => (
        <Field key={key} label={key} value={Array.isArray(value) ? value.join(', ') : String(value)} />
      ))}
    </dl>
  );
}
