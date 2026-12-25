import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { answer, answerRemembered, ONLY_FOR_THE_SCREEN } from "../../common/server/results.ts";
import { WEEKDAYS } from "../shared/protocol.ts";
import type { Planner } from "./planner.ts";

const id = z.string();
const scope = z.enum(["this", "all"]);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
const name = z.string().trim().min(1, "Enter a name.").max(100);
const settings = z.object({ id: id.optional(), name, color, access: z.record(z.string(), z.enum(["view", "edit"])) });
const repeat = z.object({
  every: z.enum(["day", "week", "month", "year"]),
  interval: z.number().int().min(1).max(999),
  weekdays: z.array(z.enum(WEEKDAYS)).min(1).optional(),
  until: z.iso.date().optional(),
  count: z.number().int().min(1).max(999).optional(),
});
const content = z.object({
  title: z.string().trim().min(1, "Enter a title.").max(500),
  start: z.string(),
  end: z.string(),
  isAllDay: z.boolean(),
  location: z.string().max(1_000),
  notes: z.string().max(20_000),
  repeat: z.union([repeat, z.literal("custom")]).nullable(),
});
const reading = { annotations: { readOnlyHint: true }, _meta: ONLY_FOR_THE_SCREEN };
const onlyRemembered = z.boolean().optional();
const changing = { _meta: ONLY_FOR_THE_SCREEN };

export function registerScreenTools(server: McpServer, planner: Planner): void {
  server.registerTool(
    "screen_overview",
    { ...reading, inputSchema: { timeZone: z.string(), onlyRemembered } },
    async ({ timeZone, onlyRemembered }) => {
      if (onlyRemembered) return answerRemembered(planner.overview(timeZone));
      await planner.refresh();
      return answer(planner.overview(timeZone));
    },
  );

  server.registerTool(
    "screen_events",
    { ...reading, inputSchema: { from: z.iso.date(), to: z.iso.date(), onlyRemembered } },
    async ({ onlyRemembered, ...range }) =>
      onlyRemembered ? answerRemembered(planner.rememberedList(range)) : answer(await planner.listShown(range)),
  );

  server.registerTool(
    "screen_connect",
    {
      ...changing,
      inputSchema: {
        kind: z.enum(["icloud", "caldav"]),
        user: z.string().trim().min(1, "Enter the account."),
        server: z.string().trim(),
        password: z.string().min(1, "Enter the password."),
      },
    },
    async (account) => {
      await planner.connect(account);
      return answer({});
    },
  );

  server.registerTool("screen_disconnect", { ...changing, inputSchema: { id } }, ({ id }) => {
    planner.disconnect(id);
    return answer({});
  });

  server.registerTool("screen_save_calendar", { ...changing, inputSchema: { settings } }, ({ settings }) =>
    answer({ id: planner.saveCalendar(settings) }),
  );

  server.registerTool(
    "screen_show_calendar",
    { ...changing, inputSchema: { id, isHidden: z.boolean() } },
    ({ id, isHidden }) => {
      planner.registry.changeCalendar(id, { isHidden });
      return answer({});
    },
  );

  server.registerTool("screen_remove_calendar", { ...changing, inputSchema: { id } }, ({ id }) => {
    planner.removeCalendar(id);
    return answer({});
  });

  server.registerTool(
    "screen_create_event",
    { ...changing, inputSchema: { calendar: id, content } },
    async ({ calendar, content }) => answer(await planner.create(calendar, content)),
  );

  server.registerTool(
    "screen_change_event",
    { ...changing, inputSchema: { id, scope, change: content.partial() } },
    async ({ id, scope, change }) => {
      await planner.change(id, scope, change);
      return answer({});
    },
  );

  server.registerTool("screen_delete_event", { ...changing, inputSchema: { id, scope } }, async ({ id, scope }) => {
    await planner.remove(id, scope);
    return answer({});
  });
}
