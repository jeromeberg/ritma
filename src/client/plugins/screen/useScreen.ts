import { type RefObject, useEffect, useRef, useState } from "react";
import { errorText } from "../../../shared/errorText.ts";
import { api } from "../../api.ts";
import { useMediaQuery } from "../../shell/useMediaQuery.ts";
import { connectScreen, type ScreenConnection, type ScreenHost } from "./connectScreen.ts";
import { offerDownload } from "./offerDownload.ts";
import type { ToolCall } from "./readParams.ts";
import { readLook } from "./screenLook.ts";

export type OpenedFile = { name: string; read: () => Promise<ArrayBuffer>; save: (name: string, data: ArrayBuffer) => Promise<{ name: string }> };
export type ScreenSource = { base: string; confirm: string[]; changes: number; file?: OpenedFile; onToolCalled?: (name: string) => void };
type Status = "starting" | "slow" | "ready" | "left";

const SLOW_AFTER = 15_000;

export function useScreen(frame: RefObject<HTMLIFrameElement | null>, source: ScreenSource, confirmCall: (call: ToolCall) => Promise<void>) {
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
        if (confirm.includes(call.name)) await confirmCall(call);
        const result = await api.callScreenTool(base, call.name, call.values);
        onToolCalled?.(call.name);
        return result;
      },
      download: offerDownload,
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
