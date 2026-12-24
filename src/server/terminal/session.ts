import { randomUUID } from "node:crypto";
import { stopSupervised, supervised, supervisorUser } from "../containers/supervised.ts";
import { openTerminalExec, type TerminalExec, type TerminalSize } from "../containers/terminalExec.ts";
import { UserError } from "../errors.ts";

type TerminalHost = {
  startContainer(): Promise<{ name: string; isComputer: boolean }>;
  changed(): void;
  idleMs: number;
};
type TerminalViewer = { onOutput(output: Buffer, isReplay: boolean, delivered: () => void): void; onEnd(): void };

type Viewer = TerminalViewer & { undelivered: number };
type Running = TerminalExec & { stop(): Promise<void> };

const KEPT_BYTES = 256 * 1024;
const MAX_UNDELIVERED_BYTES = 1024 * 1024;
const START_SHELL =
  'mkdir -p "$HOME" "$1" && cd "$1" || exit 1; [ -e "$HOME/.bashrc" ] || cp /etc/skel/.bashrc "$HOME/.bashrc"; exec bash';

export function createTerminalSession(host: TerminalHost) {
  const viewers = new Set<Viewer>();
  let running: Running | undefined;
  let opening: Promise<void> | undefined;
  let kept = Buffer.alloc(0);
  let usedAt = 0;

  const matchSpeedOfViewers = () => {
    const isBehind = [...viewers].some(({ undelivered }) => undelivered > MAX_UNDELIVERED_BYTES);
    if (isBehind) running?.stream.pause();
    else running?.stream.resume();
  };

  const show = (viewer: Viewer, output: Buffer, isReplay: boolean) => {
    viewer.undelivered += output.length;
    viewer.onOutput(output, isReplay, () => {
      viewer.undelivered -= output.length;
      matchSpeedOfViewers();
    });
  };

  const receive = (output: Buffer) => {
    kept = Buffer.concat([kept, output]).subarray(-KEPT_BYTES);
    for (const viewer of viewers) show(viewer, output, false);
    matchSpeedOfViewers();
  };

  const start = async (directory: string) => {
    const { name, isComputer } = await host.startContainer();
    const id = randomUUID();
    const terminal = await openTerminalExec({
      container: name,
      user: supervisorUser(isComputer),
      command: supervised(id, ["sh", "-c", START_SHELL, "terminal", directory]),
      environment: ["TERM=xterm-256color", "COLORTERM=truecolor", "LANG=C.UTF-8"],
    });
    let stopped: Promise<void> | undefined;
    const stop = () => {
      stopped ??= stopSupervised(name, id, isComputer).finally(() => {
        terminal.close();
        running = undefined;
        kept = Buffer.alloc(0);
        for (const { onEnd } of viewers) onEnd();
        viewers.clear();
        host.changed();
      });
      return stopped;
    };
    running = { ...terminal, stop };
    usedAt = Date.now();
    for (const event of ["end", "close", "error"]) terminal.stream.on(event, () => void stop().catch(() => undefined));
    terminal.stream.on("data", receive);
    host.changed();
  };

  const current = (): Running => {
    if (!running) throw new UserError("The terminal is not open");
    return running;
  };

  const end = async () => {
    await opening?.catch(() => undefined);
    await running?.stop();
  };

  return {
    isRunning: () => running !== undefined,

    async open(directory: string) {
      if (running) return;
      opening ??= start(directory).finally(() => {
        opening = undefined;
      });
      await opening;
    },

    watch(viewer: TerminalViewer): () => void {
      current();
      const added: Viewer = { ...viewer, undelivered: 0 };
      viewers.add(added);
      show(added, kept, true);
      return () => {
        viewers.delete(added);
        matchSpeedOfViewers();
      };
    },

    enter(data: string) {
      usedAt = Date.now();
      current().stream.write(data);
    },

    resize: (size: TerminalSize) => current().resize(size),
    end,

    async endWhenIdle() {
      if (running && Date.now() - usedAt > host.idleMs) await end();
    },
  };
}

export type TerminalSession = ReturnType<typeof createTerminalSession>;
