import { api } from "../api.ts";
import { ErrorNote } from "../ui/Notes.tsx";
import { Switch } from "../ui/Switch.tsx";
import { useLoaded } from "../useLoaded.ts";
import { allowEverything, allowsEverything, stopAllowingEverything } from "./everythingRules.ts";
import type { SettingsFields } from "./SettingsForm.tsx";

const LABEL = "Allow everything";

export function AllowEverything({ agentId, draft: { permissions }, change }: SettingsFields & { agentId: string }) {
  const { data: tools, error } = useLoaded(() => api.serverTools(agentId), agentId);
  const isOn = allowsEverything(permissions);
  const toggle = (turnOn: boolean) => {
    const serverTools = Object.values(tools ?? {}).flatMap((list) => list.map(({ name }) => name));
    change({ permissions: turnOn ? allowEverything(permissions, serverTools) : stopAllowingEverything(permissions) });
  };
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-4">
        <span>
          <span className="block font-medium">{LABEL}</span>
          <span className="text-muted">
            Tools without a rule of their own run without asking. Plugin and connector tools that delete, remove or send
            something, judged by their name, get a rule that asks.
          </span>
        </span>
        <Switch label={LABEL} checked={isOn} disabled={!isOn && !tools} onChange={toggle} />
      </div>
      {isOn && (
        <p className="text-attention">
          Risk: the shell and the browser can still delete or send things. An agent that is misled, for example by a web
          page, could do so without asking you.
        </p>
      )}
      <ErrorNote>{error}</ErrorNote>
    </div>
  );
}
