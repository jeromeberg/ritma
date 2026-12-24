import type { AgentSummary } from "../../shared/types.ts";
import { buttonClass } from "../ui/Button.tsx";
import { Icon } from "../ui/Icon.tsx";
import { EmptyNote } from "../ui/Notes.tsx";
import { detailsLink, NEW_SKILL_ITEM } from "../useLocation.ts";
import { Section } from "./Section.tsx";
import { SkillEditor } from "./SkillEditor.tsx";

function SkillList({ agent }: { agent: AgentSummary }) {
  return (
    <ul className="grid gap-2">
      {agent.skills.map(({ id, description }) => (
        <li key={id}>
          <a
            href={detailsLink(agent.id, "skills", id)}
            className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 hover:bg-sunken"
          >
            <span className="min-w-0 flex-1">
              <span className="block font-medium wrap-anywhere">{id}</span>
              <span className="line-clamp-2 text-muted">
                {description || "No description, so the agent cannot tell when to use it."}
              </span>
            </span>
            <Icon name="chevronRight" className="size-4 text-muted" />
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SkillsSection({ agent, item }: { agent: AgentSummary; item: string }) {
  if (item === NEW_SKILL_ITEM) return <SkillEditor key="new skill" agentId={agent.id} />;
  if (item) return <SkillEditor key={item} agentId={agent.id} skillId={item} />;
  const create = (
    <a href={detailsLink(agent.id, "skills", NEW_SKILL_ITEM)} className={buttonClass("primary")}>
      <Icon name="plus" className="size-4" />
      New skill
    </a>
  );
  const isEmpty = agent.skills.length === 0;
  return (
    <Section
      title="Skills"
      lead="Instructions for a kind of task, in Markdown. The agent opens one only when it needs it."
      action={isEmpty ? undefined : create}
    >
      {isEmpty ? (
        <EmptyNote action={create}>
          No skills yet. Write one for something you explain to {agent.name} again and again.
        </EmptyNote>
      ) : (
        <SkillList agent={agent} />
      )}
    </Section>
  );
}
