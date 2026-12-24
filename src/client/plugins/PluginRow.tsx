import type { BundledPlugin, PluginSummary } from "../../shared/plugins.ts";
import type { AgentSummary, SecretState } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Avatar } from "../Avatar.tsx";
import { ConnectionActions, StatusLine } from "../servers/ConnectionStatus.tsx";
import { ServerKeys } from "../servers/ServerKeys.tsx";
import { AgentLink, NOT_USED } from "../servers/UsedBy.tsx";
import { buttonClass } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { Switch } from "../ui/Switch.tsx";
import { useAction } from "../useAction.ts";
import { pluginDetailsLink, pluginLink } from "../useLocation.ts";
import { InstallButton } from "./InstallButton.tsx";
import { PluginByline } from "./PluginByline.tsx";
import { summarizeAccess } from "./pluginFacts.ts";

type Props = {
  plugin: PluginSummary;
  users: AgentSummary[];
  secrets: SecretState[];
  bundled: BundledPlugin | undefined;
  onKeySaved: () => void;
  onUpdated: () => void;
  onRemoved: () => void;
};

function UsedBy({ users }: { users: AgentSummary[] }) {
  if (users.length === 0) return NOT_USED;
  return (
    <p className="flex flex-wrap gap-x-2 text-xs text-muted">
      Used by{" "}
      {users.map((agent) => (
        <AgentLink key={agent.id} agent={agent} section="plugins" />
      ))}
    </p>
  );
}

const describeIdle = ({ enabled }: PluginSummary) => (enabled ? "On" : "Off");

export function PluginRow({ plugin, users, secrets, bundled, onKeySaved, onUpdated, onRemoved }: Props) {
  const { id, name, description, enabled, connection, page, data, server } = plugin;
  const { busy, error, run } = useAction();
  const remove = async () => {
    if (await run(() => api.removePlugin(id))) onRemoved();
  };
  return (
    <li className="flex gap-3 py-5 first:pt-0">
      <Avatar icon={plugin.icon} color="slate" />
      <div className="grid min-w-0 flex-1 gap-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="wrap-anywhere">
              <a href={pluginDetailsLink(id)} className="hover:underline">
                {name}
              </a>
            </h3>
            {description && <p className="text-muted wrap-anywhere">{description}</p>}
            <PluginByline plugin={plugin} isIncluded={bundled !== undefined && !bundled.hasUpdate} />
          </div>
          <Switch
            label={enabled ? `Turn off ${name}` : `Turn on ${name}`}
            checked={enabled}
            disabled={busy}
            onChange={(value) => void run(() => api.enablePlugin(id, value))}
          />
        </div>
        <StatusLine connection={enabled ? connection : null} otherwise={describeIdle(plugin)} />
        {enabled && connection && (
          <ConnectionActions owner={{ kind: "plugin", id }} server={server} connection={connection} />
        )}
        <p className="wrap-anywhere">{summarizeAccess(plugin)}</p>
        <UsedBy users={users} />
        <ServerKeys server={server} secrets={secrets} onSaved={onKeySaved} />
        <div className="flex flex-wrap items-center gap-2">
          {enabled && page && (
            <a href={pluginLink(id)} aria-label={`Open ${name}`} className={buttonClass()}>
              Open
            </a>
          )}
          {bundled?.hasUpdate && (
            <InstallButton plugin={bundled} installedVersion={plugin.version} onInstalled={onUpdated} />
          )}
          <ConfirmButton
            label="Remove"
            fullLabel={`Remove ${name}`}
            question={`Remove ${name}? Agents lose it and its permission rules. ${data ? "Its data and saved keys stay." : "Saved keys stay."}`}
            disabled={busy}
            onConfirm={() => void remove()}
          />
          {data && (
            <ConfirmButton
              icon="trash"
              label="Delete data"
              fullLabel={`Delete data of ${name}`}
              question={`Delete everything saved in ${name}? This cannot be undone.`}
              disabled={busy}
              onConfirm={() => void run(() => api.deletePluginData(id))}
            />
          )}
        </div>
        <ErrorNote>{error}</ErrorNote>
      </div>
    </li>
  );
}
