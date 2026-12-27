import { useEffect, useRef } from "react";
import type { SnippetPart } from "../../shared/search.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { Avatar } from "../Avatar.tsx";
import { formatTime } from "../format.ts";
import { Icon } from "../ui/Icon.tsx";
import type { Result } from "./results.ts";

type Props = { result: Result; agent: AgentSummary | undefined; selected: boolean; onChoose: () => void };

function Snippet({ parts }: { parts: SnippetPart[] }) {
  return parts.map(({ text, isMatch }, index) =>
    isMatch ? (
      <mark key={index} className="bg-transparent font-semibold text-tone">
        {text}
      </mark>
    ) : (
      text
    ),
  );
}

function Picture({ agent }: { agent: AgentSummary | undefined }) {
  if (agent) return <Avatar {...agent} />;
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sunken text-muted">
      <Icon name="threads" />
    </span>
  );
}

function describe(result: Result, agentName: string): string {
  if (result.type === "agent") return result.agent.description;
  if (result.type === "thread") return `${agentName}, ${formatTime(result.thread.createdAt)}`;
  const { kind, title, at } = result.message;
  return [agentName, kind === "work" && title, at !== null && formatTime(at)].filter(Boolean).join(", ");
}

function Title({ result }: { result: Result }) {
  if (result.type === "message")
    return (
      <span className="line-clamp-2 wrap-anywhere">
        <Snippet parts={result.message.snippet} />
      </span>
    );
  return (
    <span className="block truncate font-medium">
      {result.type === "agent" ? result.agent.name : result.thread.title}
    </span>
  );
}

export function ResultRow({ result, agent, selected, onChoose }: Props) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (selected) element.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  return (
    <div
      id={result.key}
      role="option"
      aria-selected={selected}
      data-color={agent?.color}
      ref={element}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onChoose}
      className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-sunken aria-selected:bg-tone-soft max-md:min-h-11"
    >
      <Picture agent={agent} />
      <span className="min-w-0 flex-1">
        <Title result={result} />
        <span className="block truncate text-xs text-muted">{describe(result, agent?.name ?? result.agentId)}</span>
      </span>
    </div>
  );
}
