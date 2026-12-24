import type { ComputerInfo, ComputerSnapshot } from "../../shared/computer.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { api, type ComputerAction } from "../api.ts";
import { formatSize, formatTime } from "../format.ts";
import { Button, IconButton } from "../ui/Button.tsx";
import { ConfirmButton } from "../ui/ConfirmButton.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { useLoaded } from "../useLoaded.ts";
import { Section } from "./Section.tsx";

const STATUS = {
  none: "Not created yet. It starts when the agent first uses it.",
  stopped: "Stopped",
  running: "Running",
};

type RowProps = {
  snapshot: ComputerSnapshot;
  canRestore: boolean;
  busy: boolean;
  act: (action: ComputerAction) => void;
};

function SnapshotRow({ snapshot: { id, createdAt, bytes }, canRestore, busy, act }: RowProps) {
  return (
    <li className="flex flex-wrap items-center gap-2 py-2">
      <span className="min-w-40 flex-1">
        {formatTime(createdAt)} <span className="text-muted">{formatSize(bytes)}</span>
      </span>
      {canRestore && (
        <ConfirmButton
          label="Restore"
          question="Restore it? Programs and settings changed since then are lost. Files in /workspace stay as they are now."
          disabled={busy}
          onConfirm={() => act({ kind: "restore", snapshot: id })}
        />
      )}
      <ConfirmButton
        label="Delete snapshot"
        question="Delete it for good?"
        disabled={busy}
        onConfirm={() => act({ kind: "removeSnapshot", snapshot: id })}
      />
    </li>
  );
}

function DiskUse({ info: { systemBytes, workspaceBytes, usesMuchDisk } }: { info: ComputerInfo }) {
  const workspace = workspaceBytes === null ? "measured while it runs" : formatSize(workspaceBytes);
  return (
    <div className={usesMuchDisk ? "rounded-xl bg-attention-soft p-3 text-attention" : ""}>
      <p>
        Installed programs and system changes: {formatSize(systemBytes)}. Files in /workspace: {workspace}.
      </p>
      <p className={usesMuchDisk ? "" : "text-muted"}>
        {usesMuchDisk ? "This is a lot. " : ""}Memory, processors and processes are limited. Disk space is not: a
        computer that fills the disk affects the whole server.
      </p>
    </div>
  );
}

export function ComputerSection({ agent }: { agent: AgentSummary }) {
  const {
    data: info,
    error,
    loading,
    refresh,
  } = useLoaded(() => api.computer(agent.id), `${agent.computer}/${agent.workspaceChanges}`);
  const action = useAction();
  const act = (request: ComputerAction) => void action.run(() => api.changeComputer(agent.id, request)).then(refresh);
  if (!agent.computer && (!info || (info.status === "none" && info.snapshots.length === 0))) return null;
  const busy = action.busy;
  return (
    <Section
      title="This agent's computer"
      lead={agent.computer ? "Changes here apply at once." : "It is switched off and kept until you delete it."}
      action={<IconButton icon="refresh" label="Refresh" disabled={loading} onClick={() => void refresh()} />}
    >
      <ErrorNote>{action.error || error}</ErrorNote>
      {!info && !error && <p className="text-muted">Loading</p>}
      {info && (
        <>
          <p role="status" className="font-medium">
            {busy ? "Working, this can take a minute" : STATUS[info.status]}
          </p>
          <DiskUse info={info} />
          <div className="flex flex-wrap items-center gap-2">
            {agent.computer && (
              <ConfirmButton
                icon="refresh"
                label="Restart"
                question="Restart it? Everything that runs on it stops."
                disabled={busy}
                onConfirm={() => act({ kind: "restart" })}
              />
            )}
            {info.status !== "none" && (
              <Button icon="camera" disabled={busy} onClick={() => act({ kind: "snapshot" })}>
                Snapshot
              </Button>
            )}
            {agent.computer && (
              <ConfirmButton
                label="Reset"
                question="Start with a clean system? Installed programs and all files outside /workspace are lost. /workspace and snapshots stay."
                disabled={busy}
                onConfirm={() => act({ kind: "reset" })}
              />
            )}
            <ConfirmButton
              icon="trash"
              label="Delete"
              question="Delete the computer? Installed programs, files outside /workspace and all snapshots are lost. /workspace stays."
              disabled={busy}
              onConfirm={() => act({ kind: "remove" })}
            />
          </div>
          <p className="text-muted">A snapshot keeps the system and its programs, without /workspace.</p>
          {info.snapshots.length > 0 && (
            <ul aria-label="Snapshots" className="divide-y divide-line">
              {info.snapshots.map((snapshot) => (
                <SnapshotRow key={snapshot.id} snapshot={snapshot} canRestore={agent.computer} busy={busy} act={act} />
              ))}
            </ul>
          )}
        </>
      )}
    </Section>
  );
}
