import type { PluginSummary } from "../../shared/plugins.ts";
import { api, pluginBase } from "../api.ts";
import { BoxedScreen } from "../plugins/screen/BoxedScreen.tsx";
import { MAX_FILE_BYTES } from "../plugins/screen/readParams.ts";
import { nameOf, parentOf } from "./filePaths.ts";

export function FileScreen({ agentId, path, plugin }: { agentId: string; path: string; plugin: PluginSummary }) {
  const file = {
    name: nameOf(path),
    read: () => api.readWorkspaceFile(agentId, path, MAX_FILE_BYTES),
    save: (name: string, data: ArrayBuffer) => api.uploadFile(agentId, parentOf(path), new File([data], name)),
  };
  return (
    <BoxedScreen
      name={plugin.name}
      base={pluginBase(plugin.id)}
      version={plugin.viewVersion}
      confirm={plugin.confirm}
      changes={plugin.changes}
      agents={plugin.agents}
      file={file}
    />
  );
}
