import { useEffect, useState } from "react";
import type { Api } from "./api.ts";
import type { HostContext, HostEvents } from "./host.ts";
import { Message } from "./Message.tsx";
import { SpreadsheetList } from "./SpreadsheetList.tsx";
import { SpreadsheetPage } from "./SpreadsheetPage.tsx";
import { applyTheme, type Theme } from "./theme.ts";
import { messageOf } from "./useAction.ts";

export type Listener = HostEvents & { say: (text: string) => void };
type Props = { api: Api; context: HostContext; listen: (listener: Listener) => void };
type Opened = { id: string; isFromFiles: boolean };

const MESSAGE_TIME_MS = 8_000;

export function App({ api, context, listen }: Props) {
  const [theme, setTheme] = useState<Theme>(context.theme ?? "light");
  const [changes, setChanges] = useState(0);
  const [opened, setOpened] = useState<Opened>();
  const [message, setMessage] = useState<{ text: string }>();
  const say = (text: string) => setMessage({ text });

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    listen({
      say,
      onContext: ({ theme }) => theme && setTheme(theme),
      onChanged: () => setChanges((count) => count + 1),
      onOpenFile: ({ name, data }) => {
        api.importFile(name, data).then(({ id }) => setOpened({ id, isFromFiles: true })).catch((error) => say(messageOf(error)));
      },
    });
  }, [api, listen]);
  useEffect(() => {
    if (!message) return;
    const hiding = setTimeout(() => setMessage(undefined), MESSAGE_TIME_MS);
    return () => clearTimeout(hiding);
  }, [message]);

  return (
    <>
      {opened
        ? <SpreadsheetPage key={opened.id} api={api} {...opened} changes={changes} theme={theme} say={say} onClose={() => setOpened(undefined)} />
        : <SpreadsheetList api={api} changes={changes} onOpen={(id) => setOpened({ id, isFromFiles: false })} />}
      {message && <div className="toast"><Message text={message.text} isProblem={false} onClose={() => setMessage(undefined)} /></div>}
    </>
  );
}
