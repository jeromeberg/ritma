import type { PluginDraftSummary } from "../../shared/plugins.ts";
import type { AgentSummary } from "../../shared/types.ts";
import { formatTime } from "../format.ts";
import { buttonClass } from "../ui/Button.tsx";
import { pluginDraftLink } from "../useLocation.ts";

export function DraftNotice({
  draft: { id, name, isUpdate, submittedAt },
  agent,
}: {
  draft: PluginDraftSummary;
  agent: AgentSummary | undefined;
}) {
  return (
    <section className="grid min-w-0 gap-3">
      <div>
        <p className="font-medium wrap-anywhere">
          {agent?.name ?? "An agent"} {isUpdate ? `changed the plugin ${name}` : `built the plugin ${name}`}
        </p>
        <p className="text-muted">Nothing is installed until you agree. Sent {formatTime(submittedAt)}.</p>
      </div>
      <a
        href={pluginDraftLink(id)}
        aria-label={`Review ${name}`}
        className={`${buttonClass("primary")} justify-self-start`}
      >
        Review
      </a>
    </section>
  );
}
