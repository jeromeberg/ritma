import { errorText } from "../../shared/errorText.ts";
import { UserError } from "../errors.ts";

export type TextEdit = { old_text: string; new_text: string };

export function replaceOnce(content: string, oldText: string, newText: string): string {
  const first = content.indexOf(oldText);
  if (first === -1) throw new UserError("old_text was not found in the file");
  if (content.indexOf(oldText, first + 1) !== -1)
    throw new UserError("old_text occurs more than once; include more surrounding text");
  return content.slice(0, first) + newText + content.slice(first + oldText.length);
}

export function appendText(current: string, added: string): string {
  return current && !current.endsWith("\n") ? `${current}\n${added}` : current + added;
}

export function applyEdit(current: string, { old_text, new_text }: TextEdit): string {
  return old_text ? replaceOnce(current, old_text, new_text) : appendText(current, new_text);
}

const CONTEXT_LINES = 3;

const linesOf = (text: string) => (text ? text.replace(/\n$/, "").split("\n") : []);

function countShared(before: string[], after: string[]): number {
  const limit = Math.min(before.length, after.length);
  let count = 0;
  while (count < limit && before[count] === after[count]) count += 1;
  return count;
}

function describeChange(file: string, current: string, next: string): string {
  const [before, after] = [linesOf(current), linesOf(next)];
  const start = countShared(before, after);
  const shared = countShared(before.slice(start).reverse(), after.slice(start).reverse());
  const [beforeEnd, afterEnd] = [before.length - shared, after.length - shared];
  return [
    `--- ${file}`,
    `+++ ${file}`,
    ...before.slice(Math.max(0, start - CONTEXT_LINES), start).map((line) => ` ${line}`),
    ...before.slice(start, beforeEnd).map((line) => `-${line}`),
    ...after.slice(start, afterEnd).map((line) => `+${line}`),
    ...before.slice(beforeEnd, beforeEnd + CONTEXT_LINES).map((line) => ` ${line}`),
  ].join("\n");
}

export function describeEdit(file: string, readCurrent: () => string, edit: TextEdit): string {
  try {
    const current = readCurrent();
    return describeChange(file, current, applyEdit(current, edit));
  } catch (error) {
    return `This change cannot be applied: ${errorText(error)}`;
  }
}
