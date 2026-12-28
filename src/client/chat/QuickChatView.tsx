import { useState } from "react";
import type { ThinkingChoice, ThinkingLevel } from "../../shared/agents.ts";
import { QUICK_CHAT_HOURS, QUICK_CHAT_NAME } from "../../shared/quickChats.ts";
import type { ThreadSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import type { OpenForm } from "../commands.ts";
import { formatTime } from "../format.ts";
import type { Contact } from "../mentions.ts";
import { go, threadLink } from "../useLocation.ts";
import { Composer } from "./Composer.tsx";
import type { SendMessage } from "./useComposer.ts";

type Props = { chats: ThreadSummary[]; contacts: Contact[]; openForm: OpenForm; thinking: ThinkingChoice };

function RecentChats({ chats }: Pick<Props, "chats">) {
  if (chats.length === 0) return null;
  return (
    <section aria-labelledby="recent-quick-chats" className="grid gap-1">
      <h2 id="recent-quick-chats" className="px-3 text-xs font-medium text-muted">
        Recent
      </h2>
      <ul>
        {chats.map(({ id, title, finishedAt, createdAt }) => (
          <li key={id}>
            <a href={threadLink(id)} className="flex items-baseline gap-3 rounded-xl px-3 py-2 hover:bg-sunken">
              <span className="min-w-0 flex-1 truncate">{title}</span>
              <time className="shrink-0 text-xs text-muted">{formatTime(finishedAt ?? createdAt)}</time>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function QuickChatView({ chats, contacts, openForm, thinking }: Props) {
  const [level, setLevel] = useState<ThinkingLevel>();
  const start: SendMessage = async (text, files) => {
    const { id } = await api.startQuickChat(text, files, level);
    go(threadLink(id));
  };
  return (
    <main className="flex min-h-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto grid min-h-full w-full max-w-184 content-center gap-8 px-4 py-6">
          <div className="grid gap-1 text-center">
            <h1 className="text-base font-medium">{QUICK_CHAT_NAME}</h1>
            <p className="text-muted">
              Ask something without choosing an agent. It disappears {QUICK_CHAT_HOURS} hours after the last message.
            </p>
          </div>
          <RecentChats chats={chats} />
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
    </main>
  );
}
