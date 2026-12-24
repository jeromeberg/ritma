import type { AgentSummary } from "../../shared/types.ts";
import { Gauge } from "../ui/Gauge.tsx";
import { MemoryList } from "./MemoryList.tsx";
import { Section } from "./Section.tsx";

export function MemorySection({ agent, limit }: { agent: AgentSummary; limit: number }) {
  const { id, memoryCharacters: used } = agent;
  return (
    <Section title="Memory" lead={`What ${agent.name} knows in every conversation. There is no other, hidden memory.`}>
      <Gauge
        label="Memory used"
        used={used}
        limit={limit}
        text={`${used.toLocaleString()} of ${limit.toLocaleString()} characters used`}
      />
      <MemoryList agentId={id} revision={used} />
    </Section>
  );
}
