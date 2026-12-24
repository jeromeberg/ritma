import { useEffect, useState } from "react";
import { applyTheme } from "../../common/view/applyTheme.ts";
import { PLUS } from "../../common/view/drawings.ts";
import type { HostContext, HostEvents } from "../../common/view/host.ts";
import { Icon } from "../../common/view/Icon.tsx";
import { Message as Notice } from "../../common/view/Message.tsx";
import { messageOf } from "../../common/view/useAction.ts";
import { useToast } from "../../common/view/useToast.tsx";
import { AccountForm } from "./AccountForm.tsx";
import type { Api, Place } from "./api.ts";
import { describePlace } from "./describeOpen.ts";
import { ENVELOPE } from "./drawings.ts";
import { FolderList } from "./FolderList.tsx";
import { MessageList } from "./MessageList.tsx";
import { MessageView } from "./MessageView.tsx";
import { useLoaded } from "../../common/view/useLoaded.ts";

type Props = { api: Api; context: HostContext; listen: (events: HostEvents) => void };
type Pane = "folders" | "list" | "detail";

const REFRESH_MS = 30_000;
const INBOX = "INBOX";

export function App({ api, context, listen }: Props) {
  const [changes, setChanges] = useState(0);
  const [chosen, setChosen] = useState<Place>();
  const [openId, setOpenId] = useState<string>();
  const [settingsOf, setSettingsOf] = useState<string | "new">();
  const [pane, setPane] = useState<Pane>("list");
  const { toast, say } = useToast();
  const { data: accounts, error, reload } = useLoaded(api.accounts, "accounts", changes);
  const { data: agents = [] } = useLoaded(api.host.agents, "agents", 0);
  const nameOf = (agent: string) => agents.find(({ id }) => id === agent)?.name ?? agent;
  const refresh = () => setChanges((count) => count + 1);

  useEffect(() => {
    listen({ onContext: ({ theme }) => theme && applyTheme(theme), onChanged: refresh, onOpenFile: () => undefined });
    const refreshing = setInterval(() => document.visibilityState === "visible" && refresh(), REFRESH_MS);
    return () => clearInterval(refreshing);
  }, [listen]);

  const account = accounts?.find(({ id }) => id === chosen?.account) ?? accounts?.[0];
  const place = account && (account.id === chosen?.account ? chosen : { account: account.id, folder: INBOX });
  const placeText = account && place && !settingsOf ? describePlace(account.address, place) : "";
  useEffect(() => {
    if (!openId || settingsOf) api.host.describePage(placeText);
  }, [api, openId, settingsOf, placeText]);

  const show = (id: string | undefined) => {
    setOpenId(id);
    setPane(id ? "detail" : "list");
  };
  const openPlace = (next: Place) => {
    setChosen(next);
    show(undefined);
  };

  if (!accounts)
    return (
      <main className="ui controls page">
        {error ? <Notice text={error} action={{ label: "Try again", run: reload }} /> : <p className="hint">Loading</p>}
      </main>
    );

  if (settingsOf) {
    const close = () => {
      setSettingsOf(undefined);
      refresh();
    };
    return (
      <>
        <AccountForm
          key={settingsOf}
          api={api}
          account={accounts.find(({ id }) => id === settingsOf)}
          say={say}
          onClose={close}
        />
        {toast}
      </>
    );
  }

  if (!account || !place)
    return (
      <main className="ui controls page">
        <h1>Mail</h1>
        <div className="empty">
          <Icon drawing={ENVELOPE} />
          <h2>No mailbox yet</h2>
          <p>Read your mail here, and work on it with the agents you choose.</p>
          <button type="button" className="primary" onClick={() => setSettingsOf("new")}>
            <Icon drawing={PLUS} />
            Add a mailbox
          </button>
        </div>
        {toast}
      </main>
    );

  const askAgent = () => {
    if (account.agents.length > 0)
      return void api.host
        .suggestThread("Read this e-mail and tell me what to do about it.")
        .catch((error) => say(messageOf(error)));
    setSettingsOf(account.id);
    say("First choose which agents may use this mailbox.");
  };
  return (
    <main className="ui controls mail" data-pane={pane}>
      <FolderList
        api={api}
        accounts={accounts}
        place={place}
        changes={changes}
        onOpen={openPlace}
        onAdd={() => setSettingsOf("new")}
        onSettings={setSettingsOf}
      />
      <MessageList
        key={`${place.account}/${place.folder}`}
        api={api}
        account={account}
        place={place}
        changes={changes}
        locale={context.locale}
        nameOf={nameOf}
        selected={openId}
        onOpen={show}
        onBack={() => setPane("folders")}
      />
      <section className="detail" aria-label="Message">
        {openId ? (
          <MessageView
            key={openId}
            api={api}
            account={account}
            id={openId}
            changes={changes}
            locale={context.locale}
            nameOf={nameOf}
            say={say}
            onAsk={askAgent}
            onChanged={refresh}
            onClose={() => show(undefined)}
          />
        ) : (
          <p className="hint">Choose a message to read it.</p>
        )}
      </section>
      {toast}
    </main>
  );
}
