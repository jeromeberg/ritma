import { useState } from "react";
import type { PluginSummary } from "../../shared/plugins.ts";
import type { AppState } from "../../shared/types.ts";
import { api } from "../api.ts";
import { EmptyNote, ErrorNote } from "../ui/Notes.tsx";
import { Page } from "../ui/Page.tsx";
import { useLoaded } from "../useLoaded.ts";
import { AvailablePlugins } from "./AvailablePlugins.tsx";
import { DraftNotice } from "./DraftNotice.tsx";
import { PluginRow } from "./PluginRow.tsx";
import { RemovedNote } from "./RemovedNote.tsx";

function WaitingDrafts({ state: { pluginDrafts, agents } }: { state: AppState }) {
  if (pluginDrafts.length === 0) return null;
  return (
    <ul aria-label="Waiting for your review" className="grid gap-3">
      {pluginDrafts.map((draft) => (
        <li key={draft.id} className="rounded-xl bg-attention-soft p-4">
          <DraftNotice draft={draft} agent={agents.find(({ id }) => id === draft.agentId)} />
        </li>
      ))}
    </ul>
  );
}

export function PluginsView({ state }: { state: AppState }) {
  const { plugins, agents } = state;
  const [removed, setRemoved] = useState<PluginSummary>();
  const installedIds = plugins.map(({ id }) => id).join();
  const bundled = useLoaded(api.bundledPlugins, installedIds);
  const secrets = useLoaded(api.secrets, installedIds);
  const available = (bundled.data ?? []).filter(({ id }) => !plugins.some((plugin) => plugin.id === id));
  return (
    <Page title="Plugins" lead="Plugins extend what Ritma can do.">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
        <WaitingDrafts state={state} />
        {removed && <RemovedNote plugin={removed} onClose={() => setRemoved(undefined)} />}
        <ErrorNote>{bundled.error || secrets.error}</ErrorNote>
        {plugins.length === 0 && <EmptyNote>No plugins yet. Install one below, or let an agent build one.</EmptyNote>}
        {plugins.length > 0 && (
          <ul aria-label="Installed plugins" className="divide-y divide-line">
            {plugins.map((plugin) => (
              <PluginRow
                key={plugin.id}
                plugin={plugin}
                users={agents.filter((agent) => agent.plugins.includes(plugin.id))}
                secrets={secrets.data ?? []}
                bundled={bundled.data?.find(({ id }) => id === plugin.id)}
                onKeySaved={secrets.refresh}
                onUpdated={bundled.refresh}
                onRemoved={() => setRemoved(plugin.data ? plugin : undefined)}
              />
            ))}
          </ul>
        )}
        <AvailablePlugins plugins={available} onInstalled={bundled.refresh} />
      </div>
    </Page>
  );
}
