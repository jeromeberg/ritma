import { useState } from "react";
import { Dialog } from "../../common/view/Dialog.tsx";
import { useAction } from "../../common/view/useAction.ts";
import type { AccountKind } from "../shared/protocol.ts";
import type { AccountSettings, Api } from "./api.ts";

type Props = { api: Api; onDone: () => void; onClose: () => void };

const PASSWORD_HELP = "https://support.apple.com/102654";

export function ConnectDialog({ api, onDone, onClose }: Props) {
  const [account, setAccount] = useState<AccountSettings>({ kind: "icloud", user: "", server: "", password: "" });
  const { isBusy, error, run } = useAction();
  const change = (part: Partial<AccountSettings>) => setAccount({ ...account, ...part });
  const isIcloud = account.kind === "icloud";
  const connect = () =>
    run(async () => {
      await api.connect(account);
      onDone();
    });
  const showHelp = () => void api.host.openLink(PASSWORD_HELP).catch(() => undefined);
  return (
    <Dialog
      title="Connect an account"
      confirmLabel={isBusy ? "Connecting" : "Connect"}
      error={error}
      isBusy={isBusy}
      onConfirm={connect}
      onClose={onClose}
    >
      <label>
        Provider
        <select value={account.kind} onChange={(event) => change({ kind: event.target.value as AccountKind })}>
          <option value="icloud">iCloud</option>
          <option value="caldav">Another CalDAV server</option>
        </select>
      </label>
      {!isIcloud && (
        <label>
          Server
          <input
            type="url"
            placeholder="https://caldav.example.com"
            value={account.server}
            onChange={(event) => change({ server: event.target.value })}
          />
        </label>
      )}
      <label>
        {isIcloud ? "Apple Account e-mail" : "User name"}
        <input autoComplete="off" value={account.user} onChange={(event) => change({ user: event.target.value })} />
      </label>
      <label>
        {isIcloud ? "App-specific password" : "Password"}
        <input
          type="password"
          autoComplete="off"
          value={account.password}
          onChange={(event) => change({ password: event.target.value })}
        />
      </label>
      <p className="hint">
        {isIcloud && (
          <>
            iCloud needs an app-specific password, not your normal one.{" "}
            <button type="button" className="link" onClick={showHelp}>
              How to create one
            </button>{" "}
          </>
        )}
        It is stored unencrypted on your server, in the data of this plugin. Agents cannot read it, and get no access to
        these calendars until you give it.
      </p>
    </Dialog>
  );
}
