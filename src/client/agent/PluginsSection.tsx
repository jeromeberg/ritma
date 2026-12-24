import type { PluginSummary } from "../../shared/plugins.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { summarizeAccess } from "../plugins/pluginFacts.ts";
import { buttonClass } from "../ui/Button.tsx";
import { EmptyNote, ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { PLUGINS_LINK } from "../useLocation.ts";
import { Section } from "./Section.tsx";
import { ServerChoice } from "./ServerChoice.tsx";
import { useAgentServers } from "./useAgentServers.ts";

const PLUGINS_PAGE = (
  <a className="text-tone underline underline-offset-2" href={PLUGINS_LINK}>
    Plugins page
  </a>
);

export function PluginsSection({ agent, plugins }: { agent: AgentSummary; plugins: PluginSummary[] }) {
  const agentServers = useAgentServers(agent);
  if (!agentServers.data) return <LoadingNote error={agentServers.error} />;
  return (
    <Section
      title="Plugins"
      lead={
        <>
          Choose what {agent.name} may use. A new plugin is off until you turn it on here. Install plugins in the{" "}
          {PLUGINS_PAGE}.
        </>
      }
    >
      <ErrorNote>{agentServers.error}</ErrorNote>
      {plugins.length === 0 ? (
        <EmptyNote
          action={
            <a href={PLUGINS_LINK} className={buttonClass()}>
              Open plugins
            </a>
          }
        >
          No plugins are installed yet.
        </EmptyNote>
      ) : (
        <ul className="grid gap-3">
          {plugins.map((plugin) => (
            <ServerChoice
              key={plugin.id}
              agent={agent}
              choice={{ ...plugin, kind: "plugin", access: summarizeAccess(plugin) }}
              isChosen={agent.plugins.includes(plugin.id)}
              page={PLUGINS_PAGE}
              agentServers={agentServers}
            />
          ))}
        </ul>
      )}
    </Section>
  );
}
