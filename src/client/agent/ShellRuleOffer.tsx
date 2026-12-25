import { Button } from "../ui/Button.tsx";
import { allowsEverything } from "./everythingRules.ts";
import type { SettingsFields } from "./SettingsForm.tsx";

export function ShellRuleOffer({ draft: { computer, tools, permissions }, change }: SettingsFields) {
  if (!computer || !tools.includes("shell") || "shell" in permissions || allowsEverything(permissions)) return null;
  return (
    <aside className="my-3 grid justify-items-start gap-2 rounded-xl bg-attention-soft p-3">
      <p>
        The computer has internet, so the shell asks you before each command. You can add a rule that allows them all.
      </p>
      <p className="text-attention">
        Risk: an agent that is misled, for example by a web page, could then send its files to anyone without asking
        you.
      </p>
      <Button onClick={() => change({ permissions: { ...permissions, shell: "allow" } })}>
        Add the rule shell: allow
      </Button>
    </aside>
  );
}
