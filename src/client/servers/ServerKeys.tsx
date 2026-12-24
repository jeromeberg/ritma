import type { McpServer } from "../../shared/mcpServers.ts";
import type { SecretState } from "../../shared/types.ts";
import { SecretInput } from "../SecretInput.tsx";
import { credentialsOf } from "./serverFacts.ts";

type Props = { server: McpServer | undefined; secrets: SecretState[]; onSaved: () => void };

export function ServerKeys({ server, secrets, onSaved }: Props) {
  const keys = Object.entries(credentialsOf(server)).map(([label, name]) => ({
    label,
    name,
    isSaved: secrets.some((secret) => secret.name === name && secret.isSet),
  }));
  if (keys.length === 0) return null;
  const missing = keys.filter(({ isSaved }) => !isSaved).length;
  return (
    <details className="group" open={missing > 0}>
      <summary className="w-fit font-medium text-tone">
        {keys.length === 1 ? "1 key" : `${keys.length} keys`}
        <span className={`font-normal ${missing > 0 ? "text-attention" : "text-muted"}`}>
          {missing > 0 ? `, ${missing} missing` : ", saved"}
        </span>
      </summary>
      <ul className="mt-2 grid gap-3">
        {keys.map(({ label, name, isSaved }) => (
          <li key={label} className="grid gap-1.5">
            <span className="wrap-anywhere">{label}</span>
            <SecretInput
              name={name}
              label={`Value of ${label}`}
              placeholder={isSaved ? "Saved. Paste a new one to replace it" : "Paste the key"}
              onSaved={onSaved}
            />
          </li>
        ))}
      </ul>
    </details>
  );
}
