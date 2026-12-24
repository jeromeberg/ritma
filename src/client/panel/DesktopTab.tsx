import type { AgentSummary } from "../../shared/types.ts";
import { ErrorNote } from "../ui/Notes.tsx";
import type { Enlarging } from "./EnlargeButton.tsx";
import { LiveView } from "./LiveView.tsx";

type Props = Enlarging & { agent: AgentSummary };

export function DesktopTab({ agent, ...enlarging }: Props) {
  const { desktop } = agent;
  return (
    <div className="grid gap-3">
      {desktop && !desktop.modelSeesImages && <p className="rounded-xl bg-attention-soft p-3 text-attention">The model of this agent cannot read images, so only you can use the desktop. Choose another model under Overview.</p>}
      {desktop?.memoryProblem ? <ErrorNote>{desktop.memoryProblem}</ErrorNote> : (
        <LiveView
          kind="desktop" agentId={agent.id} state={desktop} {...enlarging}
          controlNote="You are in control and the agent waits. What you type is not logged, but the agent can read everything on this machine."
        />
      )}
      <p className="text-xs text-muted">Do not sign in to personal accounts here: the agent controls this machine and can read what is on it. Use the Browser tool for that.</p>
    </div>
  );
}
