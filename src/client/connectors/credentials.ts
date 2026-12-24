import { keyName } from "../../shared/mcpServers.ts";

export type Credential = { key: string; target: string; variable: string | undefined; value: string };

export const newCredential = (target = "", variable?: string): Credential => ({
  key: crypto.getRandomValues(new Uint32Array(1)).join(),
  target,
  variable,
  value: "",
});

export function assignVariables(credentials: Credential[], connectorId: string): (Credential & { variable: string })[] {
  const assigned = credentials.map((credential) => ({
    ...credential,
    target: credential.target.trim(),
    variable: credential.variable ?? keyName("connector", connectorId, credential.target.trim()),
  }));
  const names = [assigned.map(({ target }) => target), assigned.map(({ variable }) => variable)];
  if (names.some((list) => new Set(list).size !== list.length)) throw new Error("Two credentials have the same name");
  return assigned;
}
