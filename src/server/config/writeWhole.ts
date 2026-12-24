import { renameSync, writeFileSync } from "node:fs";

export function writeWhole(path: string, content: string | Uint8Array, mode?: number) {
  const temporary = `${path}.new`;
  writeFileSync(temporary, content, { mode });
  renameSync(temporary, path);
}
