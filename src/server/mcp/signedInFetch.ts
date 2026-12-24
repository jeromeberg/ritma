import { auth, extractWWWAuthenticateParams } from "@modelcontextprotocol/sdk/client/auth.js";
import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { savedSignInProvider, SignInNeeded } from "./authProviders.ts";
import { HTTP_UNAUTHORIZED } from "./failure.ts";
import { limitedFetch } from "./limitedFetch.ts";
import type { ServerOwner, SignInStore } from "./signInStore.ts";
import { createTrafficLimit } from "./trafficLimit.ts";

const REFRESH_REQUEST_LIMIT_MS = 15_000;

const fetchInTime = (): FetchLike =>
  limitedFetch(
    (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(REFRESH_REQUEST_LIMIT_MS) }),
    createTrafficLimit(),
  );

function withToken(init: RequestInit | undefined, token: string | undefined): RequestInit {
  const headers = new Headers(init?.headers);
  if (token !== undefined) headers.set("authorization", `Bearer ${token}`);
  return { ...init, headers };
}

export function signedInFetch(store: SignInStore, owner: ServerOwner, serverUrl: string): FetchLike {
  const savedToken = () => store.get(owner, serverUrl)?.tokens.access_token;

  const refresh = async (refused: Response) => {
    const { resourceMetadataUrl, scope } = extractWWWAuthenticateParams(refused);
    await auth(savedSignInProvider(store, owner, serverUrl), {
      serverUrl,
      resourceMetadataUrl,
      scope,
      fetchFn: fetchInTime(),
    });
  };

  const hasNewToken = async (refused: Response, usedToken: string | undefined): Promise<boolean> => {
    if (usedToken === undefined) return false;
    try {
      if (savedToken() === usedToken) await store.refreshOnce(owner, () => refresh(refused));
    } catch (error) {
      if (!(error instanceof SignInNeeded)) throw error;
    }
    return savedToken() !== undefined && savedToken() !== usedToken;
  };

  return async (url, init) => {
    const usedToken = savedToken();
    const response = await fetch(url, withToken(init, usedToken));
    if (response.status !== HTTP_UNAUTHORIZED || !(await hasNewToken(response, usedToken))) return response;
    await response.body?.cancel();
    return fetch(url, withToken(init, savedToken()));
  };
}
