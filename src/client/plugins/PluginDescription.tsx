import type { BundledPlugin, PluginDetails, PluginSummary } from "../../shared/plugins.ts";
import { api, bundledBase, pluginBase } from "../api.ts";
import { buttonClass } from "../ui/Button.tsx";
import { ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { Page } from "../ui/Page.tsx";
import { useLoaded } from "../useLoaded.ts";
import { pluginLink, PLUGINS_LINK } from "../useLocation.ts";
import { FactList } from "./FactList.tsx";
import { InstallButton } from "./InstallButton.tsx";
import { PluginByline } from "./PluginByline.tsx";
import { FileList, ToolList } from "./PluginContents.tsx";
import { factsOf } from "./pluginFacts.ts";
import { PluginReadme } from "./PluginReadme.tsx";
import { PluginTitle } from "./PluginTitle.tsx";

type Loaded = { bundled: BundledPlugin | undefined; details: PluginDetails | undefined };

async function loadPlugin(id: string, isInstalled: boolean): Promise<Loaded> {
  const bundled = (await api.bundledPlugins()).find((plugin) => plugin.id === id);
  if (isInstalled) return { bundled, details: await api.pluginDetails(id) };
  return { bundled, details: bundled && (await api.bundledPluginDetails(id)) };
}

function describeNoTools({ server }: PluginSummary | BundledPlugin, isInstalled: boolean): string {
  if (!server) return "It gives agents no tools.";
  return isInstalled
    ? "The list appears here while the plugin is running."
    : "The list appears here once the plugin is installed.";
}

function Website({ address }: { address: string }) {
  return (
    <a
      href={address}
      target="_blank"
      rel="noreferrer noopener"
      className="text-tone underline underline-offset-2 wrap-anywhere"
    >
      {new URL(address).host}
    </a>
  );
}

export function PluginDescription({ id, plugins }: { id: string; plugins: PluginSummary[] }) {
  const installed = plugins.find((plugin) => plugin.id === id);
  const { data, error, refresh } = useLoaded(
    () => loadPlugin(id, installed !== undefined),
    JSON.stringify([installed?.version, installed?.viewVersion, installed?.connection?.status]),
  );
  const plugin = installed ?? data?.bundled;
  if (!data)
    return (
      <Page title={plugin?.name ?? "Plugin"}>
        <LoadingNote error={error} />
      </Page>
    );
  const { bundled, details } = data;
  if (!plugin || !details)
    return (
      <Page title="This plugin is not installed">
        See{" "}
        <a className="text-tone underline underline-offset-2" href={PLUGINS_LINK}>
          Plugins
        </a>{" "}
        for the ones you have.
      </Page>
    );
  const isIncluded = bundled !== undefined && !bundled.hasUpdate;
  return (
    <Page
      title={<PluginTitle plugin={plugin} />}
      lead={plugin.description}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {installed?.enabled && installed.page && (
            <a href={pluginLink(id)} className={buttonClass()}>
              Open
            </a>
          )}
          {bundled && (!installed || bundled.hasUpdate) && (
            <InstallButton plugin={bundled} installedVersion={installed?.version} onInstalled={refresh} />
          )}
        </div>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
        <div className="grid gap-1">
          <PluginByline plugin={plugin} isIncluded={isIncluded} />
          {plugin.website && (
            <p>
              <Website address={plugin.website} />
            </p>
          )}
          {!isIncluded && plugin.author && (
            <p className="text-xs text-muted">The plugin states its author itself. The app cannot check it.</p>
          )}
        </div>
        <ErrorNote>{error}</ErrorNote>
        {details.readme !== null && (
          <PluginReadme
            name={plugin.name}
            readme={details.readme}
            base={installed ? pluginBase(id) : bundledBase(id)}
            files={details.files}
          />
        )}
        <section>
          <h2 className="mb-2 text-base">What it may do</h2>
          <FactList facts={factsOf(plugin)} />
        </section>
        <section>
          <h2 className="mb-2 text-base">Tools for agents</h2>
          {details.tools.length === 0 && (
            <p className="text-muted">{describeNoTools(plugin, installed !== undefined)}</p>
          )}
          <ToolList tools={details.tools} />
        </section>
        <section>
          <h2 className="mb-2 text-base">Files</h2>
          <FileList files={details.files} />
        </section>
      </div>
    </Page>
  );
}
