import { closeSync, fsyncSync, openSync, renameSync, writeSync } from "node:fs";

export function writeAtomically(path: string, bytes: Uint8Array | string): void {
  const temporary = `${path}.new`;
  const file = openSync(temporary, "w", 0o600);
  try {
    const buffer = Buffer.from(bytes);
    for (let written = 0; written < buffer.length; ) written += writeSync(file, buffer, written);
    fsyncSync(file);
  } finally {
    closeSync(file);
  }
  renameSync(temporary, path);
}
