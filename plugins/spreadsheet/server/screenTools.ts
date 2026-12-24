import { getSupportedLocales, UserModel } from "@ironcalc/nodejs";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { answer, ONLY_FOR_THE_SCREEN } from "../../common/server/results.ts";
import { decodeFile, exportFile, importFile, type Region } from "./files.ts";
import { type Library, MissingSpreadsheet } from "./library.ts";
import type { Workbooks } from "./workbooks.ts";

const id = z.string();
const region = { locale: z.string(), timeZone: z.string() };

function supportedRegion({ locale, timeZone }: Region): Region {
  const supported = getSupportedLocales();
  const language = locale.split("-")[0] ?? "";
  const known = [locale, language].find((candidate) => supported.includes(candidate)) ?? "en";
  try {
    new UserModel("Check", known, timeZone, "en");
    return { locale: known, timeZone };
  } catch {
    return { locale: known, timeZone: "UTC" };
  }
}

function orMissing(work: () => object) {
  try {
    return answer(work());
  } catch (error) {
    if (error instanceof MissingSpreadsheet) return answer({ revision: "", isMissing: true });
    throw error;
  }
}

export function registerScreenTools(server: McpServer, library: Library, workbooks: Workbooks): void {
  server.registerTool(
    "screen_open",
    { inputSchema: { id }, annotations: { readOnlyHint: true }, _meta: ONLY_FOR_THE_SCREEN },
    ({ id }) => answer(workbooks.opened(id)),
  );

  server.registerTool(
    "screen_pull",
    { inputSchema: { id, revision: z.string() }, annotations: { readOnlyHint: true }, _meta: ONLY_FOR_THE_SCREEN },
    ({ id, revision }) => orMissing(() => workbooks.pull(id, revision)),
  );

  server.registerTool(
    "screen_push",
    {
      inputSchema: { id, revision: z.string(), change: z.string(), changeId: z.string().min(8).max(64) },
      _meta: ONLY_FOR_THE_SCREEN,
    },
    ({ id, revision, change, changeId }) =>
      orMissing(() => workbooks.push(id, { revision, change: decodeFile(change), changeId })),
  );

  server.registerTool(
    "screen_create",
    { inputSchema: { name: z.string(), ...region }, _meta: ONLY_FOR_THE_SCREEN },
    ({ name, ...wanted }) => {
      const { locale, timeZone } = supportedRegion(wanted);
      return answer(workbooks.create(library.freeName(name), new UserModel("New", locale, timeZone, "en")));
    },
  );

  server.registerTool(
    "screen_rename",
    { inputSchema: { id, name: z.string() }, _meta: ONLY_FOR_THE_SCREEN },
    ({ id, name }) => answer(workbooks.rename(id, name)),
  );

  server.registerTool("screen_duplicate", { inputSchema: { id }, _meta: ONLY_FOR_THE_SCREEN }, ({ id }) =>
    answer(workbooks.duplicate(id)),
  );

  server.registerTool("screen_delete", { inputSchema: { id }, _meta: ONLY_FOR_THE_SCREEN }, ({ id }) => {
    workbooks.remove(id);
    return answer({});
  });

  server.registerTool(
    "screen_import",
    { inputSchema: { name: z.string(), data: z.string(), ...region }, _meta: ONLY_FOR_THE_SCREEN },
    ({ name, data, ...wanted }) => answer(importFile(library, workbooks, { name, data }, supportedRegion(wanted))),
  );

  server.registerTool(
    "screen_export",
    {
      inputSchema: { id, format: z.enum(["xlsx", "csv"]), worksheet: z.number().int().min(0).optional() },
      annotations: { readOnlyHint: true },
      _meta: ONLY_FOR_THE_SCREEN,
    },
    ({ id, format, worksheet }) => {
      const { name, bytes } = exportFile(library, workbooks, id, format, worksheet ?? 0);
      return answer({ name, data: Buffer.from(bytes).toString("base64") });
    },
  );
}
