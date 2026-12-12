import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isFailure } from '../format.js';
import DetailPanel from './DetailPanel.jsx';
import RequestTable from './RequestTable.jsx';

export default function Inspector({ requests, tunnels, config, onClear, onCopied }) {
  const [filter, setFilter] = useState('');
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const filterInput = useRef(null);

  const rows = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    return requests.filter((r) => {
      if (errorsOnly && !isFailure(r)) return false;
      if (!needle) return true;
      return (
        (r.path || '').toLowerCase().includes(needle) ||
        (r.method || '').toLowerCase().includes(needle) ||
        String(r.status || '').includes(needle) ||
        (r.subdomain || '').toLowerCase().includes(needle)
      );
    });
  }, [requests, filter, errorsOnly]);

  // Derived, not stored: a selected request keeps updating as the server
  // reports its status, and closes itself if the log is cleared.
  const selected = useMemo(
    () => requests.find((r) => r.id === selectedId) || null,
    [requests, selectedId],
  );

  const close = useCallback(() => setSelectedId(null), []);

  useEffect(() => {
    function onKeyDown(event) {
      if (event.key === 'Escape') return close();

      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
      if (event.key === '/' && !typing) {
        event.preventDefault();
        filterInput.current?.focus();
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [close]);

  async function handleClear() {
    await onClear();
    close();
    onCopied('Request log cleared');
  }

  return (
    <section className="panel inspector">
      <div className="panel-head">
        <h2>Recent requests</h2>

        <div className="head-actions">
          <div className="search">
            <svg className="search-icon" viewBox="0 0 16 16" aria-hidden="true">
              <path d="M11 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-.6 4.4a6 6 0 1 1 1.4-1.4l3 3-1.4 1.4-3-3Z" />
            </svg>
            <input
              ref={filterInput}
              type="search"
              value={filter}
              placeholder="Filter path, method, status, tunnel…"
              aria-label="Filter requests"
              spellCheck="false"
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            aria-pressed={errorsOnly}
            onClick={() => setErrorsOnly((v) => !v)}
          >
            Errors
          </button>

          <button type="button" className="btn btn-ghost btn-sm" onClick={handleClear}>
            Clear log
          </button>
        </div>
      </div>

      <div className="inspector-body">
        <RequestTable
          rows={rows}
          total={requests.length}
          selectedId={selected?.id ?? null}
          onSelect={setSelectedId}
        />

        {selected && (
          <DetailPanel
            request={selected}
            tunnels={tunnels}
            config={config}
            onClose={close}
            onCopied={onCopied}
          />
        )}
      </div>
    </section>
  );
}
