import { type FormEvent, type ReactNode, useState } from "react";
import type { Connection } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button } from "../ui/Button.tsx";
import { Input } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { isUsable } from "../usableConnection.ts";
import { useAction } from "../useAction.ts";
import type { OnConnections } from "./useConnections.ts";

type Props = {
  connection: Connection;
  title: string;
  hint: ReactNode;
  status?: string;
  onChange: OnConnections;
  children?: ReactNode;
};

function describe({ connected, needsKey, hasKey }: Connection): string {
  if (!connected) return "Not set up";
  if (!needsKey) return "No key needed";
  return hasKey ? "Key saved" : "Key missing";
}

function KeyForm({ connection, title, onChange }: Pick<Props, "connection" | "title" | "onChange">) {
  const [key, setKey] = useState("");
  const { busy, error, run } = useAction();
  const save = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      onChange(await api.setKey(connection.id, key));
      setKey("");
    });
  };
  const remove = () => run(async () => onChange(await api.removeConnection(connection.id)));
  return (
    <form className="grid gap-2" onSubmit={save}>
      <div className="flex flex-wrap gap-2">
        <Input
          type="password"
          autoComplete="off"
          className="min-w-0 flex-1 basis-56"
          aria-label={`${title} API key`}
          placeholder={connection.hasKey ? "Paste a new key to replace the saved one" : "Paste the API key"}
          value={key}
          onChange={(event) => setKey(event.target.value)}
        />
        <Button type="submit" disabled={busy || !key}>
          Save key
        </Button>
        {connection.connected && (
          <Button variant="danger" aria-label={`Remove ${title}`} disabled={busy} onClick={remove}>
            Remove
          </Button>
        )}
      </div>
      <ErrorNote>{error}</ErrorNote>
    </form>
  );
}

function ModelNames({ models }: { models: string[] }) {
  if (models.length === 0) return null;
  return (
    <details>
      <summary className="text-muted hover:text-ink">
        Show {models.length} {models.length === 1 ? "model" : "models"}
      </summary>
      <pre className="mt-2 max-h-52 overflow-auto rounded-lg bg-sunken p-3">{models.join("\n")}</pre>
    </details>
  );
}

export function ConnectionCard({ connection, title, hint, status, onChange, children }: Props) {
  return (
    <section aria-label={title} className="grid gap-3 py-5 first:pt-0">
      <header>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-base wrap-anywhere">{title}</h2>
          <span className={isUsable(connection) ? "text-success" : "text-muted"}>{status ?? describe(connection)}</span>
        </div>
        <p className="text-muted wrap-anywhere">{hint}</p>
      </header>
      <KeyForm connection={connection} title={title} onChange={onChange} />
      {children ?? <ModelNames models={connection.models} />}
    </section>
  );
}
