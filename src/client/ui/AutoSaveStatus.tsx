import { ErrorNote } from "./Notes.tsx";

export function AutoSaveStatus({ note, error }: { note: string; error: string }) {
  return (
    <>
      <ErrorNote>{error}</ErrorNote>
      <p role="status" className="text-xs text-muted">
        {note || "Changes are saved automatically."}
      </p>
    </>
  );
}
