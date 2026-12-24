import { LoadingNote } from "../ui/Notes.tsx";
import { ConnectionCard } from "./ConnectionCard.tsx";
import { useConnections } from "./useConnections.ts";

export function SearchSettings() {
  const { connections, setConnections, error } = useConnections();
  if (!connections) return <LoadingNote error={error} />;
  return (
    <ConnectionCard
      connection={connections.tavily}
      title="Tavily"
      hint="Searches the web for agents that have the web search tool."
      onChange={setConnections}
    />
  );
}
