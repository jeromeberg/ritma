import type { Host } from "../../common/view/host.ts";
import { recallWith } from "../../common/view/recallWith.ts";
import type { AccountKind, CalendarSettings, EventContent, EventList, Overview, Scope } from "../shared/protocol.ts";

export type Range = { from: string; to: string };
export type AccountSettings = { kind: AccountKind; user: string; server: string; password: string };
export type Api = ReturnType<typeof createApi>;

export function createApi(host: Host) {
  const { callTool } = host;
  const recall = recallWith(host);
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return {
    host,
    overview: () => callTool<Overview>("screen_overview", { timeZone }),
    events: (range: Range) => callTool<EventList>("screen_events", range),
    recallOverview: () => recall<Overview>("screen_overview", { timeZone }),
    recallEvents: (range: Range) => recall<EventList>("screen_events", range),
    connect: (account: AccountSettings) => callTool("screen_connect", account),
    disconnect: (id: string) => callTool("screen_disconnect", { id }),
    saveCalendar: (settings: CalendarSettings) => callTool<{ id: string }>("screen_save_calendar", { settings }),
    showCalendar: (id: string, isHidden: boolean) => callTool("screen_show_calendar", { id, isHidden }),
    removeCalendar: (id: string) => callTool("screen_remove_calendar", { id }),
    createEvent: (calendar: string, content: EventContent) => callTool("screen_create_event", { calendar, content }),
    changeEvent: (id: string, scope: Scope, change: Partial<EventContent>) =>
      callTool("screen_change_event", { id, scope, change }),
    deleteEvent: (id: string, scope: Scope) => callTool("screen_delete_event", { id, scope }),
  };
}
