import type { CSSProperties } from "react";
import { BACK, PLUS } from "../../common/view/drawings.ts";
import { Icon } from "../../common/view/Icon.tsx";
import { Menu } from "../../common/view/Menu.tsx";
import type { CalendarEntry, Overview } from "../shared/protocol.ts";

type Shared = { onToggle: (id: string, isHidden: boolean) => void; onSettings: (id: string) => void };
type Props = Shared & {
  overview: Overview;
  onNew: () => void;
  onConnect: () => void;
  onDisconnect: (account: string) => void;
  onClose: () => void;
};

export function CalendarList({
  overview: { calendars, accounts },
  onNew,
  onConnect,
  onDisconnect,
  onClose,
  ...shared
}: Props) {
  const local = calendars.filter(({ account }) => account === null);
  return (
    <nav className="calendars" aria-label="Calendars">
      <button type="button" className="quiet back narrow-only" onClick={onClose}>
        <Icon drawing={BACK} />
        Events
      </button>
      {local.length > 0 && <Group title="On this server" calendars={local} {...shared} />}
      {accounts.map(({ id, user, problem }) => (
        <Group
          key={id}
          title={user}
          problem={problem}
          calendars={calendars.filter(({ account }) => account === id)}
          onDisconnect={() => onDisconnect(id)}
          {...shared}
        />
      ))}
      <div className="add">
        <button type="button" className="quiet" onClick={onNew}>
          <Icon drawing={PLUS} />
          New calendar
        </button>
        <button type="button" className="quiet" onClick={onConnect}>
          <Icon drawing={PLUS} />
          Connect an account
        </button>
      </div>
    </nav>
  );
}

type GroupProps = Shared & {
  title: string;
  problem?: string | null;
  calendars: CalendarEntry[];
  onDisconnect?: () => void;
};

function Group({ title, problem, calendars, onDisconnect, onToggle, onSettings }: GroupProps) {
  return (
    <section aria-label={title}>
      <header>
        <h2 title={title}>{title}</h2>
        {onDisconnect && (
          <Menu
            label={`Actions for ${title}`}
            actions={[{ label: "Disconnect account", isDangerous: true, run: onDisconnect }]}
          />
        )}
      </header>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      {calendars.map(({ id, name, color, isHidden }) => (
        <div className="entry" key={id}>
          <label style={{ "--color": color } as CSSProperties}>
            <input type="checkbox" checked={!isHidden} onChange={() => onToggle(id, !isHidden)} />
            <span>{name}</span>
          </label>
          <button type="button" className="quiet" aria-label={`Settings of ${name}`} onClick={() => onSettings(id)}>
            Settings
          </button>
        </div>
      ))}
    </section>
  );
}
