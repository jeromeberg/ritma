import { z } from "zod";

const position = z.number().min(0).max(10_000);
const modifiers = z.number().int().min(0).max(15).default(0);

export const userInput = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("mouse"),
    action: z.enum(["mousePressed", "mouseReleased", "mouseMoved", "mouseWheel"]),
    x: position,
    y: position,
    modifiers,
    button: z.enum(["none", "left", "middle", "right"]).default("none"),
    clickCount: z.number().int().min(0).max(3).default(0),
    deltaX: z.number().default(0),
    deltaY: z.number().default(0),
  }),
  z.object({
    type: z.literal("key"),
    key: z.string().max(40),
    code: z.string().max(40),
    keyCode: z.number().int().min(0).max(255),
    text: z.string().max(4).optional(),
    modifiers,
  }),
  z.object({ type: z.literal("text"), text: z.string().max(10_000) }),
]);

export type UserInput = z.infer<typeof userInput>;
