import { useState } from "react";
import { MAX_SEARCH_LENGTH } from "../../shared/search.ts";
import type { AppState } from "../../shared/types.ts";
import { FinderDialog } from "../ui/FinderDialog.tsx";
import { go } from "../useLocation.ts";
import { ResultRow } from "./ResultRow.tsx";
import { findAgents, findThreads, type Result, toMessageResult } from "./results.ts";
import { useServerSearch } from "./useServerSearch.ts";

type Props = { state: AppState; onClose: () => void };

export function SearchDialog({ state, onClose }: Props) {
  const [query, setQuery] = useState("");
  const { threads, messages, error, isWaiting } = useServerSearch(query);
  const agentOf = ({ agentId }: Result) => state.agents.find(({ id }) => id === agentId);
  const open = ({ link }: Result) => {
    onClose();
    go(link);
  };
  return (
    <FinderDialog
      label="Search"
      placeholder="Search agents, threads and messages"
      maxLength={MAX_SEARCH_LENGTH}
      query={query}
      onQuery={setQuery}
      groups={[
        { title: "Agents", items: findAgents(state, query) },
        { title: "Threads", items: findThreads(state, query, threads) },
        { title: "Messages", items: messages.map(toMessageResult) },
      ]}
      isWaiting={isWaiting}
      error={error}
      canEnter={({ type }) => !(isWaiting && type === "message")}
      colorOf={(result) => agentOf(result)?.color}
      onChoose={open}
      onClose={onClose}
    >
      {(result) => <ResultRow result={result} agent={agentOf(result)} />}
    </FinderDialog>
  );
}
