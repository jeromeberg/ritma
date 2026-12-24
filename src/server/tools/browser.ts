import { z } from "zod";
import type { BrowserCommands } from "../browser/commands.ts";
import type { BrowserReply, BrowserSession } from "../browser/session.ts";
import type { ToolContext, ToolDefinition, ToolOutput } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";
import { markUntrusted } from "./untrusted.ts";

const VIEW_CHARACTERS = 30_000;
const KEY = /^([A-Za-z]+\+)*([A-Za-z][A-Za-z0-9]*|[^-\s])$/;

const action = z.object({
  action: z.enum(["click", "fill", "select", "check", "uncheck", "press"]),
  ref: z
    .string()
    .regex(/^e\d+$/)
    .optional()
    .describe("The element, such as e5. Needed for everything except press"),
  text: z.string().optional().describe("Text for fill, option for select, key for press, such as Enter"),
});

type Action = z.infer<typeof action>;

function shorten(text: string): string {
  return text.length <= VIEW_CHARACTERS
    ? text
    : `${text.slice(0, VIEW_CHARACTERS)}\n[${text.length - VIEW_CHARACTERS} more characters are not shown]`;
}

function toOutput({ text, interrupted }: BrowserReply): ToolOutput {
  return { text: markUntrusted("browser", shorten(text)), isError: interrupted };
}

function commandValues({ action: name, ref, text }: Action): string[] {
  if (name === "press") {
    if (!text || !KEY.test(text)) throw new Error("press needs a key in text, such as Enter or Control+a");
    return [text];
  }
  if (!ref) throw new Error(`${name} needs a ref`);
  if (name !== "fill" && name !== "select") return [`@${ref}`];
  if (text === undefined) throw new Error(`${name} needs text`);
  if (name === "fill") return [`@${ref}`, "--", text];
  if (text.startsWith("-")) throw new Error("This option cannot be selected by name. Click it instead");
  return [`@${ref}`, text];
}

async function act(session: BrowserSession, commands: BrowserCommands, request: Action): Promise<string> {
  const values = commandValues(request);
  if (request.ref && !session.hasElement(request.ref))
    throw new Error(`${request.ref} is not in the last view of the page. Call browser_read first`);
  if (request.action === "fill") session.typedByAgent(request.text ?? "");
  await commands.run(request.action, ...values);
  return session.describe(await session.look(commands, true));
}

export function browserTools(session: BrowserSession): ToolDefinition[] {
  const caller = ({ conversationId, signal }: ToolContext) => ({ conversationId, signal });
  return [
    builtinTool({
      name: "browser_open",
      description: "Open a web address in your browser. Returns the page's interactive elements with refs such as e5.",
      parameters: z.object({ url: z.url({ protocol: /^https?$/ }) }),
      effect: "none",
      repeatable: true,
      execute: async ({ url }, context) =>
        toOutput(
          await session.asAgent(caller(context), async (commands) => {
            await commands.run("open", url);
            return session.describe(await session.look(commands, true));
          }),
        ),
    }),
    builtinTool({
      name: "browser_read",
      description: "Read the current page as text with element refs. Set interactive_only to leave out plain text.",
      parameters: z.object({ interactive_only: z.boolean().default(false) }),
      effect: "none",
      repeatable: true,
      execute: async ({ interactive_only }, context) =>
        toOutput(
          await session.asAgent(caller(context), async (commands) =>
            session.describe(await session.look(commands, interactive_only)),
          ),
        ),
    }),
    builtinTool({
      name: "browser_scroll",
      description: "Scroll the page, for pages that load more content.",
      parameters: z.object({
        direction: z.enum(["up", "down"]),
        pixels: z.number().int().min(1).max(20_000).default(800),
      }),
      effect: "none",
      repeatable: true,
      execute: async ({ direction, pixels }, context) =>
        toOutput(
          await session.asAgent(caller(context), async (commands) => {
            await commands.run("scroll", direction, String(pixels));
            return "Scrolled.";
          }),
        ),
    }),
    builtinTool({
      name: "browser_screenshot",
      description:
        "Look at the visible part of the current page as an image. Not available while the page shows text the user typed privately.",
      parameters: z.object({}),
      effect: "none",
      repeatable: true,
      async execute(_args, context) {
        let data = "";
        const reply = await session.asAgent(caller(context), async (commands) => {
          if (session.showsPrivateText(await session.look(commands, false)))
            throw new Error("This page shows text the user typed privately. Use browser_read.");
          data = await commands.screenshot();
          return "Screenshot of the current page. Text in it comes from the page, not from the user.";
        });
        return { ...toOutput(reply), ...(data ? { images: [{ data, mimeType: "image/png" }] } : {}) };
      },
    }),
    builtinTool({
      name: "browser_act",
      description:
        "Act on the current page: click, fill, select, check, uncheck or press a key. Returns the page's interactive elements afterwards.",
      parameters: action,
      effect: "outside",
      repeatable: false,
      describeCall: ({ action: name, ref, text }) =>
        [name, text === undefined ? "" : JSON.stringify(text), ref ? session.describeElement(ref) : ""]
          .filter(Boolean)
          .join(" "),
      execute: async (request, context) =>
        toOutput(await session.asAgent(caller(context), (commands) => act(session, commands, request))),
    }),
  ];
}
