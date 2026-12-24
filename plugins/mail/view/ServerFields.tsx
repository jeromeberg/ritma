import type { AccountSettings, ServerAddress } from "../shared/protocol.ts";

type Props = { settings: AccountSettings; onChange: (part: Partial<AccountSettings>) => void };
type Kind = "imap" | "smtp";

const DEFAULTS: Record<Kind, ServerAddress> = { imap: { host: "", port: 993 }, smtp: { host: "", port: 465 } };
const LABELS: Record<Kind, string> = { imap: "Incoming mail (IMAP)", smtp: "Outgoing mail (SMTP)" };

export function ServerFields({ settings, onChange }: Props) {
  const fields = (kind: Kind) => {
    const server = settings[kind] ?? DEFAULTS[kind];
    const change = (part: Partial<ServerAddress>) => onChange({ [kind]: { ...server, ...part } });
    return (
      <div className="server" key={kind}>
        <label>
          {LABELS[kind]}
          <input
            required
            placeholder={`${kind}.example.com`}
            value={server.host}
            onChange={(event) => change({ host: event.target.value })}
          />
        </label>
        <label>
          Port
          <input
            type="number"
            required
            min={1}
            max={65_535}
            value={server.port}
            onChange={(event) => change({ port: Number(event.target.value) })}
          />
        </label>
      </div>
    );
  };
  return (
    <>
      {fields("imap")}
      {fields("smtp")}
      <label>
        User name
        <input
          autoComplete="off"
          placeholder="Same as the e-mail address"
          value={settings.user}
          onChange={(event) => onChange({ user: event.target.value })}
        />
      </label>
      <p className="hint">
        Both servers must be listed under <code>hosts</code> in the plugin's <code>plugin.yaml</code>, for example{" "}
        <code>imap.example.com:993</code>. Otherwise the plugin cannot reach them.
      </p>
    </>
  );
}
