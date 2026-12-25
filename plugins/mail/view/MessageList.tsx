import { useEffect, useRef, useState } from "react";
import { BACK } from "../../common/view/drawings.ts";
import { Icon } from "../../common/view/Icon.tsx";
import { Message as Notice } from "../../common/view/Message.tsx";
import { useAction } from "../../common/view/useAction.ts";
import type { AccountEntry, MessageEntry, MessagePage } from "../shared/protocol.ts";
import type { Api, Place } from "./api.ts";
import { CLIP } from "./drawings.ts";
import { nameOfPlace } from "./describeOpen.ts";
import { mergePages } from "./mergePages.ts";
import { shortName } from "./people.ts";
import { shortTime } from "./shortTime.ts";
import { useLoaded } from "../../common/view/useLoaded.ts";

type Props = {
  api: Api;
  account: AccountEntry;
  place: Place;
  changes: number;
  locale?: string;
  nameOf: (agent: string) => string;
  selected?: string;
  onOpen: (id: string) => void;
  onBack: () => void;
};

export function MessageList({ api, account, place, changes, locale, nameOf, selected, onOpen, onBack }: Props) {
  const [search, setSearch] = useState("");
  const pages = useRef<{ search: string; page?: MessagePage }>({ search });
  const load = async () => {
    const newest = await api.messages(place, search);
    return mergePages(newest, pages.current.search === search ? pages.current.page : undefined);
  };
  const {
    data: page,
    error,
    reload,
    change,
  } = useLoaded(load, search, changes, () => api.recallMessages(place, search));
  const more = useAction();
  useEffect(() => {
    pages.current = { search, page };
  }, [search, page]);

  const loadMore = () =>
    more.run(async () => {
      const older = await api.messages(place, search, page!.next!);
      change((current) => ({ ...older, messages: [...current.messages, ...older.messages] }));
    });
  const open = (message: MessageEntry) => {
    change((current) => ({
      ...current,
      messages: current.messages.map((each) => (each.id === message.id ? { ...each, isUnread: false } : each)),
    }));
    onOpen(message.id);
  };
  const problem = error ?? more.error;
  return (
    <section className="messages form" aria-label="Messages">
      <header>
        <button type="button" className="quiet square narrow-only" aria-label="Show folders" onClick={onBack}>
          <Icon drawing={BACK} />
        </button>
        <h1 title={account.address}>{nameOfPlace(place)}</h1>
        <input
          type="search"
          placeholder="Search, then Enter"
          aria-label="Search this folder"
          onKeyDown={(event) => event.key === "Enter" && setSearch(event.currentTarget.value.trim())}
          onChange={(event) => event.target.value === "" && setSearch("")}
        />
      </header>
      {problem && <Notice text={problem} action={{ label: "Try again", run: reload }} />}
      {!page && !problem && <p className="hint">Loading</p>}
      {page?.messages.length === 0 && <p className="hint">{search ? "Nothing found." : "No messages."}</p>}
      <ul>
        {page?.messages.map((message) => (
          <li key={message.id}>
            <MessageRow
              message={message}
              account={account}
              locale={locale}
              nameOf={nameOf}
              isSelected={message.id === selected}
              onOpen={() => open(message)}
            />
          </li>
        ))}
      </ul>
      {page?.next && (
        <button type="button" className="quiet" disabled={more.isBusy} onClick={loadMore}>
          Show older messages
        </button>
      )}
    </section>
  );
}

type RowProps = {
  message: MessageEntry;
  account: AccountEntry;
  locale?: string;
  nameOf: (agent: string) => string;
  isSelected: boolean;
  onOpen: () => void;
};

function MessageRow({ message, account, locale, nameOf, isSelected, onOpen }: RowProps) {
  const isSent = message.from.some(({ address }) => address.toLowerCase() === account.address.toLowerCase());
  const people = (isSent ? message.to : message.from).map(shortName).join(", ") || "Unknown";
  return (
    <button
      type="button"
      className="row"
      data-unread={message.isUnread}
      aria-current={isSelected ? "true" : undefined}
      onClick={onOpen}
    >
      <span className="who">{isSent ? `To: ${people}` : people}</span>
      <time dateTime={message.date}>{shortTime(message.date, locale)}</time>
      <span className="subject">{message.subject || "No subject"}</span>
      <span className="marks">
        {message.task && <span className="badge">{message.task.agent ? nameOf(message.task.agent) : "New"}</span>}
        {message.hasAttachments && (
          <span title="Has attachments">
            <Icon drawing={CLIP} />
          </span>
        )}
      </span>
    </button>
  );
}
