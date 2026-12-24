import { useState } from "react";
import type { OpenPage } from "../../../shared/plugins.ts";
import type { Place } from "../../useLocation.ts";

export type PluginChatState = ReturnType<typeof usePluginChat>;

export function usePluginChat(place: Place) {
  const pluginId = place.view === "plugin" ? place.id : undefined;
  const [openFor, setOpenFor] = useState(place.view === "plugin" && place.threadId ? pluginId : undefined);
  const [page, setPage] = useState<OpenPage>();
  return {
    isOpen: pluginId !== undefined && openFor === pluginId,
    setIsOpen: (isOpen: boolean) => setOpenFor(isOpen ? pluginId : undefined),
    page: page?.plugin === pluginId && page?.text ? page : undefined,
    describePage: (text: string) => pluginId && setPage({ plugin: pluginId, text }),
  };
}
