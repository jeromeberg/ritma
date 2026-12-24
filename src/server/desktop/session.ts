import { setTimeout as sleep } from "node:timers/promises";
import type { ControlState } from "../../shared/live.ts";
import { UserError } from "../errors.ts";
import { type AgentCaller, type ControlHost, createControl, INPUT_SETTLE_MS } from "../live/control.ts";
import { type LiveStream, openLiveStream, type StreamHandlers } from "../live/stream.ts";
import type { UserInput } from "../live/userInput.ts";
import { actOnDesktop, isShown, relayCommand, startDesktop, stopDesktop } from "./commands.ts";
import { type DesktopStep, toDesktopSteps } from "./input.ts";

type DesktopHost = ControlHost & { startComputer(): Promise<string>; memoryProblem(): string | null; idleMs: number };
export type DesktopReply = { picture: string; interrupted: boolean };

export function createDesktopSession(host: DesktopHost) {
  const control = createControl(host, "desktop");
  let starting: Promise<string> | undefined;
  let stopping: Promise<void> = Promise.resolve();
  let container: string | undefined;
  let needsFreshView = false;
  let userStream: LiveStream | undefined;
  let viewers = 0;
  let usedAt = Date.now();

  const setContainer = (name: string | undefined) => {
    if (container === name) return;
    container = name;
    host.changed();
  };

  const start = async () => {
    const problem = host.memoryProblem();
    if (problem) throw new UserError(problem);
    await stopping;
    const name = await host.startComputer();
    if (!(await isShown(name))) await startDesktop(name);
    setContainer(name);
    return name;
  };

  const ensureDesktop = async (): Promise<string> => {
    usedAt = Date.now();
    starting ??= start().finally(() => {
      starting = undefined;
    });
    return starting;
  };

  const stop = async (name: string) => {
    setContainer(undefined);
    const stopped = stopDesktop(name);
    stopping = stopped.catch(() => undefined);
    await stopped;
  };

  const loseControl = (stream: LiveStream) => {
    if (userStream !== stream) return;
    userStream = undefined;
    needsFreshView = true;
    control.release();
  };

  const perform = async (steps: DesktopStep[]): Promise<DesktopReply> => {
    const name = await ensureDesktop();
    const interrupted = needsFreshView;
    const picture = await actOnDesktop(name, interrupted ? [] : steps);
    needsFreshView = false;
    usedAt = Date.now();
    return { picture, interrupted };
  };

  return {
    state: (): ControlState => ({ running: container !== undefined, control: control.current() }),
    asAgent: (caller: AgentCaller, steps: DesktopStep[]) => control.asAgent(caller, () => perform(steps)),

    async watch(handlers: StreamHandlers): Promise<LiveStream> {
      const name = await ensureDesktop();
      viewers++;
      let watching = true;
      const leave = () => {
        if (watching) viewers--;
        watching = false;
        usedAt = Date.now();
      };
      const stream = openLiveStream(relayCommand(name), {
        ...handlers,
        onClose: () => {
          leave();
          handlers.onClose();
        },
      });
      return {
        ...stream,
        close: () => {
          leave();
          stream.close();
        },
      };
    },

    takeControl: () =>
      control.take(async () => {
        const stream = openLiveStream(relayCommand(await ensureDesktop()), {
          onFrame: () => undefined,
          onUrl: () => undefined,
          onClose: () => loseControl(stream),
        });
        userStream = stream;
      }),

    enter(inputs: UserInput[]) {
      if (!control.byUser || !userStream) throw new UserError("Take control of the desktop first");
      usedAt = Date.now();
      userStream.send([{ type: "input", steps: inputs.flatMap(toDesktopSteps) }]);
    },

    returnControl: () =>
      control.giveBack(async () => {
        await sleep(INPUT_SETTLE_MS);
        const stream = userStream;
        userStream = undefined;
        stream?.close();
        needsFreshView = true;
      }),

    async stopWhenIdle() {
      if (container && !starting && viewers === 0 && !control.byUser && Date.now() - usedAt > host.idleMs)
        await stop(container);
    },
    async end() {
      if (userStream) loseControl(userStream);
      if (container) await stop(container);
    },
    forget: () => setContainer(undefined),
  };
}

export type DesktopSession = ReturnType<typeof createDesktopSession>;
