import { isRecord } from "../shared/isRecord.ts";

type Fields = Record<string, unknown>;

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function changedFields<T extends object>(before: T, after: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(after).filter(([name, value]) => !isSame((before as Fields)[name], value)),
  ) as Partial<T>;
}

function mergeFields(before: Fields, edited: Fields, latest: Fields): Fields {
  const merged = { ...latest };
  for (const name of new Set([...Object.keys(before), ...Object.keys(edited)])) {
    if (isSame(before[name], edited[name])) continue;
    if (!(name in edited)) delete merged[name];
    else
      merged[name] = [before[name], edited[name], latest[name]].every(isRecord)
        ? mergeFields(before[name] as Fields, edited[name] as Fields, latest[name] as Fields)
        : edited[name];
  }
  return merged;
}

export const mergeEdits = <T extends object>(before: T, edited: T, latest: T): T =>
  mergeFields(before as Fields, edited as Fields, latest as Fields) as T;
