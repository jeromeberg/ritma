import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { errorText } from "../../shared/errorText.ts";
import { APP_NAME } from "../../shared/app.ts";
import type { SignInState } from "../../shared/types.ts";
import type { ProviderCatalog } from "./providers.ts";
import type { SignIn } from "./types.ts";

const PROVIDER = "openai";
const ATTEMPT_LIMIT_MS = 10 * 60 * 1000;

function readDeviceId(path: string): string {
  if (!existsSync(path)) writeFileSync(path, randomUUID(), { mode: 0o600 });
  return readFileSync(path, "utf8").trim();
}

export async function createSignIn(
  catalog: ProviderCatalog,
  deviceIdPath: string,
  onChange: () => void,
): Promise<SignIn> {
  let signedIn = await catalog.isSignedIn();
  let attempt: { url: string | null; paste: PromiseWithResolvers<string> } | undefined;
  let error: string | null = null;

  const state = (): SignInState => {
    if (!catalog.usesChatGPT()) return { status: "not_used", url: null, error: null };
    if (attempt) return { status: "waiting", url: attempt.url, error };
    return { status: signedIn ? "signed_in" : "signed_out", url: null, error };
  };

  const run = async (current: NonNullable<typeof attempt>) => {
    await catalog.models.login(
      PROVIDER,
      "oauth",
      {
        signal: AbortSignal.timeout(ATTEMPT_LIMIT_MS),
        prompt: () => current.paste.promise,
        notify: (event) => {
          if (event.type === "auth_url") current.url = event.url;
          onChange();
        },
      },
      { getDeviceId: () => readDeviceId(deviceIdPath), agentName: APP_NAME },
    );
    signedIn = true;
  };

  return {
    state,
    start() {
      if (attempt) return;
      const current = { url: null, paste: Promise.withResolvers<string>() };
      attempt = current;
      error = null;
      run(current)
        .catch((failure) => {
          error = errorText(failure);
        })
        .finally(() => {
          attempt = undefined;
          onChange();
        });
    },
    finish: (callbackUrl) => attempt?.paste.resolve(callbackUrl),
    async signOut() {
      await catalog.models.logout(PROVIDER);
      signedIn = false;
      onChange();
    },
  };
}
