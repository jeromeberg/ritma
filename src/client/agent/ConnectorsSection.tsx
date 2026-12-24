import type { ConnectorSummary } from "../../shared/connectors.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { describeNetwork } from "../servers/serverFacts.ts";
import { buttonClass } from "../ui/Button.tsx";
import { EmptyNote, ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { CONNECTORS_LINK } from "../useLocation.ts";
import { Section } from "./Section.tsx";
import { ServerChoice } from "./ServerChoice.tsx";
import { useAgentServers } from "./useAgentServers.ts";

const CONNECTORS_PAGE = (
  <a className="text-tone underline underline-offset-2" href={CONNECTORS_LINK}>
    Connectors page
  </a>
);

export function ConnectorsSection({ agent, connectors }: { agent: AgentSummary; connectors: ConnectorSummary[] }) {
  const agentServers = useAgentServers(agent);
  if (!agentServers.data) return <LoadingNote error={agentServers.error} />;
  return (
    <Section
      title="Connectors"
      lead={
        <>
          Choose which services and programs {agent.name} may use. A new connector is off until you turn it on here. Add
          and set up connectors in the {CONNECTORS_PAGE}.
        </>
      }
    >
      <ErrorNote>{agentServers.error}</ErrorNote>
      {connectors.length === 0 ? (
        <EmptyNote
          action={
            <a href={CONNECTORS_LINK} className={buttonClass()}>
              Open connectors
            </a>
          }
        >
          No connectors have been added yet.
        </EmptyNote>
      ) : (
        <ul className="grid gap-3">
          {connectors.map((connector) => (
            <ServerChoice
              key={connector.id}
              agent={agent}
              choice={{ ...connector, kind: "connector", access: `${describeNetwork(connector.server)}.` }}
              isChosen={agent.connectors.includes(connector.id)}
              page={CONNECTORS_PAGE}
              agentServers={agentServers}
            />
          ))}
        </ul>
      )}
    </Section>
  );
}
