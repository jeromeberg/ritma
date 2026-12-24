import { type RefObject, useEffect, useRef, useState } from "react";
import type { OpenPage, PluginAgent } from "../../../shared/plugins.ts";
import { errorText } from "../../../shared/errorText.ts";
import { api } from "../../api.ts";
import { useMediaQuery } from "../../shell/useMediaQuery.ts";
import { connectScreen, type ScreenConnection, type ScreenHost } from "./connectScreen.ts";
import { offerDownload } from "./offerDownload.ts";
import { readLook } from "./screenLook.ts";
import type { Question } from "./useQuestion.ts";

export type OpenedFile = {
  name: string;
  read: () => Promise<ArrayBuffer>;
  save: (name: string, data: ArrayBuffer) => Promise<{ name: string }>;
};
export type ScreenSource = {
  base: string;
  confirm: string[];
  changes: number;
  agents: PluginAgent[];
  file?: OpenedFile;
  onToolCalled?: (name: string) => void;
  onDescribed?: (text: string) => void;
  onThreadSuggested?: (task: string) => void;
  page?: OpenPage;
};
type Status = "starting" | "slow" | "ready" | "left";

const SLOW_AFTER = 15_000;

export function useScreen(
  frame: RefObject<HTMLIFrameElement | null>,
  source: ScreenSource,
  ask: (question: Question) => Promise<void>,
) {
  const [status, setStatus] = useState<Status>("starting");
  const [error, setError] = useState("");
  const connection = useRef<ScreenConnection>(undefined);
  const latest = useRef(source);
  latest.current = source;
  const loads = useRef(0);
  const knownTheme = useRef("");
  const knownChanges = useRef(source.changes);
  const isDark = useMediaQuery("(prefers-color-scheme: dark)");
  const isReady = status === "ready";

  useEffect(() => {
    const element = frame.current;
    if (!element?.contentWindow) return;
    const look = () => {
      const current = readLook(element.parentElement!);
      knownTheme.current = current.theme;
      return current;
    };
    const host: ScreenHost = {
      look,
      callTool: async (call) => {
        const { base, confirm, onToolCalled } = latest.current;
        if (confirm.includes(call.name)) await ask({ kind: "call", call });
        const result = await api.callScreenTool(base, call.name, call.values);
        onToolCalled?.(call.name);
        return result;
      },
      download: offerDownload,
      openLink: async (address) => {
        await ask({ kind: "link", address });
        window.open(address, "_blank", "noopener,noreferrer");
      },
      startThread: async (task) => {
        const { onThreadSuggested } = latest.current;
        if (onThreadSuggested) {
          if (!navigator.userActivation.isActive) throw new Error("The chat can only open right after a click");
          return onThreadSuggested(task);
        }
        if (latest.current.agents.length === 0) throw new Error("Turn this plugin on for an agent first");
        await ask({ kind: "thread", task });
      },
      describePage: (text) => latest.current.onDescribed?.(text),
      agents: () => latest.current.agents.map(({ id, name }) => ({ id, name })),
      saveFile: async ({ name, data }) => {
        if (!latest.current.file) throw new Error("No workspace file is open");
        return latest.current.file.save(name, data);
      },
      onReady: () => setStatus((current) => (current === "left" ? current : "ready")),
    };
    connection.current = connectScreen(element.contentWindow, host);
    const timer = setTimeout(() => setStatus((current) => (current === "starting" ? "slow" : current)), SLOW_AFTER);
    return () => {
      clearTimeout(timer);
      connection.current?.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!isReady || knownTheme.current === (isDark ? "dark" : "light")) return;
    const look = readLook(frame.current!.parentElement!);
    knownTheme.current = look.theme;
    connection.current?.notify("ui/notifications/host-context-changed", look);
  }, [isReady, isDark]);

  useEffect(() => {
    if (!isReady || knownChanges.current === source.changes) return;
    knownChanges.current = source.changes;
    connection.current?.notify("ritma/changed", {});
  }, [isReady, source.changes]);

  useEffect(() => {
    const { file } = latest.current;
    if (!isReady || !file) return;
    file.read().then(
      (data) => connection.current?.notify("ritma/open-file", { name: file.name, data }, [data]),
      (failure) => setError(`${file.name}: ${errorText(failure)}`),
    );
  }, [isReady]);

  const onLoad = () => {
    loads.current += 1;
    if (loads.current === 1) return;
    connection.current?.disconnect();
    setStatus("left");
  };
  return { status, error, onLoad };
}
