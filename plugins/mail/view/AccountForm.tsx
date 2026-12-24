import { useEffect, useRef, useState } from "react";
import { BACK } from "../../common/view/drawings.ts";
import { Dialog } from "../../common/view/Dialog.tsx";
import type { Agent } from "../../common/view/host.ts";
import { Icon } from "../../common/view/Icon.tsx";
import { Message as Notice } from "../../common/view/Message.tsx";
import { messageOf, useAction } from "../../common/view/useAction.ts";
import type { AccountEntry, AccountSettings, ProviderId } from "../shared/protocol.ts";
import { PROVIDERS } from "../shared/providers.ts";
import type { Api } from "./api.ts";
import { RuleList } from "./RuleList.tsx";
import { ServerFields } from "./ServerFields.tsx";

type Props = { api: Api; account?: AccountEntry; say: (text: string) => void; onClose: () => void };

const NEW: AccountSettings = { provider: "icloud", address: "", sender: "", user: "", agents: [], rules: [] };
const toSettings = ({ problem: _, ...settings }: AccountEntry): AccountSettings => settings;

export function AccountForm({ api, account, say, onClose }: Props) {
  const [settings, setSettings] = useState(account ? toSettings(account) : NEW);
  const form = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const [agents, setAgents] = useState<Agent[]>();
  const [isRemoving, setIsRemoving] = useState(false);
  const { isBusy, error, run } = useAction();
  const removal = useAction();
  const change = (part: Partial<AccountSettings>) => setSettings((current) => ({ ...current, ...part }));
  const { provider, address, sender } = settings;
  const { passwordHelp } = PROVIDERS[provider];

  useEffect(
    () =>
      void api.host
        .agents()
        .then(setAgents)
        .catch((error) => say(messageOf(error))),
    [api],
  );

  const chooseAgent = (id: string, isChosen: boolean) =>
    change({ agents: isChosen ? [...settings.agents, id] : settings.agents.filter((each) => each !== id) });
  const save = async () => {
    if (!form.current?.reportValidity()) return;
    await run(async () => {
      const isKnown = (id: string) => agents!.some((agent) => agent.id === id);
      const { address: saved } = await api.saveAccount(
        { ...settings, agents: settings.agents.filter(isKnown) },
        password,
      );
      say(`${saved} is connected.`);
      onClose();
    });
  };
  const remove = () =>
    removal.run(async () => {
      await api.removeAccount(account!.id);
      onClose();
    });
  const chosenAgents = (agents ?? []).filter(({ id }) => settings.agents.includes(id));
  return (
    <main className="ui controls page">
      <form ref={form} className="settings form">
        <header>
          <button type="button" className="quiet square" aria-label="Back to the mail" onClick={onClose}>
            <Icon drawing={BACK} />
          </button>
          <h1>{account ? account.address : "Add a mailbox"}</h1>
        </header>
        {!account && (
          <label>
            Provider
            <select value={provider} onChange={(event) => change({ provider: event.target.value as ProviderId })}>
              {Object.entries(PROVIDERS).map(([id, { name }]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          E-mail address
          <input
            type="email"
            required
            autoComplete="off"
            value={address}
            onChange={(event) => change({ address: event.target.value })}
          />
        </label>
        <label>
          Your name, as others see it
          <input autoComplete="off" value={sender} onChange={(event) => change({ sender: event.target.value })} />
        </label>
        <label>
          {passwordHelp ? "App password" : "Password"}
          <input
            type="password"
            autoComplete="off"
            required={!account}
            placeholder={account ? "Unchanged" : ""}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <small>
            {passwordHelp && (
              <>
                {PROVIDERS[provider].name} needs an app password, not your normal one.{" "}
                <button
                  type="button"
                  className="link"
                  onClick={() => void api.host.openLink(passwordHelp).catch((error) => say(messageOf(error)))}
                >
                  How to create one
                </button>{" "}
              </>
            )}
            It is stored unencrypted on your server, in the data of this plugin. Agents cannot read it.
          </small>
        </label>
        {provider === "other" && <ServerFields settings={settings} onChange={change} />}

        <fieldset>
          <legend>Agents that may use this mailbox</legend>
          <p className="hint">
            They can read and send all mail here. Each step asks you first, until you allow it in the permissions of the
            agent.
          </p>
          {agents?.length === 0 && <p>No agent uses this plugin yet. Turn it on for an agent on the Plugins page.</p>}
          {agents?.map(({ id, name }) => (
            <label key={id} className="choice">
              <input
                type="checkbox"
                checked={settings.agents.includes(id)}
                onChange={(event) => chooseAgent(id, event.target.checked)}
              />
              {name}
            </label>
          ))}
        </fieldset>
        {chosenAgents.length > 0 && (
          <RuleList agents={chosenAgents} rules={settings.rules} onChange={(rules) => change({ rules })} />
        )}

        {error && <Notice text={error} />}
        <footer>
          <button type="button" className="primary" disabled={isBusy || !agents} onClick={save}>
            {isBusy ? "Checking the sign-in" : account ? "Save" : "Add"}
          </button>
          {account && (
            <button type="button" className="destructive" disabled={isBusy} onClick={() => setIsRemoving(true)}>
              Remove mailbox
            </button>
          )}
        </footer>
      </form>
      {isRemoving && (
        <Dialog
          title={`Remove ${account!.address}?`}
          confirmLabel="Remove"
          isDangerous
          error={removal.error}
          isBusy={removal.isBusy}
          onConfirm={remove}
          onClose={() => setIsRemoving(false)}
        >
          <p>Its password is deleted here. Your messages stay with your provider.</p>
        </Dialog>
      )}
    </main>
  );
}
