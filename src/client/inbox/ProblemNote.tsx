import { GLOBAL_FILE, SERVER_PROBLEM } from "../../shared/configFiles.ts";
import type { ConfigProblem } from "../../shared/types.ts";
import { api } from "../api.ts";
import { formatTime } from "../format.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";
import { detailsLink, generalLink, PLUGINS_LINK, TEXT_SECTION } from "../useLocation.ts";

function placeToFix(path: string): string | undefined {
  const agentId = /^agents\/([^/]+)/.exec(path)?.[1];
  if (agentId) return detailsLink(agentId);
  if (path.startsWith("plugins/")) return PLUGINS_LINK;
  return path === GLOBAL_FILE ? generalLink(TEXT_SECTION) : undefined;
}

function DismissErrors() {
  const { busy, error, run } = useAction();
  return (
    <>
      <Button className="justify-self-start" disabled={busy} onClick={() => run(api.dismissErrors)}>
        Dismiss server errors
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}

export function ProblemNote({ problem: { path, message, at } }: { problem: ConfigProblem }) {
  const link = placeToFix(path);
  const isServerError = path === SERVER_PROBLEM;
  return (
    <section className="grid min-w-0 gap-2">
      <p className="font-medium wrap-anywhere">
        {isServerError ? "Something failed on the server" : `Problem in ${path}`}
      </p>
      <pre className="text-muted">{message}</pre>
      {at !== undefined && <p className="text-xs text-muted">{formatTime(at)}</p>}
      {link && (
        <a className="justify-self-start text-tone hover:underline" href={link}>
          Open the settings
        </a>
      )}
      {isServerError && <DismissErrors />}
    </section>
  );
}
