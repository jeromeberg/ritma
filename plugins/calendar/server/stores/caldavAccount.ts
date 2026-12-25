import {
  createAccount,
  type DAVAccount,
  type DAVCalendar,
  type DAVCalendarObject,
  fetchCalendars,
  getBasicAuthHeaders,
} from "tsdav";
import { createMemory } from "../../../common/server/memory.ts";
import type { AccountKind } from "../../shared/protocol.ts";

export type Account = { id: string; kind: AccountKind; user: string; server: string; password: string };
export type RemoteCalendar = { url: string; name: string; color?: string };
export type Connection = ReturnType<typeof openConnection>;

export const ICLOUD = "https://caldav.icloud.com";
const ICLOUD_HOSTS = ".icloud.com";
const TIMEOUT_MS = 20_000;
const MAX_REMEMBERED_FILES = 5_000;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;

export function checkServer({ kind, server }: Account): void {
  const url = URL.canParse(server) ? new URL(server) : undefined;
  if (kind === "caldav" && url?.protocol !== "https:" && url?.hostname !== "localhost")
    throw new Error("Enter the address of the CalDAV server. It begins with https://");
}

function isOwnServer({ kind, server }: Account, target: URL): boolean {
  const home = new URL(server);
  return kind === "icloud"
    ? target.protocol === "https:" && `.${target.hostname}`.endsWith(ICLOUD_HOSTS)
    : target.origin === home.origin;
}

function refusal({ kind, server, user }: Account): Error {
  const advice =
    kind === "icloud"
      ? "Use an app-specific password, not your normal password."
      : "Check the user name and the password.";
  return new Error(`${new URL(server).hostname} refused the sign-in for ${user}. ${advice}`);
}

export function openConnection(account: Account) {
  const { server, user, password } = account;
  const headers = getBasicAuthHeaders({ username: user, password }) as Record<string, string>;
  let signingIn: Promise<DAVAccount> | undefined;

  const send: typeof fetch = async (input, init) => {
    const target = new URL(input instanceof Request ? input.url : input);
    if (!isOwnServer(account, target))
      throw new Error(
        `${new URL(server).hostname} sent this plugin to another server (${target.hostname}). It was stopped to protect your password.`,
      );
    const response = await fetch(target, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) }).catch(() => {
      throw new Error(`${target.hostname} cannot be reached.`);
    });
    if (response.status === UNAUTHORIZED) throw refusal(account);
    return response;
  };
  const sendToSignIn: typeof fetch = async (input, init) => {
    const response = await send(input, init);
    if (response.status === FORBIDDEN) throw refusal(account);
    return response;
  };
  const options = { headers, fetch: send };
  const signIn = (): Promise<DAVAccount> => {
    signingIn ??= createAccount({
      account: { accountType: "caldav", serverUrl: server, credentials: { username: user, password } },
      headers,
      fetch: sendToSignIn,
    }).catch((error) => {
      signingIn = undefined;
      throw error;
    });
    return signingIn;
  };
  return {
    options,
    remembered: createMemory<DAVCalendarObject>(MAX_REMEMBERED_FILES),
    calendars: async (): Promise<RemoteCalendar[]> => {
      const found = await fetchCalendars({ account: await signIn(), ...options });
      return found.filter(({ components }) => components?.includes("VEVENT")).map(describe);
    },
  };
}

const describe = ({ url, displayName, calendarColor }: DAVCalendar): RemoteCalendar => ({
  url,
  name: typeof displayName === "string" && displayName ? displayName : "Calendar",
  ...(/^#[0-9a-f]{6}/i.test(calendarColor ?? "") ? { color: calendarColor!.slice(0, 7).toLowerCase() } : {}),
});
