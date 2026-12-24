import { type FormEvent, useState } from "react";
import type { AgentSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { InlineError } from "../ui/Notes.tsx";
import { Button } from "../ui/Button.tsx";
import { Input } from "../ui/Field.tsx";
import { useAction } from "../useAction.ts";
import type { Enlarging } from "./EnlargeButton.tsx";
import { LiveView } from "./LiveView.tsx";

function AddressBar({ agentId }: { agentId: string }) {
  const [address, setAddress] = useState("");
  const { busy, error, run } = useAction();
  const open = (event: FormEvent) => {
    event.preventDefault();
    void run(() => api.browserOpen(agentId, /^https?:/.test(address) ? address : `https://${address}`));
  };
  return (
    <form onSubmit={open} className="flex flex-wrap gap-2">
      <Input aria-label="Address" placeholder="Open an address" value={address} onChange={(event) => setAddress(event.target.value)} className="min-w-0 flex-1" />
      <Button type="submit" disabled={busy || !address}>Open</Button>
      <InlineError>{error}</InlineError>
    </form>
  );
}

type Props = Enlarging & { agent: AgentSummary };

export function BrowserTab({ agent, ...enlarging }: Props) {
  return (
    <LiveView
      kind="browser" agentId={agent.id} state={agent.browser} {...enlarging}
      controlNote="You are in control and the agent waits. What you type is not logged and is hidden from the agent."
      extraControls={<AddressBar agentId={agent.id} />}
      footer={(url) => <p className="truncate text-xs text-muted" title={url}>{url || "No page is open"}</p>}
    />
  );
}
