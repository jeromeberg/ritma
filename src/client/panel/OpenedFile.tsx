import type { PluginSummary } from "../../shared/plugins.ts";
import { api, pluginBase } from "../api.ts";
import { BoxedScreen } from "../plugins/screen/BoxedScreen.tsx";
import { MAX_FILE_BYTES } from "../plugins/screen/readParams.ts";
import { IconButton } from "../ui/Button.tsx";
import { EnlargeButton, type Enlarging } from "./EnlargeButton.tsx";
import { nameOf, parentOf, visibleName } from "./filePaths.ts";

type Props = Enlarging & { agentId: string; path: string; plugin: PluginSummary; onClose: () => void };

export function OpenedFile({ agentId, path, plugin, onClose, ...enlarging }: Props) {
  const file = {
    name: nameOf(path),
    read: () => api.readWorkspaceFile(agentId, path, MAX_FILE_BYTES),
    save: (name: string, data: ArrayBuffer) => api.uploadFile(agentId, parentOf(path), new File([data], name)),
  };
  return (
    <div className="flex h-full flex-col gap-2">
      <header className="flex items-center gap-1.5">
        <IconButton icon="chevronLeft" label="Back to the file" onClick={onClose} />
        <h3 className="min-w-0 flex-1 truncate" title={visibleName(file.name)}>{visibleName(file.name)}<span className="block text-xs font-normal text-muted">In {plugin.name}</span></h3>
        <EnlargeButton {...enlarging} />
      </header>
      <BoxedScreen name={plugin.name} base={pluginBase(plugin.id)} version={plugin.viewVersion} confirm={plugin.confirm} changes={plugin.changes} agents={plugin.agents} file={file} />
    </div>
  );
}
