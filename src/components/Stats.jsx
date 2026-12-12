import { useMemo } from 'react';
import { fmtBytes, isFailure } from '../format.js';

export default function Stats({ tunnels, requests }) {
  const { errors, bytes } = useMemo(
    () => ({
      errors: requests.filter(isFailure).length,
      bytes: requests.reduce((n, r) => n + (r.reqBytes || 0) + (r.resBytes || 0), 0),
    }),
    [requests],
  );

  const online = tunnels.filter((t) => t.online).length;

  return (
    <section className="stats" aria-label="Overview">
      <Stat label="Active tunnels" value={online} />
      <Stat label="Requests" value={requests.length} />
      <Stat label="Errors" value={errors} />
      <Stat label="Data transferred" value={fmtBytes(bytes)} />
    </section>
  );
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}
