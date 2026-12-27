import type { PluginSummary } from "../../shared/plugins.ts";
import { IconButton } from "../ui/Button.tsx";
import { nameOf, visibleName } from "./filePaths.ts";
import { FileScreen } from "./FileScreen.tsx";

type Props = { agentId: string; path: string; plugin: PluginSummary; onClose: () => void };

export function OpenedFile({ agentId, path, plugin, onClose }: Props) {
  const name = visibleName(nameOf(path));
  return (
    <div className="flex h-full flex-col gap-2">
      <header className="flex items-center gap-1.5">
        <IconButton icon="chevronLeft" label="Back to the file" onClick={onClose} />
        <h3 className="min-w-0 flex-1 truncate" title={name}>
          {name}
          <span className="block text-xs font-normal text-muted">In {plugin.name}</span>
        </h3>
      </header>
      <FileScreen agentId={agentId} path={path} plugin={plugin} />
    </div>
  );
}
