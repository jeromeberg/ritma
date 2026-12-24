import { useState } from "react";
import type { PluginDetails, PluginDraft } from "../../shared/plugins.ts";
import type { McpTool } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { FileList, ToolList } from "./PluginContents.tsx";
import { imageOf } from "./pluginFacts.ts";

function UnknownTools({
  draftId,
  image,
  onStarted,
}: {
  draftId: string;
  image: string;
  onStarted: (tools: McpTool[]) => void;
}) {
  const { busy, error, run } = useAction();
  const start = () => run(async () => onStarted((await api.startDraft(draftId)).tools));
  return (
    <div className="grid justify-items-start gap-2">
      <p className="text-attention wrap-anywhere">
        Not known yet. It runs in its own Docker image, {image}, which starts only when you try it.
      </p>
      <Button icon="play" disabled={busy} onClick={start}>
        {busy ? "Starting" : "Start it and list its tools"}
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}

function Removed({ kind, names }: { kind: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <p className="mt-2 text-attention wrap-anywhere">
      {kind} removed: {names.join(", ")}
    </p>
  );
}

export function DraftContents({
  draft: { id, manifest, tools: knownTools, files },
  installed,
}: {
  draft: PluginDraft;
  installed: PluginDetails | null;
}) {
  const [startedTools, setStartedTools] = useState<McpTool[]>();
  const tools = startedTools ?? knownTools;
  const image = !startedTools && tools.length === 0 ? imageOf(manifest.server) : undefined;
  const oldTools = installed?.tools ?? [];
  const removedTools = image ? [] : oldTools.filter(({ name }) => !tools.some((tool) => tool.name === name));
  return (
    <>
      <section>
        <h2 className="mb-2 text-base">Tools for agents</h2>
        {image && <UnknownTools draftId={id} image={image} onStarted={setStartedTools} />}
        {!image && tools.length === 0 && <p className="text-muted">It gives agents no tools.</p>}
        <ToolList tools={tools} isNew={(name) => installed !== null && !oldTools.some((tool) => tool.name === name)} />
        <Removed kind="Tools" names={removedTools.map(({ title, name }) => title || name)} />
      </section>
      <section>
        <h2 className="mb-2 text-base">Files</h2>
        <FileList files={files} isNew={(file) => installed !== null && !installed.files.includes(file)} />
        {installed && <Removed kind="Files" names={installed.files.filter((file) => !files.includes(file))} />}
      </section>
    </>
  );
}
