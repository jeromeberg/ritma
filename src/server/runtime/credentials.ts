import { existsSync, readFileSync } from "node:fs";
import type { Credential, CredentialStore } from "@earendil-works/pi-ai";
import { writeWhole } from "../config/writeWhole.ts";

type StoredCredentials = Record<string, Credential>;
type CredentialSource = { apiKey(providerId: string): string | undefined; usesSignIn(providerId: string): boolean };

function readCredentials(path: string): StoredCredentials {
  return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as StoredCredentials) : {};
}

function writeCredentials(path: string, credentials: StoredCredentials) {
  writeWhole(path, JSON.stringify(credentials), 0o600);
}

export function createCredentialStore(path: string, source: CredentialSource): CredentialStore {
  let writes: Promise<unknown> = Promise.resolve();

  const read = (providerId: string): Credential | undefined => {
    if (source.usesSignIn(providerId)) return readCredentials(path)[providerId];
    const key = source.apiKey(providerId);
    return key === undefined ? undefined : { type: "api_key", key };
  };

  const update = (providerId: string, credential: Credential | undefined) => {
    const { [providerId]: _previous, ...others } = readCredentials(path);
    writeCredentials(path, credential ? { ...others, [providerId]: credential } : others);
  };

  const serialize = <T>(work: () => Promise<T>): Promise<T> => {
    const result = writes.then(work);
    writes = result.catch(() => undefined);
    return result;
  };

  return {
    read: async (providerId) => read(providerId),
    list: async () => Object.entries(readCredentials(path)).map(([providerId, { type }]) => ({ providerId, type })),
    modify: (providerId, change) =>
      serialize(async () => {
        const next = await change(read(providerId));
        if (next) update(providerId, next);
        return next ?? read(providerId);
      }),
    delete: (providerId) => serialize(async () => update(providerId, undefined)),
  };
}
