import { type ReactNode, useState } from "react";
import type { PluginSummary } from "../../shared/plugins.ts";
import type { AgentSummary, ThreadSummary } from "../../shared/types.ts";
import type { OpenForm } from "../commands.ts";
import { type Tab, Tabs } from "../ui/Tabs.tsx";
import { BrowserTab } from "./BrowserTab.tsx";
import { DesktopTab } from "./DesktopTab.tsx";
import { FilesTab } from "./FilesTab.tsx";
import { PluginTab } from "./PluginTab.tsx";
import { RoutinesTab } from "./RoutinesTab.tsx";
import { TerminalTab } from "./TerminalTab.tsx";
import { ThreadsTab } from "./ThreadsTab.tsx";

type OwnTab = "threads" | "routines" | "files" | "browser" | "desktop" | "terminal";
type PluginTabName = `plugin:${string}`;
export type PanelTab = OwnTab | PluginTabName;
type Props = { agent: AgentSummary; plugins: PluginSummary[]; threads: ThreadSummary[]; selectedThread: string | undefined; tab: PanelTab; onTab: (tab: PanelTab) => void; openForm: OpenForm };

export const isAlwaysShown = (tab: PanelTab) => tab === "threads" || tab === "routines";

const MAX_PLUGIN_TABS = 2;

const tabName = (pluginId: string): PluginTabName => `plugin:${pluginId}`;

function pluginTabs(pages: PluginSummary[], tab: PanelTab): Partial<Record<PluginTabName, Tab>> {
  if (pages.length <= MAX_PLUGIN_TABS) return Object.fromEntries(pages.map(({ id, name, icon }) => [tabName(id), { label: name, picture: icon }]));
  const shown = pages.find(({ id }) => tabName(id) === tab) ?? pages[0]!;
  return { [tabName(shown.id)]: { label: "Plugins", icon: "puzzle" } };
}

function ownTabs(agent: AgentSummary, threads: ThreadSummary[]): Partial<Record<OwnTab, Tab>> {
  return {
    threads: { label: "Threads", icon: "threads", count: threads.filter(({ status }) => status !== "done").length },
    routines: { label: "Routines", icon: "routine", count: agent.routines.filter(({ enabled }) => enabled).length },
    ...(agent.workspaceChanges === null ? {} : { files: { label: "Files", icon: "folder" } }),
    ...(agent.browser ? { browser: { label: "Browser", icon: "browser" } } : {}),
    ...(agent.desktop ? { desktop: { label: "Desktop", icon: "desktop" } } : {}),
    ...(agent.terminal ? { terminal: { label: "Terminal", icon: "terminal" } } : {}),
  };
}

export function SidePanel({ agent, plugins, threads, selectedThread, tab, onTab, openForm }: Props) {
  const [enlarged, setEnlarged] = useState(false);
  const pages = plugins.filter(({ id, enabled, page }) => enabled && page && agent.plugins.includes(id));
  const tabs: Partial<Record<PanelTab, Tab>> = { ...ownTabs(agent, threads), ...pluginTabs(pages, tab) };
  const shown = tabs[tab] ? tab : "threads";
  const width = !isAlwaysShown(shown) && enlarged ? "lg:w-[min(64rem,58vw)]" : "lg:w-80";
  const enlarging = { enlarged, onEnlarge: setEnlarged };
  const workThread = threads.find(({ id }) => id === selectedThread);
  const startFolder = workThread ? `threads/${workThread.id}` : "chat";
  const shownPlugin = pages.find(({ id }) => tabName(id) === shown);
  const content: Record<OwnTab, () => ReactNode> = {
    threads: () => <ThreadsTab key={agent.id} threads={threads} selectedThread={selectedThread} onNewThread={() => openForm({ kind: "thread" })} />,
    routines: () => <RoutinesTab agent={agent} plugins={plugins} onNewRoutine={() => openForm({ kind: "routine", task: "" })} />,
    files: () => <FilesTab key={`${agent.id}/${startFolder}`} agent={agent} plugins={plugins} startFolder={startFolder} {...enlarging} />,
    browser: () => <BrowserTab key={agent.id} agent={agent} {...enlarging} />,
    desktop: () => <DesktopTab key={agent.id} agent={agent} {...enlarging} />,
    terminal: () => <TerminalTab key={agent.id} agent={agent} startFolder={startFolder} {...enlarging} />,
  };
  return (
    <aside aria-label={`Side panel of ${agent.name}`} className={`flex h-full w-[min(24rem,calc(100vw-2.5rem))] flex-col gap-3 p-3 ${width}`}>
      <Tabs label={`${agent.name} panel`} tabs={tabs} selected={shown} onSelect={onTab} />
      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
        {shownPlugin
          ? <PluginTab key={`${agent.id}/${shownPlugin.id}`} plugin={shownPlugin} choices={pages.length > MAX_PLUGIN_TABS ? pages : []} onChoose={(id) => onTab(tabName(id))} {...enlarging} />
          : content[shown as OwnTab]()}
      </div>
    </aside>
  );
}
