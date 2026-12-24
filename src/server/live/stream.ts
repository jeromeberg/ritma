import { z } from "zod";
import { dockerStream } from "../containers/docker.ts";
import { latestOnly } from "./latestOnly.ts";
import { readLines } from "./lines.ts";

type Frame = { data: string; width: number; height: number };
export type LiveStream = { send(messages: object[]): void; close(): void };
export type StreamHandlers = {
  onFrame(frame: Frame, shown: () => void): void;
  onUrl(url: string, shown: () => void): void;
  onClose(): void;
};

const CLOSE_LIMIT_MS = 1_000;

const streamMessage = z.object({
  type: z.string(),
  seq: z.number().optional(),
  data: z.base64().optional().catch(undefined),
  url: z.string().optional(),
  metadata: z
    .object({ deviceWidth: z.number().positive(), deviceHeight: z.number().positive() })
    .optional()
    .catch(undefined),
  tabs: z
    .array(z.object({ active: z.boolean(), url: z.string() }))
    .optional()
    .catch(undefined),
});

function parseMessage(line: string): Partial<z.infer<typeof streamMessage>> {
  try {
    return streamMessage.safeParse(JSON.parse(line)).data ?? {};
  } catch {
    return {};
  }
}

export function openLiveStream(relayCommand: string[], { onFrame, onUrl, onClose }: StreamHandlers): LiveStream {
  const relay = dockerStream(["exec", "--interactive", ...relayCommand]);
  const send = (messages: object[]) =>
    void relay.stdin.write(messages.map((message) => `${JSON.stringify(message)}\n`).join(""));

  const showFrame = latestOnly<{ frame: Frame; seq: number | undefined }>(({ frame, seq }, shown) =>
    onFrame(frame, () => {
      send([{ type: "ack", seq }]);
      shown();
    }),
  );
  const showUrl = latestOnly(onUrl);
  let url = "";

  const receive = (line: string) => {
    const { type, seq, data, url: opened, metadata, tabs } = parseMessage(line);
    if (type === "frame" && data && metadata) {
      showFrame({ frame: { data, width: metadata.deviceWidth, height: metadata.deviceHeight }, seq });
    }
    const current = type === "url" ? opened : tabs?.find((tab) => tab.active)?.url;
    if (!current || current === url) return;
    url = current;
    showUrl(current);
  };

  readLines(relay.stdout, receive, () => void relay.kill());
  relay.stdin.on("error", () => undefined);
  relay.stderr.resume();
  relay.on("error", onClose);
  relay.on("close", onClose);
  const close = () => {
    relay.stdin.end();
    const timer = setTimeout(() => relay.kill(), CLOSE_LIMIT_MS);
    relay.once("close", () => clearTimeout(timer));
  };
  return { send, close };
}
