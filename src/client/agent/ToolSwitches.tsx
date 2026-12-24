import { AGENT_TOOLS, type AgentSettings, type AgentTool } from "../../shared/agents.ts";
import { Switch } from "../ui/Switch.tsx";
import { TOOL_DESCRIPTIONS } from "./toolDescriptions.ts";

export type ToolSettings = Pick<AgentSettings, "tools" | "network" | "computer" | "desktop">;
type Props = { draft: ToolSettings; change: (values: Partial<ToolSettings>) => void };
type SwitchRowProps = {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

function SwitchRow({ label, hint, checked, disabled, onChange }: SwitchRowProps) {
  return (
    <li className="flex items-center justify-between gap-4 py-2.5">
      <span>
        <span className="block font-medium">{label}</span>
        <span className="text-muted">{hint}</span>
      </span>
      <Switch label={label} checked={checked} disabled={disabled} onChange={onChange} />
    </li>
  );
}

export function ToolSwitches({ draft, change }: Props) {
  const toggle = (tool: AgentTool, isOn: boolean) =>
    change({ tools: AGENT_TOOLS.filter((each) => (each === tool ? isOn : draft.tools.includes(each))) });
  return (
    <ul className="divide-y divide-line">
      {AGENT_TOOLS.map((tool) => (
        <SwitchRow
          key={tool}
          {...TOOL_DESCRIPTIONS[tool]}
          checked={draft.tools.includes(tool)}
          onChange={(isOn) => toggle(tool, isOn)}
        />
      ))}
      <SwitchRow
        label="Network in the container"
        hint="Lets shell commands reach the internet and your local network. The shell then asks before each command."
        checked={draft.network}
        disabled={draft.computer}
        onChange={(network) => change({ network })}
      />
      <SwitchRow
        label="Own computer"
        hint="A machine that stays, where the agent can install programs with sudo. The shell and file tools then run there. It has internet, but cannot reach this server or your private network."
        checked={draft.computer}
        onChange={(computer) => change({ computer, desktop: computer && draft.desktop })}
      />
      <SwitchRow
        label="Desktop"
        hint="A visible desktop on its own computer that you can watch and take over. It needs about 1 GB of memory and a model that reads images."
        checked={draft.desktop}
        disabled={!draft.computer}
        onChange={(desktop) => change({ desktop })}
      />
    </ul>
  );
}
