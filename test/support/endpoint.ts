import { json } from "node:stream/consumers";
import type { TestContext } from "node:test";
import { listen } from "./listen.ts";

type Body = { model: string; messages: { role: string; content: string }[] };
type Reply = { text?: string; call?: { name: string; arguments: Record<string, unknown> } };

export const DOLLARS_PER_REPLY = 0.01;

function toChunk({ text, call }: Reply, id: number) {
  const calls = call && [
    {
      index: 0,
      id: `call-${id}`,
      type: "function",
      function: { name: call.name, arguments: JSON.stringify(call.arguments) },
    },
  ];
  return {
    id: String(id),
    object: "chat.completion.chunk",
    model: "small",
    choices: [
      {
        index: 0,
        delta: { role: "assistant", content: text ?? null, tool_calls: calls },
        finish_reason: call ? "tool_calls" : "stop",
      },
    ],
    usage: { prompt_tokens: 9_000, completion_tokens: 1_000, total_tokens: 10_000 },
  };
}

export async function startEndpoint(t: TestContext, reply: (body: Body) => Reply) {
  const requests: { authorization?: string; body: Body }[] = [];
  const origin = await listen(t, async (request, response) => {
    const body = (await json(request)) as Body;
    requests.push({ authorization: request.headers.authorization, body });
    response.setHeader("content-type", "text/event-stream");
    response.end(`data: ${JSON.stringify(toChunk(reply(body), requests.length))}\n\ndata: [DONE]\n\n`);
  });
  const base_url = `${origin}/v1`;
  return {
    requests,
    provider: { base_url, models: [{ id: "small", context_window: 1_000_000, price: { input: 1, output: 1 } }] },
  };
}
