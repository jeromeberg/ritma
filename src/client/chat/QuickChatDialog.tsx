import { type ComponentProps, type MouseEvent, useLayoutEffect, useRef } from "react";
import { QUICK_CHAT_HOURS, QUICK_CHAT_NAME } from "../../shared/quickChats.ts";
import type { AppState, ThreadSummary } from "../../shared/types.ts";
import { Button, buttonClass, IconButton } from "../ui/Button.tsx";
import { threadLink } from "../useLocation.ts";
import { useOpenThread } from "../useOpenThread.ts";
import { focusComposer } from "./frontComposer.ts";
import { NewQuickChat } from "./NewQuickChat.tsx";
import { ThreadBody } from "./ThreadBody.tsx";
import type { QuickChatState } from "./useQuickChat.ts";

type Conversation = Pick<
  ComponentProps<typeof ThreadBody>,
  "transcript" | "approvals" | "bookmarks" | "contacts" | "onLoadEarlier" | "openForm"
>;
type Props = Conversation & { state: AppState; quickChat: QuickChatState };

function useOpenDialog(open: boolean) {
  const element = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    if (!open) return element.current?.close();
    element.current?.showModal();
    focusComposer();
  }, [open]);
  return element;
}

function Header({ thread, quickChat }: { thread: ThreadSummary | undefined; quickChat: QuickChatState }) {
  return (
    <header className="flex shrink-0 items-center gap-2 px-4 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-base leading-tight" title={thread?.title}>
          {thread?.title ?? QUICK_CHAT_NAME}
        </h2>
        <p className="mt-0.5 truncate text-xs text-muted">Disappears {QUICK_CHAT_HOURS} hours after the last message</p>
      </div>
      {thread && (
        <>
          <Button icon="plus" onClick={quickChat.startNew}>
            New chat
          </Button>
          <a
            href={threadLink(thread.id, true)}
            title="See the prompt, tools, events and cost"
            className={buttonClass("quiet")}
          >
            Inspect
          </a>
        </>
      )}
      <IconButton icon="close" label="Close" onClick={quickChat.close} />
    </header>
  );
}

export function QuickChatDialog({ state, quickChat, ...conversation }: Props) {
  const element = useOpenDialog(quickChat.open);
  const { thread, isLoading } = useOpenThread(state, quickChat.threadId);
  const closeOnLeaving = (event: MouseEvent) => {
    const isBackdrop = event.target === element.current;
    const isLink = (event.target as Element).closest("a[href^='#']") !== null;
    if (isBackdrop || (isLink && !event.defaultPrevented)) quickChat.close();
  };
  const closeUnlessReopened = () => {
    if (!element.current?.open) quickChat.close();
  };
  return (
    <dialog
      ref={element}
      aria-label={QUICK_CHAT_NAME}
      onClick={closeOnLeaving}
      onClose={closeUnlessReopened}
      className="h-dvh max-h-none w-screen max-w-none bg-sheet text-ink shadow-2xl md:h-[min(44rem,88dvh)] md:w-[min(48rem,calc(100vw-3rem))] md:rounded-2xl md:border md:border-line"
    >
      <div className="flex h-full flex-col">
        <Header thread={thread} quickChat={quickChat} />
        {thread ? (
          <ThreadBody {...conversation} agent={undefined} thread={thread} targetMessage={null} />
        ) : (
          !isLoading && (
            <NewQuickChat
              chats={state.quickChats}
              contacts={conversation.contacts}
              openForm={conversation.openForm}
              thinking={state.quickChatThinking}
              onChoose={quickChat.choose}
            />
          )
        )}
      </div>
    </dialog>
  );
}
