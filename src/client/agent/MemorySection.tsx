import { useState } from "react";
import type { AgentSummary } from "../../shared/types.ts";
import { api } from "../api.ts";
import { FileEditor } from "../FileEditor.tsx";
import { confirmLeaving } from "../unsavedChanges.ts";
import { Button } from "../ui/Button.tsx";
import { Gauge } from "../ui/Gauge.tsx";
import { MemoryList } from "./MemoryList.tsx";
import { Section } from "./Section.tsx";

export function MemorySection({ agent, limit }: { agent: AgentSummary; limit: number }) {
  const [asText, setAsText] = useState(false);
  const { id, memoryCharacters: used } = agent;
  return (
    <Section
      title="Memory" lead={`What ${agent.name} knows in every conversation. There is no other, hidden memory.`}
      action={<Button icon={asText ? "threads" : "edit"} aria-pressed={asText} onClick={() => confirmLeaving() && setAsText(!asText)}>{asText ? "Show as a list" : "Edit as text"}</Button>}
    >
      <Gauge label="Memory used" used={used} limit={limit} text={`${used.toLocaleString()} of ${limit.toLocaleString()} characters used`} />
      {asText ? (
        <FileEditor label="Memory" isProse placeholder="- One fact per line" load={async () => (await api.files(id))["memory.md"]} save={(base, text) => api.saveFile(id, "memory.md", base, text)} />
      ) : (
        <MemoryList agentId={id} revision={used} />
      )}
    </Section>
  );
}
