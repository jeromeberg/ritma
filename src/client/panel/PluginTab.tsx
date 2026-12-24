import type { PluginSummary } from "../../shared/plugins.ts";
import { pluginBase } from "../api.ts";
import { BoxedScreen } from "../plugins/screen/BoxedScreen.tsx";
import { Select } from "../ui/Field.tsx";
import { EnlargeButton, type Enlarging } from "./EnlargeButton.tsx";

type Props = Enlarging & { plugin: PluginSummary; choices: PluginSummary[]; onChoose: (pluginId: string) => void };

export function PluginTab({ plugin, choices, onChoose, ...enlarging }: Props) {
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-2 empty:hidden">
        {choices.length > 1 && (
          <Select aria-label="Plugin" className="min-w-0 flex-1 py-1.5" value={plugin.id} onChange={(event) => onChoose(event.target.value)}>
            {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </Select>
        )}
        <EnlargeButton {...enlarging} />
      </div>
      <BoxedScreen name={plugin.name} base={pluginBase(plugin.id)} version={plugin.viewVersion} confirm={plugin.confirm} changes={plugin.changes} agents={plugin.agents} />
    </div>
  );
}
