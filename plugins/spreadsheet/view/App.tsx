import { useEffect, useState } from "react";
import { applyTheme, type Theme } from "../../common/view/applyTheme.ts";
import type { HostContext, HostEvents } from "../../common/view/host.ts";
import { messageOf } from "../../common/view/useAction.ts";
import { useToast } from "../../common/view/useToast.tsx";
import type { Api } from "./api.ts";
import { SpreadsheetList } from "./SpreadsheetList.tsx";
import { SpreadsheetPage } from "./SpreadsheetPage.tsx";

export type Listener = HostEvents & { say: (text: string) => void };
type Props = { api: Api; context: HostContext; listen: (listener: Listener) => void };
type Opened = { id: string; isFromFiles: boolean };

export function App({ api, context, listen }: Props) {
  const [theme, setTheme] = useState<Theme>(context.theme ?? "light");
  const [changes, setChanges] = useState(0);
  const [opened, setOpened] = useState<Opened>();
  const { toast, say } = useToast();

  useEffect(() => applyTheme(theme), [theme]);
  useEffect(() => {
    listen({
      say,
      onContext: ({ theme }) => theme && setTheme(theme),
      onChanged: () => setChanges((count) => count + 1),
      onOpenFile: ({ name, data }) => {
        api
          .importFile(name, data)
          .then(({ id }) => setOpened({ id, isFromFiles: true }))
          .catch((error) => say(messageOf(error)));
      },
    });
  }, [api, listen]);

  return (
    <>
      {opened ? (
        <SpreadsheetPage
          key={opened.id}
          api={api}
          {...opened}
          changes={changes}
          theme={theme}
          say={say}
          onClose={() => setOpened(undefined)}
        />
      ) : (
        <SpreadsheetList api={api} changes={changes} onOpen={(id) => setOpened({ id, isFromFiles: false })} />
      )}
      {toast}
    </>
  );
}
