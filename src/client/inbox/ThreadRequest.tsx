import { type FormEvent, type KeyboardEvent, useState } from "react";
import type { AgentSummary, NeedsYou, ThreadSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { canContinue, ContinueButton } from "../ContinueButton.tsx";
import { Markdown } from "../Markdown.tsx";
import { Button } from "../ui/Button.tsx";
import { TextArea } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { isSubmitKey } from "../submitKey.ts";
import { useAction } from "../useAction.ts";
import { detailsLink } from "../useLocation.ts";

function AnswerForm({ threadId }: { threadId: string }) {
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() && !busy && (await run(() => api.send(threadId, text, [])))) setText("");
  };
  const sendWithEnter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isSubmitKey(event)) void send(event);
  };
  return (
    <form className="grid gap-2" onSubmit={send}>
      <TextArea
        aria-label="Your answer"
        placeholder="Write your answer"
        rows={2}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={sendWithEnter}
      />
      <ErrorNote>{error}</ErrorNote>
      <Button type="submit" variant="primary" className="justify-self-start" disabled={busy || !text.trim()}>
        Send answer
      </Button>
    </form>
  );
}

function ContinueActions({ thread, kind }: { thread: ThreadSummary; kind: NeedsYou["kind"] }) {
  const action = useAction();
  return (
    <>
      <ErrorNote>{action.error}</ErrorNote>
      <div className="flex flex-wrap items-center gap-3">
        <ContinueButton thread={thread} kind={kind} action={action} variant="primary" />
        {kind === "budget" && (
          <a className="text-tone hover:underline" href={detailsLink(thread.agentId, "limits")}>
            Change the limits
          </a>
        )}
      </div>
    </>
  );
}

const HEADINGS: Record<NeedsYou["kind"], string> = {
  question: "asks you",
  budget: "reached a limit",
  uncertain: "was interrupted and needs you to check",
  error: "stopped because of an error",
};

type Props = { thread: ThreadSummary; agent: AgentSummary | undefined; needsYou: NeedsYou };

export function ThreadRequest({ thread, agent, needsYou: { kind, detail } }: Props) {
  return (
    <section className="grid min-w-0 gap-3">
      <p className="font-medium">
        {agent?.name ?? thread.agentId} {HEADINGS[kind]}
      </p>
      {kind === "question" ? <Markdown text={detail} /> : <p className="whitespace-pre-wrap wrap-anywhere">{detail}</p>}
      {canContinue(kind) ? <ContinueActions thread={thread} kind={kind} /> : <AnswerForm threadId={thread.id} />}
    </section>
  );
}
