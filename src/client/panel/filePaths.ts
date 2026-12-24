const CONTROL_CHARACTERS = /[\u0000-\u001f]/g;
const INVISIBLE_CHARACTERS = /[\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g;
const CONTROL_PICTURES = 0x2400;

export const joinPath = (folder: string, name: string) => (folder ? `${folder}/${name}` : name);
export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const extensionOf = (name: string) => /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";
export const parentOf = (path: string) => path.slice(0, Math.max(0, path.lastIndexOf("/")));

export function visibleName(name: string): string {
  return name
    .replace(CONTROL_CHARACTERS, (character) => String.fromCharCode(CONTROL_PICTURES + character.charCodeAt(0)))
    .replace(INVISIBLE_CHARACTERS, "\ufffd")
    .toWellFormed();
}
