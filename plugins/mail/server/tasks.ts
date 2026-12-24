import { openJsonFile } from "../../common/server/jsonFile.ts";
import { MAX_HANDOVERS, MAX_OPEN_TASKS } from "../shared/limits.ts";
import type { Rule, Task } from "../shared/protocol.ts";
import type { Account } from "./accounts.ts";
import { parseMessageId } from "./messageId.ts";
import type { Listed } from "./messages.ts";

type OpenTask = Task & { handovers: number };
type Position = { uidValidity: string; lastUid: number };
type Stored = { tasks: Record<string, OpenTask>; positions: Record<string, Position> };
export type Tasks = ReturnType<typeof openTasks>;

const textOf = ({ from, to, subject }: Listed, field: Rule["field"]) =>
  field === "subject"
    ? subject
    : (field === "from" ? from : to).map(({ name, address }) => `${name} ${address}`).join(" ");
const matches =
  (message: Listed) =>
  ({ field, text }: Rule) =>
    textOf(message, field).toLowerCase().includes(text.toLowerCase());

export function openTasks(path: string) {
  const file = openJsonFile<Stored>(path, { tasks: {}, positions: {} });
  const { tasks, positions } = file.content;

  const forgetOldest = () => {
    for (const id of Object.keys(tasks).slice(0, -MAX_OPEN_TASKS)) delete tasks[id];
  };
  const forgetAccount = (account: string) => {
    for (const id of Object.keys(tasks)) if (parseMessageId(id).account === account) delete tasks[id];
  };
  return {
    of: (id: string): Task | null => (tasks[id] ? { agent: tasks[id].agent } : null),
    positionOf: (account: string): Position | undefined => positions[account],
    openFor: (agent: string, accounts: Account[]): string[] =>
      Object.entries(tasks)
        .filter(
          ([id, task]) =>
            (task.agent ?? agent) === agent && accounts.some((account) => account.id === parseMessageId(id).account),
        )
        .map(([id]) => id),
    waitingIn: (account: Account) =>
      Object.entries(tasks)
        .filter(([id]) => parseMessageId(id).account === account.id)
        .map(([, { agent }]) => agent),
    receive({ id: account, agents, rules }: Account, messages: Listed[], position: Position): (string | null)[] {
      const isRenumbered = positions[account] && positions[account].uidValidity !== position.uidValidity;
      if (isRenumbered) forgetAccount(account);
      positions[account] = position;
      const assignees =
        agents.length === 0
          ? []
          : messages.map((message) => {
              const agent = rules.find(matches(message))?.agent ?? null;
              tasks[message.id] = { agent, handovers: 0 };
              return agent;
            });
      forgetOldest();
      file.save();
      return assignees;
    },
    assign(id: string, agent: string) {
      const handovers = (tasks[id]?.handovers ?? 0) + 1;
      if (handovers > MAX_HANDOVERS)
        throw new Error("This message was passed on too often. Ask the user what to do with it.");
      tasks[id] = { agent, handovers };
      forgetOldest();
      file.save();
    },
    releaseFrom({ id: account, agents }: Account) {
      for (const [id, task] of Object.entries(tasks))
        if (parseMessageId(id).account === account && task.agent !== null && !agents.includes(task.agent))
          task.agent = null;
      file.save();
    },
    finish(id: string) {
      delete tasks[id];
      file.save();
    },
    removeAccount(account: string) {
      forgetAccount(account);
      delete positions[account];
      file.save();
    },
  };
}
