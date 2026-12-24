import type { Permission } from "../../shared/agents.ts";
import type { McpTool } from "../../shared/types.ts";
import type { Choice } from "./ServerChoice.tsx";
import { PermissionChoice } from "./PermissionChoice.tsx";

type Props = {
  choice: Pick<Choice, "kind" | "id" | "name">;
  tools: McpTool[];
  permissions: Record<string, Permission>;
  disabled: boolean;
  onChange: (pattern: string, permission: Permission | undefined) => void;
};

export function ServerTools({ choice: { kind, id, name: serverName }, tools, permissions, disabled, onChange }: Props) {
  if (tools.length === 0) return null;
  const all = `mcp__${id}__*`;
  return (
    <details className="group">
      <summary className="font-medium text-tone">
        {tools.length === 1 ? "1 tool" : `${tools.length} tools`}
        <span className="font-normal text-muted"> and what each may do</span>
      </summary>
      <ul className="mt-2 divide-y divide-line">
        <li className="flex items-center justify-between gap-3 py-2">
          <span className="font-medium">All tools of {serverName}</span>
          <PermissionChoice
            label={`Permission for all tools of ${serverName}`}
            fallback="Default"
            value={permissions[all]}
            disabled={disabled}
            onChange={(value) => onChange(all, value)}
          />
        </li>
        {tools.map(({ name, title, description, readOnly }) => (
          <li key={name} className="flex items-start justify-between gap-3 py-2">
            <div className="min-w-0 flex-1">
              <p className="font-medium wrap-anywhere">{title || name}</p>
              <p className="line-clamp-2 text-muted" title={description}>
                {description}
              </p>
              {readOnly && <p className="text-xs text-muted">The {kind} says it only reads.</p>}
            </div>
            <PermissionChoice
              label={`Permission for ${title || name}`}
              fallback="Same as above"
              value={permissions[name]}
              disabled={disabled}
              onChange={(value) => onChange(name, value)}
            />
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted">By default, the tools of a {kind} ask you every time.</p>
    </details>
  );
}
