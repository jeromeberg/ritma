import type { AgentSummary } from "../../shared/types.ts";
import { AllowEverything } from "./AllowEverything.tsx";
import { ComputerSection } from "./ComputerSection.tsx";
import { PermissionRules } from "./PermissionRules.tsx";
import { Section } from "./Section.tsx";
import { SettingsForm } from "./SettingsForm.tsx";
import { ShellRuleOffer } from "./ShellRuleOffer.tsx";
import { ToolSwitches } from "./ToolSwitches.tsx";

function ToolSettings({ agentId }: { agentId: string }) {
  return (
    <Section title="Tools" lead="What the agent can use.">
      <SettingsForm agentId={agentId}>
        {(fields) => (
          <>
            <ToolSwitches {...fields} />
            <ShellRuleOffer {...fields} />
            <div className="grid gap-3 pt-4">
              <div>
                <h2 className="text-base">Permission rules</h2>
                <p className="mt-0.5 max-w-prose text-muted">
                  Without a rule, reading and work in the agent's own container are allowed, and anything that can
                  change something outside asks you. The most specific rule wins. Changes to settings and routines
                  always ask.
                </p>
              </div>
              <AllowEverything agentId={agentId} {...fields} />
              <PermissionRules
                rules={fields.draft.permissions}
                onChange={(permissions) => fields.change({ permissions })}
              />
            </div>
          </>
        )}
      </SettingsForm>
    </Section>
  );
}

export function ToolsSection({ agent }: { agent: AgentSummary }) {
  return (
    <>
      <ToolSettings agentId={agent.id} />
      <ComputerSection key={agent.id} agent={agent} />
    </>
  );
}
