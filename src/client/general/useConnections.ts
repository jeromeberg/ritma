import { useEffect, useState } from "react";
import type { Connections } from "../../shared/types.ts";
import { api } from "../api.ts";
import { useAction } from "../useAction.ts";

export type OnConnections = (connections: Connections) => void;

export function useConnections() {
  const [connections, setConnections] = useState<Connections>();
  const { error, run } = useAction();
  useEffect(() => void run(async () => setConnections(await api.connections())), []);
  return { connections, setConnections, error };
}
