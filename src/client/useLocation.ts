import { useEffect, useState } from "react";
import { confirmLeaving } from "./unsavedChanges.ts";

const PAGES = ["board", "quick", "inbox", "bookmarks", "routines", "plugins", "connectors", "new-agent"] as const;

export type Place =
  | { view: "thread"; threadId: string; inspecting: boolean; messageId: number | null }
  | { view: "details"; agentId: string; section: string; item: string }
  | { view: "general"; section: string }
  | { view: "plugin"; id: string; threadId: string }
  | { view: "plugin-draft" | "plugin-details"; id: string }
  | { view: (typeof PAGES)[number] | "home" };

function parsePlace(hash: string): Place {
  const [view, id = "", mode = "", item = ""] = hash.replace(/^#\/?/, "").split("/");
  if (view === "thread" && id)
    return { view, threadId: id, inspecting: mode === "inspect", messageId: mode === "message" ? Number(item) : null };
  if (view === "details" && id) return { view, agentId: id, section: mode, item };
  if (view === "plugin" && id) return { view, id, threadId: mode };
  if ((view === "plugin-draft" || view === "plugin-details") && id) return { view, id };
  if (view === "general") return { view, section: id };
  return { view: PAGES.find((page) => page === view) ?? "home" };
}

export const threadLink = (threadId: string, inspecting = false) =>
  `#/thread/${threadId}${inspecting ? "/inspect" : ""}`;
export const messageLink = (threadId: string, messageId: number) => `#/thread/${threadId}/message/${messageId}`;
export const detailsLink = (agentId: string, section = "", item = "") =>
  ["#/details", agentId, section, item].filter(Boolean).join("/");
export const generalLink = (section = "") => `#/general${section && `/${section}`}`;
export const QUICK_CHAT_LINK = "#/quick";
export const BOARD_LINK = "#/board";
export const INBOX_LINK = "#/inbox";
export const ROUTINES_LINK = "#/routines";
export const PLUGINS_LINK = "#/plugins";
export const CONNECTORS_LINK = "#/connectors";
export const pluginLink = (pluginId: string, threadId = "") => `#/plugin/${pluginId}${threadId && `/${threadId}`}`;
export const pluginDetailsLink = (pluginId: string) => `#/plugin-details/${pluginId}`;
export const pluginDraftLink = (draftId: string) => `#/plugin-draft/${draftId}`;
export const BOOKMARKS_LINK = "#/bookmarks";
export const TEXT_SECTION = "text";
export const NEW_SKILL_ITEM = "~new";
export const NEW_AGENT_LINK = "#/new-agent";

export function go(link: string) {
  if (confirmLeaving()) location.hash = link;
}

export function usePlace(): Place {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener("hashchange", update);
    return () => removeEventListener("hashchange", update);
  }, []);
  return parsePlace(hash);
}
