const WINDOW_MS = 10_000;
const MAX_MESSAGES = 10_000;
const MAX_BYTES = 200 * 1024 * 1024;
export const MAX_MESSAGE_BYTES = 20 * 1024 * 1024;

export type TrafficLimit = { count(messages: number, bytes: number): void };

export function createTrafficLimit(now = Date.now): TrafficLimit {
  let since = now();
  let messages = 0;
  let bytes = 0;
  return {
    count(moreMessages, moreBytes) {
      if (now() - since > WINDOW_MS) [since, messages, bytes] = [now(), 0, 0];
      messages += moreMessages;
      bytes += moreBytes;
      if (messages > MAX_MESSAGES || bytes > MAX_BYTES)
        throw new Error("The server sent too much at once, so it was disconnected");
    },
  };
}
