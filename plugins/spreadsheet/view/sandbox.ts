import { fromBase64 } from "../../common/view/base64.ts";

type Replacements = {
  say: (message: string) => void;
  download: (name: string, data: ArrayBuffer) => void;
};

let isFocusLocked = false;

function memoryStorage(): Pick<Storage, "getItem" | "setItem" | "removeItem"> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
  };
}

function replaceSessionStorage(): void {
  const storage = memoryStorage();
  Object.defineProperty(window, "sessionStorage", { configurable: true, get: () => storage });
}

function sendDownloadsToHost(download: Replacements["download"]): void {
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!this.download || !this.href.startsWith("data:")) return click.call(this);
    const [, content = ""] = this.href.split(",");
    download(this.download, fromBase64(content).buffer);
  };
}

function guardFocus(): void {
  const focus = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (options) {
    if (!isFocusLocked && document.hasFocus()) focus.call(this, options);
  };
}

function rememberTextCursor(): () => void {
  const field = document.activeElement;
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) return () => {};
  const { selectionStart, selectionEnd } = field;
  return () => {
    if (selectionStart !== null) field.setSelectionRange(selectionStart, selectionEnd);
  };
}

export function withFocusKept(work: () => void): void {
  const restoreTextCursor = rememberTextCursor();
  isFocusLocked = true;
  try {
    work();
  } finally {
    isFocusLocked = false;
    restoreTextCursor();
  }
}

export function replaceBlockedFeatures({ say, download }: Replacements): void {
  replaceSessionStorage();
  sendDownloadsToHost(download);
  guardFocus();
  window.alert = (message) => say(String(message));
  window.open = (address) => {
    say(`Plugins cannot open links. The address is ${address}`);
    return null;
  };
}
