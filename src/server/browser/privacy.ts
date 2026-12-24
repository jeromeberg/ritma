type KeyInput = { key: string; text?: string };

export type Privacy = {
  readonly active: boolean;
  agentTyped(text: string): void;
  knownValues(values: string[]): void;
  userPressed(input: KeyInput): void;
  userEnteredText(text: string): void;
  userMoved(): void;
  hideUnknownValues(values: string[]): void;
  redact(text: string): string;
};

const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "CapsLock"]);
const HIDDEN = "[hidden: typed by the user]";
const FREE_REPLACEMENT_LENGTH = 3;

const escapePattern = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function hideText(output: string, secret: string): string {
  if (secret.length >= FREE_REPLACEMENT_LENGTH) return output.replaceAll(secret, HIDDEN);
  const exact = escapePattern(secret);
  return output
    .replace(new RegExp(`(: )${exact}$`, "gm"), `$1${HIDDEN}`)
    .replace(new RegExp(`"${exact}"`, "g"), `"${HIDDEN}"`);
}

function spellings(text: string): string[] {
  const encoded = encodeURIComponent(text.toWellFormed());
  const quoted = JSON.stringify(text).slice(1, -1);
  return [
    text,
    quoted,
    encoded,
    encoded.replaceAll("%20", "+"),
    new URLSearchParams({ text }).toString().slice("text=".length),
  ];
}

const linesOf = (text: string) => [text, ...text.split(/\r?\n/)].map((line) => line.trim()).filter(Boolean);

export function createPrivacy(): Privacy {
  const visible = new Set<string>();
  const hidden = new Set<string>();
  let typing = "";
  let active = false;

  const hide = (text: string) => linesOf(text).forEach((line) => hidden.add(line));
  const finishTyping = () => {
    hide(typing);
    typing = "";
  };

  return {
    get active() {
      return active;
    },
    agentTyped: (text) => linesOf(text).forEach((line) => visible.add(line)),
    knownValues: (values) => values.flatMap(linesOf).forEach((line) => visible.add(line)),
    userPressed({ key, text }) {
      if (MODIFIER_KEYS.has(key)) return;
      active = true;
      if (key === "Backspace") {
        hide(typing);
        typing = typing.slice(0, -1);
      } else if (text && text >= " ") typing += text;
      else finishTyping();
    },
    userEnteredText(text) {
      active = true;
      finishTyping();
      hide(text);
    },
    userMoved: finishTyping,
    hideUnknownValues: (values) =>
      values
        .flatMap(linesOf)
        .filter((line) => !visible.has(line))
        .forEach((line) => hidden.add(line)),
    redact(text) {
      hide(typing);
      const variants = new Set([...hidden].flatMap(spellings));
      return [...variants].sort((a, b) => b.length - a.length).reduce(hideText, text);
    },
  };
}
