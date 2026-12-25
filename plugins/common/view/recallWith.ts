import type { Host } from "./host.ts";

export const recallWith =
  ({ callTool }: Host) =>
  async <Result>(name: string, values: object): Promise<Result | null> =>
    (await callTool<{ remembered: Result | null }>(name, { ...values, onlyRemembered: true })).remembered;
