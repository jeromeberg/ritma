import { useId } from "react";
import type { OpenPage } from "../../shared/plugins.ts";
import type { ThreadKind } from "../../shared/types.ts";
import { api } from "../api.ts";
import type { CommandContext, Confirmation } from "../commands.ts";
import type { Contact } from "../mentions.ts";
import { Button, IconButton } from "../ui/Button.tsx";
import { SharedPage } from "../plugins/chat/SharedPage.tsx";
import { FilePicker } from "../ui/FilePicker.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { PendingFiles } from "./PendingFiles.tsx";
import { ThinkingControl, type ThinkingSetting } from "./ThinkingControl.tsx";
import { suggestionId, SuggestionMenu } from "./SuggestionMenu.tsx";
import { type SendMessage, useComposer } from "./useComposer.ts";

const PLACEHOLDERS: Record<ThreadKind, string> = {
  chat: "Write a message, / for commands or @ for another agent",
  work: "Write a message, / for commands or @ for another agent",
  quick: "Ask anything",
};

function ConfirmationNote({ confirmation: { text, link } }: { confirmation: Confirmation }) {
  return (
    <p>
      {text}{" "}
      {link && (
        <a href={link.href} className="font-medium text-tone underline underline-offset-2">
          {link.label}
        </a>
      )}
    </p>
  );
}

export function Composer({
  placeholder,
  contacts,
  page,
  start,
  autoFocus,
  thinking,
  ...context
}: CommandContext & {
  placeholder?: string;
  contacts: Contact[];
  page?: OpenPage;
  start?: SendMessage;
  autoFocus?: boolean;
  thinking: ThinkingSetting;
}) {
  const { field, text, write, menu, selected, hint, confirmation, action, attachments, canSend, send, onKeyDown } =
    useComposer(context, contacts, page, start);
  const { threadId, kind, busy } = context;
  const menuId = useId();
  const activeOption = menu[selected] && suggestionId(menuId, selected);
  return (
    <div className="mx-auto grid w-full max-w-184 shrink-0 gap-2 px-4 pb-4">
      <ErrorNote>{action.error}</ErrorNote>
      <div role="status" className="px-1 empty:hidden">
        {confirmation && <ConfirmationNote confirmation={confirmation} />}
      </div>
      <SharedPage page={page} />
      <div className="relative rounded-2xl border border-line bg-sheet shadow-sm transition-colors focus-within:border-tone">
        {menu.length > 0 && <SuggestionMenu id={menuId} suggestions={menu} selected={selected} />}
        <PendingFiles files={attachments.files} onRemove={attachments.remove} />
        <textarea
          ref={field}
          data-composer
          aria-label="Message"
          rows={2}
          value={text}
          placeholder={placeholder ?? PLACEHOLDERS[kind]}
          autoFocus={autoFocus}
          aria-autocomplete="list"
          aria-controls={menu.length > 0 ? menuId : undefined}
          aria-activedescendant={activeOption}
          onChange={(event) => write(event.target.value)}
          onKeyDown={onKeyDown}
          onPaste={(event) => {
            if (event.clipboardData.files.length === 0 || event.clipboardData.types.includes("text/plain")) return;
            event.preventDefault();
            attachments.add(event.clipboardData.files);
          }}
          className="block field-sizing-content max-h-60 min-h-16 w-full resize-none bg-transparent px-4 pt-3 leading-relaxed outline-none"
        />
        <div className="flex items-center gap-2 px-2 pb-2">
          <FilePicker label="Files to attach" onFiles={attachments.add}>
            {(open) => <IconButton icon="attach" label="Attach files" onClick={open} />}
          </FilePicker>
          <ThinkingControl {...thinking} />
          <p className="min-w-0 flex-1 truncate text-xs text-muted">
            {hint ? `/${hint.name} takes a ${hint.argument}. ${hint.description}.` : ""}
          </p>
          {busy && kind !== "work" && (
            <Button icon="stop" onClick={() => action.run(() => api.act(threadId, "stop"))}>
              Stop
            </Button>
          )}
          <IconButton
            variant="primary"
            icon="send"
            label={busy ? "Send while the agent works" : "Send"}
            disabled={!canSend}
            onClick={send}
          />
        </div>
      </div>
    </div>
  );
}
