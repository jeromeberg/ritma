import type { ComponentProps, ReactNode } from "react";

export const CONTROL =
  "w-full rounded-lg border border-line bg-sheet px-3 py-2 focus:border-tone focus:outline-2 focus:outline-tone/25 focus:outline-offset-0 disabled:opacity-50";

export const Input = ({ className = "", ...props }: ComponentProps<"input">) => (
  <input className={`${CONTROL} ${className}`} {...props} />
);
export const TextArea = ({ className = "", ...props }: ComponentProps<"textarea">) => (
  <textarea className={`${CONTROL} resize-y ${className}`} {...props} />
);
export const Select = ({ className = "", ...props }: ComponentProps<"select">) => (
  <select className={`${CONTROL} ${className}`} {...props} />
);

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="font-medium">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  );
}
