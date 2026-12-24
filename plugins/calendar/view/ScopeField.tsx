import type { Scope } from "../shared/protocol.ts";

export function ScopeField({ scope, onChange }: { scope: Scope; onChange: (scope: Scope) => void }) {
  return (
    <label>
      This event repeats. Change
      <select value={scope} onChange={(event) => onChange(event.target.value as Scope)}>
        <option value="this">Only this date</option>
        <option value="all">All dates</option>
      </select>
    </label>
  );
}
