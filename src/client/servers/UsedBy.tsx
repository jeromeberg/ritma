import type { ReactNode } from "react";
import type { AgentSummary } from "../../shared/types.ts";
import { detailsLink } from "../useLocation.ts";

export const AgentLink = ({ agent, section }: { agent: AgentSummary; section: string }): ReactNode => (
  <a data-color={agent.color} className="text-tone hover:underline" href={detailsLink(agent.id, section)}>
    {agent.name}
  </a>
);

export const NOT_USED = <p className="text-xs text-muted">No agent uses it. Turn it on in an agent's details.</p>;
