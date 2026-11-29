export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <span className="spinner-wrap" role="status" aria-label={label}>
      <span className="spinner" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoader({ label = "Checking your session" }: { label?: string }) {
  return (
    <div className="page-loader">
      <span className="brand-mark brand-mark-large" aria-hidden="true">P</span>
      <Spinner label={label} />
    </div>
  );
}
