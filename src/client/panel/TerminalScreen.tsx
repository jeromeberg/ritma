import "@xterm/xterm/css/xterm.css";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { useEffect, useRef, useState } from "react";
import type { TerminalOutput } from "../../shared/terminal.ts";
import { api } from "../api.ts";
import { TerminalKeys } from "./TerminalKeys.tsx";
import { useQueue } from "./useQueue.ts";

const MAX_INPUT_CHARACTERS = 100_000;
const RESIZE_PAUSE_MS = 80;
const THEME = { background: "#15161b", foreground: "#e7e7ea", cursor: "#e7e7ea", selectionBackground: "#4a4f63" };

const bytesOf = (data: string) => Uint8Array.from(atob(data), (character) => character.charCodeAt(0));
const asControl = (character: string) => String.fromCharCode(character.toUpperCase().charCodeAt(0) & 31);

function handleCopyAndPaste(event: KeyboardEvent): boolean {
  if (!event.ctrlKey || !event.shiftKey || !["KeyC", "KeyV"].includes(event.code)) return true;
  if (event.type === "keydown" && event.code === "KeyC") {
    event.preventDefault();
    document.execCommand("copy");
  }
  return false;
}

function fitTo(area: HTMLElement, terminal: Terminal, onSize: (columns: number, rows: number) => void): () => void {
  const fit = new FitAddon();
  terminal.loadAddon(fit);
  let timer: ReturnType<typeof setTimeout>;
  const observer = new ResizeObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      fit.fit();
      onSize(terminal.cols, terminal.rows);
    }, RESIZE_PAUSE_MS);
  });
  observer.observe(area);
  return () => {
    clearTimeout(timer);
    observer.disconnect();
  };
}

function showOutput(agentId: string, terminal: Terminal, onReplay: (isReplaying: boolean) => void): () => void {
  const source = new EventSource(`/api/agents/${agentId}/terminal/stream`);
  source.addEventListener("output", (event) => {
    const { data, isReplay }: TerminalOutput = JSON.parse(event.data);
    if (!isReplay) return terminal.write(bytesOf(data));
    onReplay(true);
    terminal.reset();
    terminal.write(bytesOf(data), () => onReplay(false));
  });
  return () => source.close();
}

type Props = { agentId: string; onError: (message: string) => void };

export default function TerminalScreen({ agentId, onError }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const [terminal, setTerminal] = useState<Terminal>();
  const [holdsControl, setHoldsControl] = useState(false);
  const isReplaying = useRef(false);
  const queue = useQueue<string>(async (parts) => {
    const text = parts.join("");
    for (let start = 0; start < text.length; start += MAX_INPUT_CHARACTERS)
      await api.terminalInput(agentId, text.slice(start, start + MAX_INPUT_CHARACTERS));
  }, onError);
  const enter = useRef((_data: string) => undefined as void);
  enter.current = (data) => {
    if (isReplaying.current) return;
    queue.push(holdsControl && data.length === 1 ? asControl(data) : data);
    setHoldsControl(false);
  };

  useEffect(() => {
    const created = new Terminal({
      fontSize: 13,
      cursorBlink: true,
      scrollback: 5_000,
      theme: THEME,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace",
    });
    created.attachCustomKeyEventHandler(handleCopyAndPaste);
    created.open(area.current!);
    created.onData((data) => enter.current(data));
    const stopFitting = fitTo(
      area.current!,
      created,
      (columns, rows) => void api.terminalSize(agentId, columns, rows).catch(() => undefined),
    );
    const stopOutput = showOutput(agentId, created, (replaying) => void (isReplaying.current = replaying));
    created.focus();
    setTerminal(created);
    return () => {
      stopFitting();
      stopOutput();
      created.dispose();
    };
  }, [agentId]);

  return (
    <>
      <div
        onKeyDown={(event) => event.stopPropagation()}
        className="min-h-0 flex-1 overflow-hidden rounded-xl bg-[#15161b] p-2"
      >
        <div ref={area} className="h-full" />
      </div>
      {terminal && <TerminalKeys terminal={terminal} holdsControl={holdsControl} onHoldControl={setHoldsControl} />}
    </>
  );
}
