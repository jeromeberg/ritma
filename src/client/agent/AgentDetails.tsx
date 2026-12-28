import type { ReactNode } from "react";
import type { AgentSummary, AppState } from "../../shared/types.ts";
import { chatOf } from "../chatOf.ts";
import { Avatar } from "../Avatar.tsx";
import { buttonClass } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { TextConfigSwitch } from "../TextConfigSwitch.tsx";
import { detailsLink, ROUTINES_LINK, TEXT_SECTION, threadLink } from "../useLocation.ts";
import { useTextConfig } from "../useTextConfig.ts";
import { ConnectorsSection } from "./ConnectorsSection.tsx";
import { FILES, FileSection } from "./FileSection.tsx";
import { HistorySection } from "./HistorySection.tsx";
import { LimitsSection } from "./LimitsSection.tsx";
import { MemorySection } from "./MemorySection.tsx";
import { OverviewSection } from "./OverviewSection.tsx";
import { PluginsSection } from "./PluginsSection.tsx";
import { SectionLinks } from "./SectionLinks.tsx";
import { SkillsSection } from "./SkillsSection.tsx";
import { ToolsSection } from "./ToolsSection.tsx";

type Props = { agent: AgentSummary; state: AppState; section: string; item: string };

const SECTIONS: Record<string, { label: string; render: (props: Props) => ReactNode }> = {
  overview: {
    label: "Overview",
    render: ({ agent, state }) => <OverviewSection agent={agent} defaultModel={state.defaultModel} />,
  },
  memory: { label: "Memory", render: ({ agent, state }) => <MemorySection agent={agent} limit={state.memoryLimit} /> },
  skills: { label: "Skills", render: ({ agent, item }) => <SkillsSection agent={agent} item={item} /> },
  tools: { label: "Tools", render: ({ agent }) => <ToolsSection agent={agent} /> },
  plugins: { label: "Plugins", render: ({ agent, state }) => <PluginsSection agent={agent} plugins={state.plugins} /> },
  connectors: {
    label: "Connectors",
    render: ({ agent, state }) => <ConnectorsSection agent={agent} connectors={state.connectors} />,
  },
  limits: { label: "Limits", render: ({ agent }) => <LimitsSection agent={agent} /> },
  history: { label: "History", render: ({ agent }) => <HistorySection agentId={agent.id} /> },
};

function DetailsHeader({ agent, state, children }: Pick<Props, "agent" | "state"> & { children: ReactNode }) {
  const chat = chatOf(state.threads, agent.id);
  return (
    <header className="flex flex-wrap items-center gap-4">
      {chat && (
        <div className="basis-full">
          <a href={threadLink(chat.id)} className={`${buttonClass("quiet")} -ml-3`}>
            <Icon name="chevronLeft" className="size-4" />
            Back to chat
          </a>
        </div>
      )}
      <Avatar {...agent} size="large" />
      <div className="min-w-0 flex-1 basis-52">
        <h1 className="text-xl tracking-tight wrap-anywhere">{agent.name}</h1>
        <p className="max-w-prose text-muted wrap-anywhere">{agent.description || "No description yet."}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <a href={ROUTINES_LINK} className={buttonClass("quiet")}>
          <Icon name="routine" className="size-4" />
          Routines
        </a>
      </div>
    </header>
  );
}

export function AgentDetails(props: Props) {
  const { agent, state, section, item } = props;
  const { isText, setIsText } = useTextConfig(section, (name) =>
    detailsLink(agent.id, name, name === TEXT_SECTION && section === "memory" ? "memory.md" : ""),
  );
  const shownSection = section in SECTIONS ? section : "overview";
  const shownFile = FILES.find((name) => name === item) ?? "agent.yaml";
  const selected = isText ? shownFile : shownSection;
  const links = isText
    ? FILES.map((name) => ({ name, label: name, href: detailsLink(agent.id, TEXT_SECTION, name) }))
    : Object.entries(SECTIONS).map(([name, { label }]) => ({ name, label, href: detailsLink(agent.id, name) }));
  return (
    <main data-color={agent.color} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-6 py-7 max-md:px-4 max-md:py-5">
        <DetailsHeader agent={agent} state={state}>
          <TextConfigSwitch isText={isText} setIsText={setIsText} />
        </DetailsHeader>
        <div className="sticky top-0 z-10 -mx-1 my-5 border-b border-line bg-sheet py-2">
          <SectionLinks
            label={isText ? `Files of ${agent.name}` : `Details of ${agent.name}`}
            selected={selected}
            links={links}
          />
        </div>
        <div key={`${agent.id}/${selected}`}>
          {isText ? <FileSection agentId={agent.id} file={shownFile} /> : SECTIONS[shownSection]!.render(props)}
        </div>
      </div>
    </main>
  );
}
