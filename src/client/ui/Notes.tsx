import type { ReactNode } from "react";

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 whitespace-pre-wrap text-danger wrap-anywhere">
      {children}
    </p>
  );
}

export function EmptyNote({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-start gap-3 rounded-xl border border-dashed border-line px-5 py-6 text-muted">
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Badge({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <span
      title={label}
      className="grid h-5 min-w-5 place-items-center rounded-full bg-attention px-1.5 text-xs font-semibold text-sheet"
    >
      {children}
    </span>
  );
}

export function InlineError({ children, className = "w-full" }: { children: ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className={`text-danger ${className}`}>
      {children}
    </p>
  );
}

export function LoadingNote({ error }: { error: string }) {
  return error ? <ErrorNote>{error}</ErrorNote> : <p className="text-muted">Loading</p>;
}
