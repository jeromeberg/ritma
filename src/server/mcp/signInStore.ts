import { existsSync, readFileSync } from "node:fs";
import type { OAuthClientInformationMixed, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { writeWhole } from "../config/writeWhole.ts";

type SavedSignIn = { url: string; client: OAuthClientInformationMixed; tokens: OAuthTokens };
export type ServerOwner = { owner: string; id: string };

export type SignInStore = {
  get(owner: ServerOwner, url: string): SavedSignIn | undefined;
  save(owner: ServerOwner, signIn: SavedSignIn): void;
  updateTokens(owner: ServerOwner, url: string, tokens: OAuthTokens): void;
  refreshOnce(owner: ServerOwner, refresh: () => Promise<void>): Promise<void>;
  remove(owner: ServerOwner): void;
  ownersOf(id: string): string[];
  serversOf(owner: string): string[];
  secretsOf(owner: ServerOwner): string[];
};

const PRIVATE_MODE = 0o600;

export const keyOf = ({ owner, id }: ServerOwner) => `${owner}/${id}`;

const readSaved = (path: string) =>
  new Map<string, SavedSignIn>(existsSync(path) ? Object.entries(JSON.parse(readFileSync(path, "utf8"))) : []);
const writeSaved = (path: string, saved: Map<string, SavedSignIn>) =>
  writeWhole(path, JSON.stringify(Object.fromEntries(saved)), PRIVATE_MODE);

export function openSignInStore(path: string): SignInStore {
  const saved = readSaved(path);
  const refreshing = new Map<string, Promise<void>>();
  const write = () => writeSaved(path, saved);
  const get = (owner: ServerOwner, url: string) => {
    const signIn = saved.get(keyOf(owner));
    return signIn?.url === url ? signIn : undefined;
  };
  const save = (owner: ServerOwner, signIn: SavedSignIn) => {
    saved.set(keyOf(owner), signIn);
    write();
  };
  return {
    get,
    save,
    updateTokens(owner, url, tokens) {
      const signIn = get(owner, url);
      if (signIn) save(owner, { ...signIn, tokens });
    },
    refreshOnce(owner, refresh) {
      const key = keyOf(owner);
      const current = refreshing.get(key) ?? refresh().finally(() => refreshing.delete(key));
      refreshing.set(key, current);
      return current;
    },
    remove(owner) {
      if (saved.delete(keyOf(owner))) write();
    },
    ownersOf: (id) =>
      [...saved.keys()].filter((key) => key.endsWith(`/${id}`)).map((key) => key.slice(0, -id.length - 1)),
    serversOf: (owner) =>
      [...saved.keys()].filter((key) => key.startsWith(`${owner}/`)).map((key) => key.slice(owner.length + 1)),
    secretsOf(owner) {
      const { client, tokens } = saved.get(keyOf(owner)) ?? {};
      return [client?.client_secret, tokens?.access_token, tokens?.refresh_token, tokens?.id_token].filter(
        (value) => value !== undefined,
      );
    },
  };
}
