import type { PluginSummary } from "../../shared/plugins.ts";
import { pluginBase } from "../api.ts";
import { Avatar } from "../Avatar.tsx";
import { Button } from "../ui/Button.tsx";
import { Page } from "../ui/Page.tsx";
import { PLUGINS_LINK } from "../useLocation.ts";
import type { PluginChatState } from "./chat/usePluginChat.ts";
import { PluginScreen } from "./screen/PluginScreen.tsx";

const PLUGINS_PAGE = (
  <a className="text-tone underline underline-offset-2" href={PLUGINS_LINK}>
    Plugins
  </a>
);

export function PluginPage({ plugin, chat }: { plugin: PluginSummary | undefined; chat: PluginChatState }) {
  if (!plugin) return <Page title="This plugin is not installed">See {PLUGINS_PAGE} for the ones you have.</Page>;
  if (!plugin.enabled) return <Page title={plugin.name}>This plugin is off. Turn it on in {PLUGINS_PAGE}.</Page>;
  if (!plugin.page)
    return <Page title={plugin.name}>This plugin has no page. See {PLUGINS_PAGE} for what it does.</Page>;
  return (
    <main className="flex min-h-0 flex-1 flex-col md:pb-4">
      <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 py-3">
        <Avatar icon={plugin.icon} color="slate" />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base">{plugin.name}</h1>
          <p className="truncate text-xs text-muted">{plugin.description}</p>
        </div>
        <Button icon="threads" aria-expanded={chat.chat !== undefined} onClick={chat.chat ? chat.close : chat.open}>
          Ask an agent
        </Button>
      </header>
      <PluginScreen
        name={plugin.name}
        base={pluginBase(plugin.id)}
        version={plugin.viewVersion}
        confirm={plugin.confirm}
        changes={plugin.changes}
        agents={plugin.agents}
        onDescribed={chat.describePage}
        onThreadSuggested={chat.startNew}
      />
    </main>
  );
}
