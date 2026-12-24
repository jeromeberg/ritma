import type { Account } from "./accounts.ts";

type Failure = {
  message?: string;
  code?: string;
  authenticationFailed?: boolean;
  responseCode?: number;
  responseText?: string;
};

const NOT_REACHED = new Set(["ENOTFOUND", "EAI_AGAIN", "EDNS"]);

export const isSignInProblem = (error: unknown) => {
  const { authenticationFailed, code } = error as Failure;
  return authenticationFailed === true || code === "EAUTH";
};

export function describeProblem(
  error: unknown,
  { provider, address }: Pick<Account, "provider" | "address">,
  host: string,
): string {
  const { code, responseText, message } = error as Failure;
  if (isSignInProblem(error))
    return `${host} refused the sign-in for ${address}. ${provider === "other" ? "Check the user name and the password." : "Use an app password, not your normal password."}`;
  if (code && NOT_REACHED.has(code))
    return `${host} cannot be reached. ${provider === "other" ? "Add it with its port to hosts in the plugin.yaml of this plugin." : "Check the internet connection."}`;
  return `${host}: ${responseText || message || "The connection failed."}`;
}
