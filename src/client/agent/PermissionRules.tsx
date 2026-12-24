import { useId, useState } from "react";
import type { AgentSettings, Permission } from "../../shared/agents.ts";
import { Button, IconButton } from "../ui/Button.tsx";
import { Input } from "../ui/Field.tsx";
import { PermissionChoice } from "./PermissionChoice.tsx";
import { TOOL_NAMES } from "./toolDescriptions.ts";

type Rules = AgentSettings["permissions"];
type Props = { rules: Rules; onChange: (rules: Rules) => void };

function NewRule({ rules, onChange }: Props) {
  const [tool, setTool] = useState("");
  const [permission, setPermission] = useState<Permission>("ask");
  const listId = useId();
  const canAdd = tool.trim() !== "" && !(tool.trim() in rules);
  const add = () => {
    if (!canAdd) return;
    onChange({ ...rules, [tool.trim()]: permission });
    setTool("");
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="min-w-0 flex-1 basis-48">
        <Input
          aria-label="Tool name"
          list={listId}
          placeholder="Tool name, or a start ending in *"
          className="py-1.5"
          value={tool}
          onChange={(event) => setTool(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
        />
      </span>
      <datalist id={listId}>
        {TOOL_NAMES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <PermissionChoice
        label="Permission for the new rule"
        value={permission}
        onChange={(value) => setPermission(value ?? "ask")}
      />
      <Button icon="plus" disabled={!canAdd} onClick={add}>
        Add rule
      </Button>
    </div>
  );
}

export function PermissionRules({ rules, onChange }: Props) {
  const remove = (tool: string) =>
    onChange(Object.fromEntries(Object.entries(rules).filter(([name]) => name !== tool)));
  return (
    <div className="grid gap-3">
      <ul className="divide-y divide-line">
        {Object.entries(rules).map(([tool, permission]) => (
          <li key={tool} className="flex items-center gap-2 py-2">
            <code className="min-w-0 flex-1 wrap-anywhere">{tool}</code>
            <PermissionChoice
              label={`Permission for ${tool}`}
              value={permission}
              onChange={(value) => value && onChange({ ...rules, [tool]: value })}
            />
            <IconButton icon="trash" label={`Remove the rule for ${tool}`} onClick={() => remove(tool)} />
          </li>
        ))}
      </ul>
      <NewRule rules={rules} onChange={onChange} />
    </div>
  );
}
