import { type Permission, PERMISSIONS } from "../../shared/agents.ts";
import { Select } from "../ui/Field.tsx";

const LABELS: Record<Permission, string> = { allow: "Allow", ask: "Ask me", deny: "Deny" };

type Props = {
  label: string;
  value: Permission | undefined;
  fallback?: string;
  disabled?: boolean;
  onChange: (value: Permission | undefined) => void;
};

export function PermissionChoice({ label, value, fallback, disabled, onChange }: Props) {
  return (
    <span className="w-36 shrink-0">
      <Select
        aria-label={label}
        className="py-1.5"
        disabled={disabled}
        value={value ?? ""}
        onChange={(event) => onChange((event.target.value || undefined) as Permission | undefined)}
      >
        {fallback && <option value="">{fallback}</option>}
        {PERMISSIONS.map((permission) => (
          <option key={permission} value={permission}>
            {LABELS[permission]}
          </option>
        ))}
      </Select>
    </span>
  );
}
