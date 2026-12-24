import { useState } from "react";
import type { OpenPage } from "../../../shared/plugins.ts";
import { type Place, pluginLink } from "../../useLocation.ts";

type Chat = { pluginId: string; task: string; attempt: number };
export type PluginChatState = ReturnType<typeof usePluginChat>;

export function usePluginChat(place: Place) {
  const pluginId = place.view === "plugin" ? place.id : undefined;
  const [opened, setOpened] = useState<Chat | undefined>(
    place.view === "plugin" && place.threadId ? { pluginId: place.id, task: "", attempt: 0 } : undefined,
  );
  const [page, setPage] = useState<OpenPage>();
  const open = (task = "") =>
    pluginId && setOpened((previous) => ({ pluginId, task, attempt: (previous?.attempt ?? 0) + 1 }));
  return {
    chat: opened?.pluginId === pluginId ? opened : undefined,
    open: () => open(),
    close: () => setOpened(undefined),
    startNew: (task?: string) => {
      open(task);
      if (pluginId) location.replace(pluginLink(pluginId));
    },
    page: page?.plugin === pluginId && page?.text ? page : undefined,
    describePage: (text: string) => pluginId && setPage({ plugin: pluginId, text }),
  };
}
