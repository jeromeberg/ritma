import { useState } from "react";
import type { SignInState } from "../../shared/types.ts";
import { api } from "../api.ts";
import { Button, buttonClass } from "../ui/Button.tsx";
import { Field, Input } from "../ui/Field.tsx";
import { ErrorNote } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

function FinishSignIn({ url }: { url: string }) {
  const [callback, setCallback] = useState("");
  const { busy, error, run } = useAction();
  return (
    <>
      <a
        className={`${buttonClass("primary")} justify-self-start`}
        href={url}
        target="_blank"
        rel="noreferrer noopener"
      >
        Open the sign-in page
      </a>
      <Field label="Signing in on another device?" hint="Paste the address you end on.">
        <Input value={callback} onChange={(event) => setCallback(event.target.value)} />
      </Field>
      <Button
        className="justify-self-start"
        disabled={busy || !callback}
        onClick={() => run(() => api.finishChatGPT(callback))}
      >
        Finish signing in
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}

export function ChatGPTSignIn({ state }: { state: SignInState }) {
  const { busy, error, run } = useAction();
  if (state.status === "not_used") return null;
  if (state.status === "signed_in") {
    return (
      <div className="flex items-center gap-3">
        <p>ChatGPT is connected.</p>
        <Button disabled={busy} onClick={() => run(api.signOutChatGPT)}>
          Sign out
        </Button>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      {state.status === "signed_out" && (
        <Button variant="primary" className="justify-self-start" disabled={busy} onClick={() => run(api.startChatGPT)}>
          Sign in with ChatGPT
        </Button>
      )}
      {state.url && <FinishSignIn url={state.url} />}
      <ErrorNote>{error || state.error}</ErrorNote>
    </div>
  );
}
