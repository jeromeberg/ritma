import { useRef, useState } from "react";
import type { AgentSummary } from "../../shared/types.ts";
import { Avatar } from "../Avatar.tsx";
import { Button } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { useDismiss } from "./useDismiss.ts";

type Props = { agents: AgentSummary[]; hidden: string[]; onChange: (hidden: string[]) => void };

function describeShown(agents: AgentSummary[], hidden: string[]): string {
  const shown = agents.filter(({ id }) => !hidden.includes(id));
  if (shown.length === agents.length) return "All agents";
  return shown.length === 1 ? shown[0]!.name : `${shown.length} of ${agents.length} agents`;
}

function AgentChoices({ agents, hidden, onChange }: Props) {
  const toggle = (agentId: string) =>
    onChange(hidden.includes(agentId) ? hidden.filter((id) => id !== agentId) : [...hidden, agentId]);
  const showOnly = (agentId: string) => onChange(agents.map(({ id }) => id).filter((id) => id !== agentId));
  return (
    <div className="absolute right-0 z-20 mt-1 grid max-h-96 w-72 gap-1 overflow-y-auto rounded-xl border border-line bg-sheet p-2 shadow-lg">
      <ul aria-label="Agents to show" className="grid">
        {agents.map((agent) => (
          <li key={agent.id} className="flex items-center rounded-lg hover:bg-sunken">
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 px-2 py-1.5">
              <input type="checkbox" checked={!hidden.includes(agent.id)} onChange={() => toggle(agent.id)} />
              <Avatar {...agent} size="small" />
              <span className="truncate">{agent.name}</span>
            </label>
            <Button
              variant="quiet"
              aria-label={`Show only ${agent.name}`}
              onClick={() => showOnly(agent.id)}
              className="text-xs"
            >
              Only
            </Button>
          </li>
        ))}
      </ul>
      <Button disabled={hidden.length === 0} onClick={() => onChange([])}>
        Show all
      </Button>
    </div>
  );
}

export function AgentFilter(props: Props) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  useDismiss(container, open, () => setOpen(false));
  return (
    <div ref={container} className="relative">
      <Button aria-expanded={open} onClick={() => setOpen(!open)}>
        {describeShown(props.agents, props.hidden)}
        <Icon name="chevronDown" className="size-4" />
      </Button>
      {open && <AgentChoices {...props} />}
    </div>
  );
}
