export default function Boot() {
  return (
    <div className="screen screen-center">
      <div className="boot-inner">
        <span className="logo-mark">⇄</span>
        <span className="spinner" aria-hidden="true" />
        <span className="sr-only">Loading dashboard</span>
      </div>
    </div>
  );
}
