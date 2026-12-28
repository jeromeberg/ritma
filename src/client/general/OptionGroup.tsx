import type { ReactNode } from "react";

export function OptionGroup({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <fieldset aria-label={title} className="grid gap-4 py-5 first:pt-0">
      <div>
        <h2 className="text-base">{title}</h2>
        <p className="mt-0.5 max-w-prose text-muted">{hint}</p>
      </div>
      <div className="grid grid-cols-2 gap-4 max-md:grid-cols-1">{children}</div>
    </fieldset>
  );
}
