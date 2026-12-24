import type { ReactNode } from "react";
import type { Inspection, ThreadSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { formatCost, formatTime, formatTokens } from "../format.ts";
import type { Transcript } from "../useEvents.ts";
import { useLoaded } from "../useLoaded.ts";

type Row = { key: string; at: number; type: string; detail: string };

const BLOCK = "max-h-96 overflow-auto rounded-lg bg-sunken p-3 text-xs";

function toRows(inspection: Inspection, transcript: Transcript | undefined): Row[] {
  const events = inspection.events.map(({ id, at, type, data }) => ({
    key: `event-${id}`,
    at,
    type,
    detail: Object.keys(data).length > 0 ? JSON.stringify(data) : "",
  }));
  const messages = (transcript?.messages ?? []).map((message) => {
    const { id, at, type, ...content } = message;
    return { key: `message-${id}`, at: at ?? 0, type, detail: JSON.stringify(content) };
  });
  return [...events, ...messages].sort((a, b) => a.at - b.at);
}

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-[minmax(0,1fr)] gap-2">
      <h2>
        {title} {note && <span className="font-normal text-muted">{note}</span>}
      </h2>
      {children}
    </section>
  );
}

function Expandable({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="text-xs">
      <summary className="flex items-baseline gap-3 rounded-lg px-2 py-1 hover:bg-sunken">{summary}</summary>
      <div className="grid gap-2 px-2 py-2">{children}</div>
    </details>
  );
}

const Extract = ({ children }: { children: string }) => (
  <span className="min-w-0 flex-1 truncate text-muted">{children}</span>
);

function UsageTable({ usage }: Pick<Inspection, "usage">) {
  const cell = "border-b border-line py-1.5 pr-4 text-left";
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs tabular-nums">
        <thead>
          <tr>
            {["Model", "Input", "Output", "Cache read", "Cache write", "Cost"].map((title) => (
              <th key={title} className={`${cell} font-medium text-muted`}>
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {usage.map((row) => (
            <tr key={row.model}>
              <td className={cell}>{row.model}</td>
              {[row.input, row.output, row.cacheRead, row.cacheWrite].map((tokens, index) => (
                <td key={index} className={cell}>
                  {formatTokens(tokens)}
                </td>
              ))}
              <td className={cell}>{row.dollars === null ? "unknown" : `$${row.dollars.toFixed(4)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Inspector({ thread, transcript }: { thread: ThreadSummary; transcript: Transcript | undefined }) {
  const revision = `${thread.id}:${transcript?.messages.at(-1)?.id}:${thread.cost.tokens}:${thread.status}:${thread.pendingApprovals}`;
  const { data: inspection, error } = useLoaded(() => api.inspect(thread.id), revision);
  if (!inspection) return <p className="flex-1 p-6 text-muted">{error || "Loading"}</p>;
  const { systemPrompt, tools, usage } = inspection;
  const eventNote = transcript?.hasEarlier
    ? `messages since ${formatTime(transcript.messages[0]?.at ?? 0)}`
    : "in order";
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto grid max-w-3xl grid-cols-[minmax(0,1fr)] gap-7 px-4 py-6">
        <Section title="Cost" note={`${formatCost(thread.cost)}, ${formatTokens(thread.cost.tokens)} tokens`}>
          {usage.length > 0 && <UsageTable usage={usage} />}
        </Section>
        <Section title="System prompt" note="as last sent">
          <pre className={BLOCK}>{systemPrompt || "Nothing has been sent yet."}</pre>
        </Section>
        <Section title="Tools offered" note={String(tools.length)}>
          <div>
            {tools.map((tool) => (
              <Expandable
                key={tool.name}
                summary={
                  <>
                    <span className="font-medium">{tool.name}</span>
                    <Extract>{tool.description}</Extract>
                  </>
                }
              >
                <p>{tool.description}</p>
                <pre className={BLOCK}>{JSON.stringify(tool.parameters, null, 2)}</pre>
              </Expandable>
            ))}
          </div>
        </Section>
        <Section title="Events" note={eventNote}>
          <div>
            {toRows(inspection, transcript).map(({ key, at, type, detail }) => (
              <Expandable
                key={key}
                summary={
                  <>
                    <time className="text-muted tabular-nums">{new Date(at).toLocaleTimeString()}</time>
                    <span className="font-medium">{type}</span>
                    <Extract>{detail}</Extract>
                  </>
                }
              >
                <pre className={BLOCK}>{detail}</pre>
              </Expandable>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}
