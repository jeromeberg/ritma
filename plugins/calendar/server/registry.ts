import { randomBytes } from "node:crypto";
import { openJsonFile } from "../../common/server/jsonFile.ts";
import { COLORS } from "../shared/colors.ts";
import type { CalendarEntry, CalendarSettings } from "../shared/protocol.ts";
import type { Account, RemoteCalendar } from "./stores/caldavAccount.ts";

export type Calendar = CalendarEntry & { url?: string };
type Content = { timeZone: string; accounts: Account[]; calendars: Calendar[] };
export type Registry = ReturnType<typeof openRegistry>;

export const newId = () => randomBytes(4).toString("hex");

export function openRegistry(path: string) {
  const { content, save } = openJsonFile<Content>(path, { timeZone: "UTC", accounts: [], calendars: [] });
  const nextColor = () => COLORS[content.calendars.length % COLORS.length]!;
  const calendar = (id: string): Calendar => {
    const found = content.calendars.find((each) => each.id === id);
    if (!found) throw new Error("This calendar was removed.");
    return found;
  };
  return {
    calendars: () => content.calendars,
    accounts: () => content.accounts,
    timeZone: () => content.timeZone,
    calendar,
    setTimeZone(timeZone: string) {
      if (timeZone === content.timeZone) return;
      content.timeZone = timeZone;
      save();
    },
    addCalendar({ name, color, access }: CalendarSettings): Calendar {
      const added = { id: newId(), account: null, name, color, access, isHidden: false };
      content.calendars.push(added);
      save();
      return added;
    },
    changeCalendar(id: string, change: Partial<Pick<Calendar, "name" | "color" | "access" | "isHidden">>) {
      Object.assign(calendar(id), change);
      save();
    },
    removeCalendar(id: string) {
      content.calendars = content.calendars.filter((each) => each.id !== id);
      save();
    },
    addAccount(account: Account) {
      content.accounts.push(account);
      save();
    },
    removeAccount(id: string) {
      content.accounts = content.accounts.filter((each) => each.id !== id);
      content.calendars = content.calendars.filter(({ account }) => account !== id);
      save();
    },
    updateRemote(account: string, remote: RemoteCalendar[]) {
      content.calendars = content.calendars.filter(
        (each) => each.account !== account || remote.some(({ url }) => url === each.url),
      );
      for (const { url, name, color } of remote) {
        const known = content.calendars.find((each) => each.account === account && each.url === url);
        if (known) known.name = name;
        else
          content.calendars.push({
            id: newId(),
            account,
            url,
            name,
            color: color ?? nextColor(),
            access: {},
            isHidden: false,
          });
      }
      save();
    },
  };
}
