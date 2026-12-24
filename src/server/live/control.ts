import { once } from "node:events";
import type { ControlState } from "../../shared/live.ts";

export const INPUT_SETTLE_MS = 300;

export type AgentCaller = { conversationId: number; signal: AbortSignal };
export type ControlHost = { isBusy(conversationId: number): Promise<boolean>; changed(): void };

export function createControl({ isBusy, changed }: ControlHost, name: string) {
  let control: ControlState["control"] = "agent";
  let returned = new AbortController();
  let working: Promise<unknown> = Promise.resolve();
  let queue: Promise<unknown> = Promise.resolve();
  let holder: number | undefined;
  let taking: Promise<void> = Promise.resolve();

  const claim = async (conversationId: number) => {
    if (holder !== undefined && holder !== conversationId && (await isBusy(holder))) {
      throw new Error(`Another of your conversations is using the ${name}. Try again when it has finished.`);
    }
    holder = conversationId;
  };

  const giveToAgent = () => {
    control = "agent";
    returned.abort();
    changed();
  };

  const giveToUser = async (prepare: () => Promise<void>) => {
    control = "user";
    returned = new AbortController();
    changed();
    try {
      await working;
      await prepare();
    } catch (error) {
      giveToAgent();
      throw error;
    }
  };

  return {
    get byUser() {
      return control === "user";
    },
    current: () => control,

    asAgent<T>({ conversationId, signal }: AgentCaller, perform: () => Promise<T>): Promise<T> {
      const turn = queue.then(async () => {
        await claim(conversationId);
        while (control === "user") await once(returned.signal, "abort", { signal });
        signal.throwIfAborted();
        const result = perform();
        working = result.catch(() => undefined);
        return result;
      });
      queue = turn.catch(() => undefined);
      return turn;
    },

    take(prepare: () => Promise<void>): Promise<void> {
      if (control === "agent") {
        taking = giveToUser(prepare);
        taking.catch(() => undefined);
      }
      return taking;
    },

    async giveBack(finish: () => Promise<void>) {
      await taking.catch(() => undefined);
      if (control === "agent") return;
      await finish();
      giveToAgent();
    },

    release() {
      if (control === "user") giveToAgent();
    },
  };
}
