import type { BundledPlugin } from "../../shared/plugins.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

export function InstallButton({
  plugin: { id, name, version, isInstalled },
  installedVersion,
  onInstalled,
}: {
  plugin: BundledPlugin;
  installedVersion?: string;
  onInstalled: () => void;
}) {
  const { busy, error, run } = useAction();
  const verb = isInstalled ? "Update" : "Install";
  const install = async () => {
    if (await run(() => api.installBundledPlugin(id))) onInstalled();
  };
  return (
    <>
      <Button variant="primary" aria-label={`${verb} ${name}`} disabled={busy} onClick={install}>
        {busy ? "Installing" : verb}
        {!busy && isInstalled && version !== installedVersion && ` to ${version}`}
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}
