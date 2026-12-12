import { memo, useLayoutEffect, useRef } from 'react';
import { clockTime, fmtBytes, statusClass, statusLabel } from '../format.js';

export default function RequestTable({ rows, total, selectedId, onSelect }) {
  const scroller = useRef(null);
  const metrics = useRef({ top: 0, height: 0 });

  const remember = () => {
    const el = scroller.current;
    if (el) metrics.current = { top: el.scrollTop, height: el.scrollHeight };
  };

  // New requests arrive at the top. If the user has scrolled down, hold their
  // place by the height that was inserted above; otherwise stay pinned to the top.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const { top, height } = metrics.current;

    if (top > 4) {
      const delta = el.scrollHeight - height;
      if (delta !== 0) el.scrollTop = top + delta;
    } else {
      el.scrollTop = 0;
    }
    metrics.current = { top: el.scrollTop, height: el.scrollHeight };
  }, [rows]);

  return (
    <div className="req-scroll scroll" ref={scroller} onScroll={remember}>
      <table className="req-table">
        <thead>
          <tr>
            <th className="c-status">Status</th>
            <th className="c-method">Method</th>
            <th className="c-path">Path</th>
            <th className="c-tunnel">Tunnel</th>
            <th className="c-size">Size</th>
            <th className="c-time">Time</th>
            <th className="c-when">When</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((request) => (
            <Row
              key={request.id}
              request={request}
              selected={request.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </tbody>
      </table>

      {rows.length === 0 && (
        <p className="empty">
          {total === 0 ? (
            <>
              <b>Waiting for requests</b>
              Traffic through your tunnels appears here live.
            </>
          ) : (
            <>
              <b>No matches</b>
              Nothing in the log matches this filter.
            </>
          )}
        </p>
      )}
    </div>
  );
}

const Row = memo(function Row({ request, selected, onSelect }) {
  const size = (request.reqBytes || 0) + (request.resBytes || 0);

  return (
    <tr
      aria-selected={selected}
      onClick={() => onSelect(request.id)}
      title={request.error || undefined}
    >
      <td>
        <span className={`status-code ${statusClass(request)}`}>{statusLabel(request)}</span>
      </td>
      <td className="method">{request.method}</td>
      <td className="path" title={request.path}>
        {request.path}
      </td>
      <td className="dim col-tunnel">{request.subdomain}</td>
      <td className="dim col-size num">{fmtBytes(size)}</td>
      <td className="dim num">{request.durationMs != null ? `${request.durationMs}ms` : '—'}</td>
      <td className="dim num" title={new Date(request.startedAt).toLocaleString()}>
        {clockTime(request.startedAt)}
      </td>
    </tr>
  );
});
