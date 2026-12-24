export type EventRef = { calendar: string; name: string; key: string | null };

const ID = /^([a-f0-9]{8})\/([^#]+)(?:#(\d{8}(?:T\d{6}Z?)?))?$/;

export const writeEventId = ({ calendar, name, key }: EventRef) =>
  `${calendar}/${encodeURIComponent(name)}${key ? `#${key}` : ""}`;

export function parseEventId(id: string): EventRef {
  const [, calendar, name, key] = ID.exec(id.trim()) ?? [];
  if (!calendar || !name) throw new Error("This is not the id of an event. Take it from the list of events.");
  return { calendar, name: decodeURIComponent(name), key: key ?? null };
}
