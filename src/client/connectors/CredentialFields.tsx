import type { SecretState } from "../../shared/types.ts";
import { Button, IconButton } from "../ui/Button.tsx";
import { Input } from "../ui/Field.tsx";
import { type Credential, newCredential } from "./credentials.ts";

type Props = {
  isRemote: boolean;
  credentials: Credential[];
  secrets: SecretState[];
  onChange: (credentials: Credential[]) => void;
};

function placeholderFor(credential: Credential, secrets: SecretState[]): string {
  const isSaved = secrets.some(({ name, isSet }) => name === credential.variable && isSet);
  return isSaved ? "Saved. Type to replace it" : "Value";
}

export function CredentialFields({ isRemote, credentials, secrets, onChange }: Props) {
  const targetLabel = isRemote ? "Header" : "Variable";
  const change = (key: string, values: Partial<Credential>) =>
    onChange(credentials.map((each) => (each.key === key ? { ...each, ...values } : each)));
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 font-medium">Keys</legend>
      <p className="text-xs text-muted">
        {isRemote
          ? "Sent as headers. Write the whole value, for example Bearer abc. Leave this empty if the service asks you to sign in."
          : "Given to the program as environment variables."}{" "}
        Values are kept in secrets.env and never shown again.
      </p>
      {credentials.map((credential) => (
        <div key={credential.key} className="grid grid-cols-[1fr_1.4fr_auto] items-center gap-2">
          <Input
            required
            aria-label={targetLabel}
            placeholder={isRemote ? "Authorization" : "API_TOKEN"}
            spellCheck={false}
            autoComplete="off"
            value={credential.target}
            onChange={(event) => change(credential.key, { target: event.target.value })}
          />
          <Input
            type="password"
            aria-label={`Value of ${credential.target || "the key"}`}
            autoComplete="new-password"
            placeholder={placeholderFor(credential, secrets)}
            value={credential.value}
            onChange={(event) => change(credential.key, { value: event.target.value })}
          />
          <IconButton
            icon="trash"
            label={`Remove ${credential.target || "this key"}`}
            onClick={() => onChange(credentials.filter(({ key }) => key !== credential.key))}
          />
        </div>
      ))}
      <span>
        <Button icon="plus" onClick={() => onChange([...credentials, newCredential()])}>
          Add {isRemote ? "a header" : "a variable"}
        </Button>
      </span>
    </fieldset>
  );
}
