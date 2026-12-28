import type { AgentSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { detailsLink, go } from "../useLocation.ts";
import { Section } from "./Section.tsx";

export function DeleteAgent({ agent }: { agent: AgentSummary }) {
  const { busy, error, run } = useAction();
  const remove = () =>
    run(async () => {
      await api.deleteAgent(agent.id);
      if (location.hash.startsWith(detailsLink(agent.id))) go("#/");
    });
  return (
    <Section
      title="Delete agent"
      lead="Stops its work and deletes its settings, memory, routines, computer, browser and sign-ins, and every file in its workspace. Its files cannot be brought back. Its old chats stay in the search."
    >
      <div className="grid justify-items-start gap-3">
        <ConfirmButton
          icon="trash"
          label={busy ? "Deleting" : "Delete agent"}
          question={`Delete ${agent.name} and all its files for good?`}
          disabled={busy}
          onConfirm={() => void remove()}
        />
        <ErrorNote>{error}</ErrorNote>
      </div>
    </Section>
  );
}
