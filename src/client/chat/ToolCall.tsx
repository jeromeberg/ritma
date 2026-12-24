import type { Approval, LiveTool, Message, ToolRequest } from "../../shared/types.ts";
import { ApprovalCard } from "../inbox/ApprovalCard.tsx";
import { Icon } from "../ui/Icon.tsx";

export type ToolResult = Extract<Message, { type: "tool" }>;
type Props = { call: ToolRequest; result?: ToolResult; live?: LiveTool; approval?: Approval };

const SUMMARY_LENGTH = 120;

function summarize(args: Record<string, unknown>): string {
  const text = Object.values(args)
    .map((value) => (typeof value === "string" ? value : JSON.stringify(value)))
    .join("  ")
    .replace(/\s+/g, " ");
  return text.length > SUMMARY_LENGTH ? `${text.slice(0, SUMMARY_LENGTH)}…` : text;
}

function statusOf({ result, live }: Props): string {
  if (result) return result.isError ? "failed" : "done";
  return live?.status ?? "waiting";
}

function StatusMark({ status }: { status: string }) {
  if (status === "done") return <Icon name="check" className="size-3.5 text-success" />;
  if (status === "failed") return <Icon name="close" className="size-3.5 text-danger" />;
  return <span className="mx-0.5 size-2.5 shrink-0 animate-pulse rounded-full bg-tone" />;
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h4 className="mb-1 text-xs font-medium text-muted">{title}</h4>
      <pre className="max-h-96 overflow-auto rounded-lg bg-sheet p-2.5">{text}</pre>
    </div>
  );
}

export function ToolCall(props: Props) {
  const { call, result, live, approval } = props;
  const status = statusOf(props);
  if (approval) return <ApprovalCard approval={approval} />;
  return (
    <details className="group/tool rounded-lg bg-sunken text-xs">
      <summary className="flex items-center gap-2 px-2.5 py-1.5">
        <StatusMark status={status} />
        <span className="font-medium">{call.name}</span>
        <span className="min-w-0 flex-1 truncate text-muted">{summarize(call.arguments)}</span>
        <span className={status === "done" ? "sr-only" : "text-muted"}>{status}</span>
        <Icon name="chevronRight" className="size-3.5 text-muted transition-transform group-open/tool:rotate-90" />
      </summary>
      <div className="grid gap-2.5 px-2.5 pb-2.5">
        <Block title="Arguments" text={JSON.stringify(call.arguments, null, 2)} />
        <Block title="Result" text={(result?.text ?? live?.output) || "Nothing yet"} />
      </div>
    </details>
  );
}
