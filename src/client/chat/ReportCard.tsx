import type { ThreadSummary } from "../../shared/types.ts";
import { Markdown } from "../Markdown.tsx";
import { Icon } from "../ui/Icon.tsx";

export function ReportCard({ thread }: { thread: ThreadSummary }) {
  if (!thread.report) return null;
  const { done, result, unresolved } = thread.report;
  const parts = [
    ["Done", done],
    ["Result", result],
    ["Unresolved", unresolved],
  ].filter(([, text]) => text);
  return (
    <div className="mx-auto w-full max-w-184 shrink-0 px-4 pb-3">
      <details open className="group/report rounded-2xl bg-sunken">
        <summary className="flex items-center gap-2 px-4 py-2.5 font-semibold">
          <span className="flex-1">Report, {thread.outcome}</span>
          <Icon name="chevronDown" className="size-4 text-muted transition-transform group-open/report:rotate-180" />
        </summary>
        <dl className="grid max-h-[30vh] gap-3 overflow-y-auto px-4 pb-4">
          {parts.map(([label, text]) => (
            <div key={label}>
              <dt className="mb-0.5 text-xs font-medium text-muted">{label}</dt>
              <dd>
                <Markdown text={text!} />
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
