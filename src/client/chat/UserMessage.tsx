import type { Message } from "../../shared/types.ts";
import { imageUrl } from "../api.ts";

type Props = { threadId: string; message: Extract<Message, { type: "user" }>; time: string };

function AttachmentNote({ note }: { note: string }) {
  const [label, ...details] = note.split("\n");
  if (details.length === 0) return <p className="mt-1 text-xs text-muted">{label}</p>;
  return (
    <details className="mt-1 text-xs">
      <summary className="text-muted underline underline-offset-2">{label}</summary>
      <pre className="mt-1">{details.join("\n")}</pre>
    </details>
  );
}

function AttachedImage({ url, label }: { url: string; label: string }) {
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt={label} className="max-h-56 max-w-full rounded-lg" />
    </a>
  );
}

export function UserMessage({ threadId, message, time }: Props) {
  return (
    <article
      title={time}
      className="max-w-[85%] rounded-2xl rounded-br-md bg-tone-soft px-4 py-2.5 leading-relaxed whitespace-pre-wrap wrap-anywhere"
    >
      {message.text}
      {message.images > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {Array.from({ length: message.images }, (_, index) => (
            <AttachedImage
              key={index}
              url={imageUrl(threadId, message.id, index)}
              label={`Attached image ${index + 1}`}
            />
          ))}
        </div>
      )}
      {message.attachments.map((note, index) => (
        <AttachmentNote key={index} note={note} />
      ))}
    </article>
  );
}
