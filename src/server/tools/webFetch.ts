import { z } from "zod";
import type { ToolDefinition } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";
import { type AddressCheck, fetchPublicPage } from "./publicFetch.ts";
import { readableText } from "./readablePage.ts";
import { markUntrusted } from "./untrusted.ts";

const PAGE_CHARACTERS = 30_000;

export function webFetchTool(isAllowed?: AddressCheck): ToolDefinition {
  return builtinTool({
    name: "web_fetch",
    description: "Fetch a public web page as readable text. Long pages come in parts: pass start to continue.",
    parameters: z.object({ url: z.url(), start: z.number().int().min(0).default(0) }),
    effect: "none",
    repeatable: true,
    async execute({ url, start }, { signal }) {
      const page = await fetchPublicPage(url, signal, isAllowed);
      const text = await readableText(page, signal);
      const end = start + PAGE_CHARACTERS;
      const note = end < text.length ? `\n[${text.length - end} more characters; continue with start=${end}]` : "";
      return { text: markUntrusted(page.url, text.slice(start, end)) + note };
    },
  });
}
