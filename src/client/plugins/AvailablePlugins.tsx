import type { BundledPlugin } from "../../shared/plugins.ts";
import { Avatar } from "../Avatar.tsx";
import { pluginDetailsLink } from "../useLocation.ts";
import { InstallButton } from "./InstallButton.tsx";
import { PluginByline } from "./PluginByline.tsx";

function AvailablePlugin({ plugin, onInstalled }: { plugin: BundledPlugin; onInstalled: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-4 first:pt-0">
      <Avatar icon={plugin.icon} color="slate" />
      <div className="min-w-0 flex-1">
        <h3 className="wrap-anywhere">
          <a href={pluginDetailsLink(plugin.id)} className="hover:underline">
            {plugin.name}
          </a>
        </h3>
        <p className="text-muted wrap-anywhere">{plugin.description}</p>
        <PluginByline plugin={plugin} isIncluded />
      </div>
      <InstallButton plugin={plugin} onInstalled={onInstalled} />
    </li>
  );
}

export function AvailablePlugins({ plugins, onInstalled }: { plugins: BundledPlugin[]; onInstalled: () => void }) {
  if (plugins.length === 0) return null;
  return (
    <section>
      <h2 className="mb-3 text-muted">Available</h2>
      <ul className="divide-y divide-line">
        {plugins.map((plugin) => (
          <AvailablePlugin key={plugin.id} plugin={plugin} onInstalled={onInstalled} />
        ))}
      </ul>
    </section>
  );
}
