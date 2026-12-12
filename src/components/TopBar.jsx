export default function TopBar({ baseDomain, email, conn, canLock, onLock }) {
  const live = conn === 'live';

  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo-mark">⇄</span> <span>Tunnelite</span>
      </div>

      <div className="topbar-right">
        {baseDomain && (
          <code className="chip mono" title="Base domain">
            {baseDomain}
          </code>
        )}

        <div className="conn" aria-live="polite">
          <span className={`dot ${live ? 'on' : 'off'}`} aria-hidden="true" />
          <span className="conn-text">{live ? 'Connected' : 'Reconnecting'}</span>
        </div>

        {email && (
          <span className="chip" title="Signed in">
            {email}
          </span>
        )}

        {canLock && (
          <button type="button" className="btn btn-ghost" onClick={() => onLock()}>
            Sign out
          </button>
        )}
      </div>
    </header>
  );
}
