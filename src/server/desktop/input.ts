import type { UserInput } from "../live/userInput.ts";

export type DesktopStep =
  | ["move", number, number]
  | ["down" | "up", number]
  | ["wheel", number, number]
  | ["keys", string]
  | ["text", string]
  | ["wait", number];

const BUTTONS = { none: 1, left: 1, middle: 2, right: 3 };
const KEY_NAMES: Record<string, string> = {
  enter: "Return",
  return: "Return",
  backspace: "BackSpace",
  escape: "Escape",
  esc: "Escape",
  tab: "Tab",
  delete: "Delete",
  insert: "Insert",
  home: "Home",
  end: "End",
  pageup: "Prior",
  pagedown: "Next",
  arrowleft: "Left",
  arrowright: "Right",
  arrowup: "Up",
  arrowdown: "Down",
  left: "Left",
  right: "Right",
  up: "Up",
  down: "Down",
  space: "space",
  " ": "space",
  contextmenu: "Menu",
};
const HELD_KEYS: Record<string, string> = {
  ctrl: "ctrl",
  control: "ctrl",
  alt: "alt",
  shift: "shift",
  super: "super",
  meta: "super",
  cmd: "super",
};
const MODIFIER_BITS = [
  [1, "alt"],
  [2, "ctrl"],
  [8, "shift"],
] as const;

function keyName(key: string): string | undefined {
  if ([...key].length === 1 && key !== " ") return `U${key.codePointAt(0)!.toString(16).padStart(4, "0")}`;
  return KEY_NAMES[key.toLowerCase()] ?? (/^F([1-9]|1[0-2])$/i.test(key) ? key.toUpperCase() : undefined);
}

function pressedKey({ key, modifiers }: Extract<UserInput, { type: "key" }>): DesktopStep[] {
  const name = keyName(key);
  if (!name) return [];
  const isCharacter = [...key].length === 1;
  const held = MODIFIER_BITS.filter(([bit, modifier]) => modifiers & bit && !(isCharacter && modifier === "shift")).map(
    ([, modifier]) => modifier,
  );
  return [["keys", [...held, name].join("+")]];
}

function mouseSteps({ action, x, y, button, deltaX, deltaY }: Extract<UserInput, { type: "mouse" }>): DesktopStep[] {
  const move: DesktopStep = ["move", x, y];
  if (action === "mousePressed") return [move, ["down", BUTTONS[button]]];
  if (action === "mouseReleased") return [move, ["up", BUTTONS[button]]];
  return action === "mouseWheel" ? [move, ["wheel", deltaX, deltaY]] : [move];
}

export function toDesktopSteps(input: UserInput): DesktopStep[] {
  if (input.type === "key") return pressedKey(input);
  return input.type === "text" ? [["text", input.text]] : mouseSteps(input);
}

export function keyCombination(text: string): DesktopStep {
  const parts = text.split("+");
  const last = keyName(parts.pop()!);
  const held = parts.map((part) => HELD_KEYS[part.toLowerCase()]);
  if (!last || held.includes(undefined)) throw new Error("press needs a key in text, such as Enter, F5 or ctrl+s");
  return ["keys", [...held, last].join("+")];
}
