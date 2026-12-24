import { useEffect } from "react";
import type { OpenPage, PluginAgent } from "../../../shared/plugins.ts";
import { Arguments } from "../../Arguments.tsx";
import { NewThreadDialog } from "../../panel/NewThreadDialog.tsx";
import { ConfirmDialog } from "./ConfirmDialog.tsx";
import type { PendingQuestion } from "./useQuestion.ts";

type Props = {
  plugin: string;
  agents: PluginAgent[];
  question: PendingQuestion;
  page: OpenPage | undefined;
  onClosed: () => void;
};

function QuestionDialog({ plugin, agents, question, page }: Omit<Props, "onClosed">) {
  const { decide } = question;
  if (question.kind === "thread")
    return (
      <NewThreadDialog
        agents={agents}
        task={question.task}
        page={page}
        onClose={() => decide(false)}
        onStarted={() => decide(true)}
      />
    );
  if (question.kind === "link") {
    return (
      <ConfirmDialog
        title={`Let ${plugin} open this address?`}
        lead="It opens in a new tab. The website receives everything in the address."
        action="Open"
        decide={decide}
      >
        <code className="wrap-anywhere">{question.address}</code>
      </ConfirmDialog>
    );
  }
  const { name, values } = question.call;
  return (
    <ConfirmDialog
      title={`Allow ${plugin} to do this?`}
      lead={
        <>
          Its page wants to use <code>{name}</code> with exactly these values.
        </>
      }
      action="Allow once"
      decide={decide}
    >
      <Arguments values={values} />
    </ConfirmDialog>
  );
}

export function AnswerQuestion({ onClosed, ...dialog }: Props) {
  useEffect(() => () => void setTimeout(onClosed), []);
  return <QuestionDialog {...dialog} />;
}
