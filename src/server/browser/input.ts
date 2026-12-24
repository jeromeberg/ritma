import type { UserInput } from "../live/userInput.ts";
import type { Privacy } from "./privacy.ts";

function keyMessages(input: Extract<UserInput, { type: "key" }>): object[] {
  const { key, code, keyCode, text, modifiers: held } = input;
  const shared = { type: "input_keyboard", key, code, windowsVirtualKeyCode: keyCode, modifiers: held };
  return [
    { ...shared, eventType: "keyDown", ...(text ? { text } : {}) },
    { ...shared, eventType: "keyUp" },
  ];
}

export function toStreamMessages(input: UserInput): object[] {
  if (input.type === "key") return keyMessages(input);
  if (input.type === "text") {
    return [...input.text].flatMap((character) =>
      keyMessages({
        type: "key",
        key: character,
        code: "",
        keyCode: 0,
        text: character === "\n" ? "\r" : character,
        modifiers: 0,
      }),
    );
  }
  const { type: _type, action, ...rest } = input;
  return [{ type: "input_mouse", eventType: action, ...rest }];
}

export function tellPrivacy(privacy: Privacy, input: UserInput) {
  if (input.type === "key") privacy.userPressed(input);
  else if (input.type === "text") privacy.userEnteredText(input.text);
  else if (input.action === "mousePressed") privacy.userMoved();
}
