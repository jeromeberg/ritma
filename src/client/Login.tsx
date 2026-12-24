import { type FormEvent, useState } from "react";
import { APP_NAME } from "../shared/app.ts";
import { api } from "./api.ts";
import { Button } from "./ui/Button.tsx";
import { Field, Input } from "./ui/Field.tsx";
import { ErrorNote } from "./ui/Notes.tsx";
import { useAction } from "./useAction.ts";

export function Login({ onSignedIn }: { onSignedIn: () => void }) {
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (await run(() => api.login(password))) onSignedIn();
  };
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <form onSubmit={submit} className="grid w-full max-w-80 gap-4 rounded-2xl bg-sheet p-6 shadow-sm">
        <h1 className="text-xl tracking-tight">{APP_NAME}</h1>
        <Field label="Password">
          <Input
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <Button type="submit" variant="primary" disabled={busy || !password}>
          Sign in
        </Button>
      </form>
    </main>
  );
}
