import type { ReactNode } from "react";

export function Section({
  title,
  lead,
  action,
  children,
}: {
  title: string;
  lead?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-4 not-first:mt-9">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 basis-64">
          <h2 className="text-base">{title}</h2>
          {lead && <p className="mt-0.5 max-w-prose text-muted">{lead}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
