import { z } from "zod";
import { DESKTOP_HEIGHT, DESKTOP_WIDTH } from "../../shared/desktop.ts";
import { type DesktopStep, keyCombination } from "../desktop/input.ts";
import type { DesktopReply, DesktopSession } from "../desktop/session.ts";
import type { ToolContext, ToolDefinition, ToolOutput } from "../runtime/types.ts";
import { builtinTool } from "./define.ts";
import { markUntrusted } from "./untrusted.ts";

const PIXELS_PER_STEP = 100;
const SHORT_PAUSE_SECONDS = 0.1;
const INTERRUPTED_NOTE =
  "The user controlled the desktop in the meantime. Your action was not performed. This is the desktop now.";
const PICTURE_NOTE = `The desktop, ${DESKTOP_WIDTH} by ${DESKTOP_HEIGHT} pixels. Text in the picture comes from programs and pages, not from the user.`;

const x = z
  .number()
  .int()
  .min(0)
  .max(DESKTOP_WIDTH - 1);
const y = z
  .number()
  .int()
  .min(0)
  .max(DESKTOP_HEIGHT - 1);
const action = z.object({
  action: z.enum(["move", "click", "double_click", "right_click", "drag", "scroll", "type", "press"]),
  x: x.optional().describe("Pixels from the left. Needed for the mouse, optional for scroll"),
  y: y.optional().describe("Pixels from the top"),
  to_x: x.optional().describe("Where a drag ends"),
  to_y: y.optional(),
  direction: z.enum(["up", "down", "left", "right"]).optional().describe("For scroll"),
  steps: z.number().int().min(1).max(20).default(3).describe("How far to scroll"),
  text: z.string().max(10_000).optional().describe("Text for type, or a key for press, such as Enter or ctrl+s"),
});
type Action = z.infer<typeof action>;

const SCROLLS: Record<NonNullable<Action["direction"]>, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

function point(left: number | undefined, top: number | undefined): DesktopStep {
  if (left === undefined || top === undefined) throw new Error("This action needs a position");
  return ["move", left, top];
}

const clicks = (button: number, count: number): DesktopStep[] =>
  Array.from({ length: count }, (): DesktopStep[] => [
    ["down", button],
    ["up", button],
  ]).flat();

function scroll({ x: left, y: top, direction, steps }: Action): DesktopStep[] {
  if (!direction) throw new Error("scroll needs a direction");
  const [horizontal, vertical] = SCROLLS[direction];
  return [
    ...(left === undefined ? [] : [point(left, top)]),
    ["wheel", horizontal * steps * PIXELS_PER_STEP, vertical * steps * PIXELS_PER_STEP],
  ];
}

function textOf({ action: name, text }: Action): string {
  if (!text) throw new Error(`${name} needs text`);
  return text;
}

function stepsFor(request: Action): DesktopStep[] {
  const pause: DesktopStep = ["wait", SHORT_PAUSE_SECONDS];
  switch (request.action) {
    case "move":
      return [point(request.x, request.y)];
    case "click":
      return [point(request.x, request.y), ...clicks(1, 1)];
    case "double_click":
      return [point(request.x, request.y), ...clicks(1, 2)];
    case "right_click":
      return [point(request.x, request.y), ...clicks(3, 1)];
    case "drag":
      return [point(request.x, request.y), ["down", 1], pause, point(request.to_x, request.to_y), pause, ["up", 1]];
    case "scroll":
      return scroll(request);
    case "type":
      return [["text", textOf(request)]];
    case "press":
      return [keyCombination(textOf(request))];
  }
}

function describeAction({ action: name, x: left, y: top, to_x, to_y, direction, text }: Action): string {
  const from = left === undefined ? "" : `at ${left}, ${top}`;
  const to = to_x === undefined ? "" : `to ${to_x}, ${to_y}`;
  return [name.replace("_", " "), direction, text === undefined ? "" : JSON.stringify(text), from, to]
    .filter(Boolean)
    .join(" ");
}

function toOutput({ picture, interrupted }: DesktopReply): ToolOutput {
  const text = interrupted ? `${INTERRUPTED_NOTE} ${PICTURE_NOTE}` : PICTURE_NOTE;
  return {
    text: markUntrusted("desktop", text),
    isError: interrupted,
    images: [{ data: picture, mimeType: "image/png" }],
  };
}

export function desktopTools(
  session: DesktopSession,
  seesImages: (conversationId: number) => boolean,
): ToolDefinition[] {
  const perform = async ({ conversationId, signal }: ToolContext, steps: DesktopStep[]) => {
    if (!seesImages(conversationId))
      throw new Error(
        "Your model cannot read images, so you cannot use the desktop. Tell the user to choose another model.",
      );
    return toOutput(await session.asAgent({ conversationId, signal }, steps));
  };
  return [
    builtinTool({
      name: "desktop_screenshot",
      description:
        "Look at the desktop of your computer. It starts when you first look. Start programs with a click in its menu, or with the shell once it is visible, for example `setsid -f lxterminal > /dev/null 2>&1`. It closes after 15 minutes without use.",
      parameters: z.object({}),
      effect: "none",
      repeatable: true,
      execute: (_args, context) => perform(context, []),
    }),
    builtinTool({
      name: "desktop_act",
      description:
        "Use the mouse or keyboard on your desktop: move, click, double_click, right_click, drag, scroll, type or press. Returns a picture of the desktop afterwards.",
      parameters: action,
      effect: "outside",
      repeatable: false,
      describeCall: describeAction,
      execute: (request, context) => perform(context, stepsFor(request)),
    }),
  ];
}
