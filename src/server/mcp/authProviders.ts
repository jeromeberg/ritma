import type { OAuthClientProvider, OAuthDiscoveryState } from "@modelcontextprotocol/sdk/client/auth.js";
import type {
  OAuthClientInformationMixed,
  OAuthClientMetadata,
  OAuthTokens,
} from "@modelcontextprotocol/sdk/shared/auth.js";
import { APP_NAME } from "../../shared/app.ts";
import type { ServerOwner, SignInStore } from "./signInStore.ts";

export class SignInNeeded extends Error {}

const clientMetadata = (redirectUrls: string[]): OAuthClientMetadata => ({
  client_name: APP_NAME,
  redirect_uris: redirectUrls,
  grant_types: ["authorization_code", "refresh_token"],
  response_types: ["code"],
  token_endpoint_auth_method: "none",
});

const needSignIn = (): never => {
  throw new SignInNeeded("Sign in to use this connector");
};

export function savedSignInProvider(store: SignInStore, owner: ServerOwner, url: string): OAuthClientProvider {
  const cannotRefresh = (): never => {
    if (store.get(owner, url)?.tokens.refresh_token)
      throw new Error("The sign-in service could not renew the access. Try again later");
    return needSignIn();
  };
  return {
    redirectUrl: "http://localhost/",
    clientMetadata: clientMetadata([]),
    clientInformation: () => store.get(owner, url)?.client ?? needSignIn(),
    tokens: () => store.get(owner, url)?.tokens,
    saveTokens: (tokens) => store.updateTokens(owner, url, tokens),
    invalidateCredentials: needSignIn,
    redirectToAuthorization: needSignIn,
    saveCodeVerifier: cannotRefresh,
    codeVerifier: needSignIn,
  };
}

export type InteractiveProvider = OAuthClientProvider & {
  authorizationUrl(): URL | undefined;
  issuer(): string | undefined;
  result(): { client: OAuthClientInformationMixed; tokens: OAuthTokens } | undefined;
};

export function interactiveProvider(redirectUrl: string, state: string): InteractiveProvider {
  let client: OAuthClientInformationMixed | undefined;
  let tokens: OAuthTokens | undefined;
  let verifier = "";
  let address: URL | undefined;
  let discovery: OAuthDiscoveryState | undefined;
  return {
    redirectUrl,
    clientMetadata: clientMetadata([redirectUrl]),
    state: () => state,
    clientInformation: () => client,
    saveClientInformation: (information) => void (client = information),
    tokens: () => undefined,
    saveTokens: (received) => void (tokens = received),
    redirectToAuthorization: (url) => void (address = url),
    saveCodeVerifier: (value) => void (verifier = value),
    codeVerifier: () => verifier,
    saveDiscoveryState: (found) => void (discovery = found),
    discoveryState: () => discovery,
    authorizationUrl: () => address,
    issuer: () => discovery?.authorizationServerMetadata?.issuer,
    result: () => (client && tokens ? { client, tokens } : undefined),
  };
}
