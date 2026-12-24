import { type FormEvent, useEffect, useState } from "react";
import { slugFrom, slugWhileTyping } from "../../shared/slug.ts";
import { api } from "../api.ts";
import { Button, buttonClass } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { Field, Input, TextArea } from "../ui/Field.tsx";
import { ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { detailsLink } from "../useLocation.ts";
import { usePrefill } from "../usePrefill.ts";
import { useUnsavedChanges } from "../unsavedChanges.ts";
import { Section } from "./Section.tsx";
import { NEW_SKILL, readSkill, withDescription, withInstructions } from "./skillText.ts";

const TEXT_STYLE = "min-h-[40dvh] font-mono text-[0.8125rem] leading-relaxed";

function SkillFields({ text, onChange }: { text: string; onChange: (text: string) => void }) {
  const { description, instructions } = readSkill(text);
  return (
    <>
      <Field
        label="When to use it"
        hint="The agent always sees this line and decides from it whether to open the skill."
      >
        <Input
          required
          maxLength={500}
          placeholder="Use when asked to write release notes"
          value={description}
          onChange={(event) => onChange(withDescription(text, event.target.value))}
        />
      </Field>
      <Field label="Instructions" hint="Markdown. Read only when the skill is used, so it can be long.">
        <TextArea
          required
          className={TEXT_STYLE}
          value={instructions}
          onChange={(event) => onChange(withInstructions(text, event.target.value))}
        />
      </Field>
    </>
  );
}

function useSkillFile(agentId: string, skillId: string | undefined) {
  const [saved, setSaved] = useState(skillId === undefined ? NEW_SKILL : undefined);
  const [text, setText] = useState(NEW_SKILL);
  const [note, setNote] = useState("");
  const action = useAction();
  useEffect(() => {
    if (skillId === undefined) return;
    void action.run(async () => {
      const file = await api.skill(agentId, skillId);
      setSaved(file.text);
      setText(file.text);
    });
  }, [agentId, skillId]);
  const isChanged = saved !== undefined && text !== saved;
  useUnsavedChanges(isChanged);
  const write = (value: string) => {
    setText(value);
    setNote("");
  };
  const save = (id: string) =>
    action.run(async () => {
      await api.saveSkill(agentId, id, skillId === undefined ? "" : (saved ?? ""), text);
      setSaved(text);
      setNote("Saved");
    });
  return { ...action, text, write, save, note, isChanged, isLoaded: saved !== undefined };
}

export function SkillEditor({ agentId, skillId }: { agentId: string; skillId?: string }) {
  const isNew = skillId === undefined;
  const prefilled = usePrefill("skill");
  const [name, setName] = useState(skillId ?? prefilled);
  const [asMarkdown, setAsMarkdown] = useState(false);
  const { text, write, save, run, busy, error, note, isChanged, isLoaded } = useSkillFile(agentId, skillId);
  const showsMarkdown = asMarkdown || !readSkill(text).isReadable;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const id = slugFrom(name);
    if ((await save(id)) && isNew) location.replace(detailsLink(agentId, "skills", id));
  };
  const remove = async () => {
    if (await run(() => api.removeSkill(agentId, skillId!))) location.replace(detailsLink(agentId, "skills"));
  };
  if (!isLoaded) return <LoadingNote error={error} />;
  return (
    <Section
      title={isNew ? "New skill" : skillId}
      action={
        <Button aria-pressed={showsMarkdown} onClick={() => setAsMarkdown(!asMarkdown)}>
          {showsMarkdown ? "Show as a form" : "Edit as Markdown"}
        </Button>
      }
    >
      <form onSubmit={submit} className="grid gap-5">
        {isNew && (
          <Field label="Name" hint="Lowercase letters, digits and dashes.">
            <Input
              required
              autoFocus
              placeholder="release-notes"
              value={name}
              onChange={(event) => setName(slugWhileTyping(event.target.value))}
            />
          </Field>
        )}
        {showsMarkdown ? (
          <TextArea
            aria-label="Skill file"
            className={TEXT_STYLE}
            value={text}
            onChange={(event) => write(event.target.value)}
          />
        ) : (
          <SkillFields text={text} onChange={write} />
        )}
        <ErrorNote>{error}</ErrorNote>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {!isNew && (
            <span className="mr-auto">
              <ConfirmButton
                label="Delete skill"
                question="Delete this skill?"
                icon="trash"
                disabled={busy}
                onConfirm={remove}
              />
            </span>
          )}
          <span role="status" className="text-xs text-muted">
            {note}
          </span>
          <a href={detailsLink(agentId, "skills")} className={buttonClass()}>
            Back to skills
          </a>
          <Button type="submit" variant="primary" disabled={busy || !isChanged || !name}>
            {isNew ? "Create skill" : "Save changes"}
          </Button>
        </div>
      </form>
    </Section>
  );
}
