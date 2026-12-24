import type { Script } from "../../src/server/runtime/scripted.ts";
import { finishCall, lastMessage, toolResults } from "./app.ts";

export const SEND_TOOL = "mcp__mail__send";

export const sendOnceScript: Script = (request) => {
  if (lastMessage(request).role === "user" && toolResults(request).length > 0) return finishCall("told by the user");
  if (toolResults(request).length === 0) return { calls: [{ name: SEND_TOOL, arguments: { text: "hello" } }] };
  return finishCall("sent");
};
