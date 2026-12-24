import { randomBytes } from "node:crypto";
import { auth, extractWWWAuthenticateParams } from "@modelcontextprotocol/sdk/client/auth.js";
import { UserError } from "../errors.ts";
import { type InteractiveProvider, interactiveProvider } from "./authProviders.ts";
import { limitedFetch } from "./limitedFetch.ts";
import type { ServerOwner, SignInStore } from "./signInStore.ts";
import { createTrafficLimit } from "./trafficLimit.ts";

export const CALLBACK_PATH = "/api/mcp/callback";
const SIGN_IN_LIMIT_MS = 10 * 60 * 1000;
const PROBE_LIMIT_MS = 15_000;

const limitedSignInFetch = () => limitedFetch(fetch, createTrafficLimit());

type PendingSignIn = { owner: ServerOwner; url: string; provider: InteractiveProvider; expires: number };
export type SignInAnswer = { state: string; code?: string; iss?: string };

type SignIns = {
  start(owner: ServerOwner, url: string, origin: string): Promise<string>;
  finish(answer: SignInAnswer): Promise<ServerOwner>;
  forget(owner: ServerOwner): void;
};

async function readChallenge(url: string) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    signal: AbortSignal.timeout(PROBE_LIMIT_MS),
  });
  await response.body?.cancel();
  const { resourceMetadataUrl, scope } = extractWWWAuthenticateParams(response);
  return { resourceMetadataUrl, scope };
}

function webAddress(url: URL | undefined): string {
  if (url?.protocol !== "https:" && url?.protocol !== "http:")
    throw new Error("The server gave no valid sign-in address");
  return url.href;
}

export function createSignIns(store: SignInStore): SignIns {
  const pending = new Map<string, PendingSignIn>();

  const forget = ({ owner, id }: ServerOwner) => {
    for (const [state, signIn] of pending)
      if (signIn.owner.owner === owner && signIn.owner.id === id) pending.delete(state);
  };

  const take = (state: string): PendingSignIn => {
    const signIn = pending.get(state);
    pending.delete(state);
    if (!signIn || signIn.expires < Date.now()) throw new UserError("This sign-in is not known or has expired");
    return signIn;
  };

  return {
    forget,
    async start(owner, url, origin) {
      forget(owner);
      const state = randomBytes(32).toString("base64url");
      const provider = interactiveProvider(`${origin}${CALLBACK_PATH}`, state);
      await auth(provider, { serverUrl: url, fetchFn: limitedSignInFetch(), ...(await readChallenge(url)) });
      const address = webAddress(provider.authorizationUrl());
      pending.set(state, { owner, url, provider, expires: Date.now() + SIGN_IN_LIMIT_MS });
      return address;
    },
    async finish({ state, code, iss }) {
      const { owner, url, provider } = take(state);
      if (!code) throw new UserError("The sign-in was refused");
      if (iss !== undefined && provider.issuer() !== undefined && iss !== provider.issuer())
        throw new UserError("The answer came from another sign-in service");
      await auth(provider, { serverUrl: url, authorizationCode: code, fetchFn: limitedSignInFetch() });
      const result = provider.result();
      if (!result) throw new UserError("The sign-in service returned no token");
      store.save(owner, { url, ...result });
      return owner;
    },
  };
}
