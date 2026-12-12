export default function TopBar({ email, canLock, onLock }) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo-mark">⇄</span> <span>Tunnelite</span>
      </div>

      <div className="topbar-right">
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
