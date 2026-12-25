import { useEffect, useRef } from "react";
import { fromBase64 } from "../../common/view/base64.ts";
import { BACK } from "../../common/view/drawings.ts";
import { Icon } from "../../common/view/Icon.tsx";
import { Message as Notice } from "../../common/view/Message.tsx";
import { messageOf, useAction } from "../../common/view/useAction.ts";
import type { AccountEntry, Attachment, Message } from "../shared/protocol.ts";
import type { Api } from "./api.ts";
import { describeMessage } from "./describeOpen.ts";
import { CLIP } from "./drawings.ts";
import { MailText } from "./MailText.tsx";
import { fullName } from "./people.ts";
import { useLoaded } from "../../common/view/useLoaded.ts";

type Props = {
  api: Api;
  account: AccountEntry;
  id: string;
  changes: number;
  locale?: string;
  nameOf: (agent: string) => string;
  say: (text: string) => void;
  onAsk: () => void;
  onChanged: () => void;
  onClose: () => void;
};

const ignoreCancel = () => undefined;
const sizeOf = (bytes: number) =>
  bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export function MessageView({ api, account, id, changes, locale, nameOf, say, onAsk, onChanged, onClose }: Props) {
  const {
    data: message,
    error,
    reload,
  } = useLoaded(
    () => api.message(id),
    id,
    changes,
    () => api.recallMessage(id),
  );
  const { run, isBusy, error: problem } = useAction();
  const hasMarked = useRef(false);
  const description = describeMessage(account.address, id, message);

  useEffect(() => api.host.describePage(description), [api, description]);

  useEffect(() => {
    if (!message?.isUnread || hasMarked.current) return;
    hasMarked.current = true;
    void api
      .mark(id, false)
      .then(onChanged)
      .catch((error) => say(messageOf(error)));
  }, [message]);

  if (!message)
    return error ? (
      <Notice text={error} action={{ label: "Try again", run: reload }} />
    ) : (
      <p className="hint">Loading</p>
    );

  const closeAfter = (work: () => Promise<unknown>) =>
    run(async () => {
      await work();
      onClose();
      onChanged();
    });
  const openLink = (url: string) => void api.host.openLink(url).catch(ignoreCancel);
  return (
    <article aria-label={message.subject}>
      <header className="bar">
        <button type="button" className="quiet square narrow-only" aria-label="Back to the messages" onClick={onClose}>
          <Icon drawing={BACK} />
        </button>
        <button type="button" className="primary" onClick={onAsk}>
          Ask an agent
        </button>
        <button type="button" disabled={isBusy} onClick={() => closeAfter(() => api.archive(id))}>
          Archive
        </button>
        <button type="button" disabled={isBusy} onClick={() => closeAfter(() => api.mark(id, true))}>
          Mark as unread
        </button>
      </header>
      {problem && <Notice text={problem} />}
      {message.task && (
        <Notice
          isProblem={false}
          text={message.task.agent ? `Waiting for ${nameOf(message.task.agent)}.` : "New. Waiting for an agent."}
          action={{
            label: "Mark as handled",
            run: () =>
              run(async () => {
                await api.finish(id);
                onChanged();
              }),
          }}
        />
      )}
      <h1>{message.subject || "No subject"}</h1>
      <dl>
        <People label="From" people={message.from} />
        <People label="To" people={message.to} />
        <People label="Cc" people={message.cc} />
        <dt>Date</dt>
        <dd>{new Date(message.date).toLocaleString(locale, { dateStyle: "full", timeStyle: "short" })}</dd>
      </dl>
      {message.attachments.length > 0 && <Attachments api={api} id={id} attachments={message.attachments} />}
      <MailText text={message.text || "This message has no text."} openLink={openLink} />
      {message.isCut && <p className="hint">The rest of this message is too long to show.</p>}
    </article>
  );
}

function People({ label, people }: { label: string; people: Message["to"] }) {
  return (
    people.length > 0 && (
      <>
        <dt>{label}</dt>
        <dd>{people.map(fullName).join(", ")}</dd>
      </>
    )
  );
}

function Attachments({ api, id, attachments }: { api: Api; id: string; attachments: Attachment[] }) {
  const loaded = useRef(new Map<string, ArrayBuffer>());
  const { isBusy, error, run } = useAction();
  const save = ({ part, name }: Attachment) =>
    run(async () => {
      const data = loaded.current.get(part) ?? fromBase64((await api.attachment(id, part)).data).buffer;
      loaded.current.set(part, data);
      await api.host.download(name, data.slice(0));
    });
  return (
    <div className="attachments">
      {attachments.map((attachment) => (
        <button
          key={attachment.part}
          type="button"
          disabled={isBusy}
          title={`Download ${attachment.name}`}
          onClick={() => save(attachment)}
        >
          <Icon drawing={CLIP} />
          <span>{attachment.name}</span>
          <small>{sizeOf(attachment.size)}</small>
        </button>
      ))}
      {error && <Notice text={error} />}
    </div>
  );
}
