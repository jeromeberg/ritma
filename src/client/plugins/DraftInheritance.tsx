import type { PluginDraft } from "../../shared/plugins.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { listOf } from "../servers/serverFacts.ts";

type Props = { draft: PluginDraft; agents: AgentSummary[]; busy: boolean; onDeleteData: () => void };

function describeAgents(names: string[], isUpdate: boolean): string {
  if (names.length === 0)
    return isUpdate
      ? "It stays off for every agent."
      : "It is off for every agent until you turn it on in an agent's details.";
  return `${listOf(names)} already ${names.length === 1 ? "has" : "have"} it turned on or ${names.length === 1 ? "has" : "have"} permission rules for it. Those apply at once, so some tools may run without asking you.`;
}

export function DraftInheritance({ draft: { id, isUpdate, inherits }, agents, busy, onDeleteData }: Props) {
  const names = inherits.agents.map((agentId) => agents.find((agent) => agent.id === agentId)?.name ?? agentId);
  const agentsText = describeAgents(names, isUpdate);
  if (!inherits.hasData && inherits.keys.length === 0 && names.length === 0)
    return <p className="text-muted">{agentsText}</p>;
  return (
    <section role="note" className="grid gap-2 rounded-xl bg-attention-soft px-4 py-3 wrap-anywhere">
      <h2 className="text-base text-attention">
        {isUpdate
          ? "The new version gets what the plugin has now"
          : `Things are left from an earlier plugin called ${id}`}
      </h2>
      <ul className="list-disc pl-5">
        {inherits.hasData && (
          <li>It can read and change the data {isUpdate ? "saved so far" : "the earlier plugin saved"}.</li>
        )}
        {inherits.keys.length > 0 && (
          <li>
            It gets the saved {inherits.keys.length === 1 ? "key" : "keys"} {listOf(inherits.keys)}.
          </li>
        )}
        <li>{agentsText}</li>
      </ul>
      {inherits.hasData && (
        <div>
          <ConfirmButton
            icon="trash"
            label="Delete the old data first"
            question="Delete all of the old data? This cannot be undone."
            disabled={busy}
            onConfirm={onDeleteData}
          />
        </div>
      )}
    </section>
  );
}
