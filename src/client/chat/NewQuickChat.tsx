import { useState } from "react";
import type { ThinkingChoice, ThinkingLevel } from "../../shared/agents.ts";
import type { ThreadSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import type { OpenForm } from "../commands.ts";
import { formatTime } from "../format.ts";
import type { Contact } from "../mentions.ts";
import { Composer } from "./Composer.tsx";
import type { SendMessage } from "./useComposer.ts";

type Props = {
  chats: ThreadSummary[];
  contacts: Contact[];
  openForm: OpenForm;
  thinking: ThinkingChoice;
  onChoose: (threadId: string) => void;
};

function RecentChats({ chats, onChoose }: Pick<Props, "chats" | "onChoose">) {
  if (chats.length === 0) return null;
  return (
    <section aria-labelledby="recent-quick-chats" className="grid gap-1">
      <h3 id="recent-quick-chats" className="px-3 text-xs font-medium text-muted">
        Recent
      </h3>
      <ul>
        {chats.map(({ id, title, finishedAt, createdAt }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => onChoose(id)}
              className="flex w-full items-baseline gap-3 rounded-xl px-3 py-2 text-left hover:bg-sunken"
            >
              <span className="min-w-0 flex-1 truncate">{title}</span>
              <time className="shrink-0 text-xs text-muted">{formatTime(finishedAt ?? createdAt)}</time>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function NewQuickChat({ chats, contacts, openForm, thinking, onChoose }: Props) {
  const [level, setLevel] = useState<ThinkingLevel>();
  const start: SendMessage = async (text, files) => {
    const { id } = await api.startQuickChat(text, files, level);
    onChoose(id);
  };
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid min-h-full w-full max-w-184 content-center gap-8 px-4 py-6">
          <p className="text-center text-muted">Ask something without choosing an agent.</p>
          <RecentChats chats={chats} onChoose={onChoose} />
        </div>
      </div>
      <Composer
        threadId=""
        agentId=""
        kind="quick"
        busy={false}
        openForm={openForm}
        contacts={contacts}
        start={start}
        thinking={{ levels: thinking.levels, level: level ?? thinking.level, onChange: setLevel }}
        autoFocus
      />
    </>
  );
}
