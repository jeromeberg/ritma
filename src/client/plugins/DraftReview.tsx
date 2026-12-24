import type { AppState } from "../../shared/types.ts";
import { draftBase } from "../api.ts";
import { formatTime } from "../format.ts";
import { Button } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote, LoadingNote } from "../ui/Notes.tsx";
import { Page } from "../ui/Page.tsx";
import { DraftContents } from "./DraftContents.tsx";
import { DraftDifference } from "./DraftDifference.tsx";
import { DraftFacts } from "./DraftFacts.tsx";
import { DraftInheritance } from "./DraftInheritance.tsx";
import { DraftTrial } from "./DraftTrial.tsx";
import { PluginReadme } from "./PluginReadme.tsx";
import { PluginTitle } from "./PluginTitle.tsx";
import { useDraftReview } from "./useDraftReview.ts";

export function DraftReview({ id, state }: { id: string; state: AppState }) {
  const { review, hasChanged, busy, error, deleteData, showLatest, install, discard } = useDraftReview(id);
  const waiting = state.pluginDrafts.find((draft) => draft.id === id);
  if (!waiting) return <Page title="This draft is gone">It was installed or discarded.</Page>;
  if (!review)
    return (
      <Page title={waiting.name}>
        <LoadingNote error={error} />
      </Page>
    );
  const { draft, installed } = review;
  const { manifest, isUpdate, hash } = draft;
  const isOutdated = waiting.hash !== hash;
  const author = state.agents.find((agent) => agent.id === draft.agentId)?.name ?? draft.agentId;
  return (
    <Page
      title={<PluginTitle plugin={manifest} />}
      lead={
        <>
          {manifest.description && <span className="block">{manifest.description}</span>}
          {isUpdate ? "An update" : "A new plugin"} built by {author}, sent {formatTime(draft.submittedAt)}.
        </>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)] gap-7">
        {hasChanged && !isOutdated && (
          <p role="alert" className="rounded-lg bg-attention-soft px-3 py-2 text-attention">
            The draft changed. This is the new version, so check it again before you install it.
          </p>
        )}
        {isOutdated && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-lg bg-attention-soft px-3 py-2 text-attention"
          >
            <p className="min-w-0 flex-1 basis-60">{author} changed this draft while you were looking at it.</p>
            <Button disabled={busy} onClick={showLatest}>
              Show the new version
            </Button>
          </div>
        )}
        <section>
          <h2 className="mb-2 text-base">What it is and may do</h2>
          <DraftFacts draft={draft} />
        </section>
        {draft.readme !== null && !isOutdated && (
          <section>
            <h2 className="mb-2 text-base">How it describes itself</h2>
            <PluginReadme name={manifest.name} readme={draft.readme} base={draftBase(id)} files={draft.files} />
          </section>
        )}
        {!isOutdated && <DraftTrial key={hash} draft={draft} />}
        <DraftContents key={`contents-${hash}`} draft={draft} installed={installed} />
        <DraftDifference key={`difference-${hash}`} text={draft.difference} isUpdate={isUpdate} />
        <footer className="grid gap-3 border-t border-line pt-5">
          <DraftInheritance draft={draft} agents={state.agents} busy={busy} onDeleteData={() => void deleteData()} />
          <ErrorNote>{error}</ErrorNote>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" disabled={busy || isOutdated} onClick={install}>
              {isUpdate ? "Install the update" : "Install"}
            </Button>
            <ConfirmButton
              label="Discard"
              question="Discard this draft?"
              disabled={busy}
              onConfirm={() => void discard()}
            />
          </div>
        </footer>
      </div>
    </Page>
  );
}
