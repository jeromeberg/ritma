import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP_NAME } from "../../shared/app.ts";
import { writeFolder } from "../config/editPlugin.ts";
import { hashOf, type PluginFiles } from "../config/pluginFolder.ts";

const MAX_FILE_CHARACTERS = 40_000;
const MAX_CHARACTERS = 400_000;
const MAX_GIT_BYTES = 64 * 1024 * 1024;
const NOTHING = "/dev/null";
const INVISIBLE = /[\p{Cf}\p{Default_Ignorable_Code_Point}\p{Zl}\p{Zp}\u0000-\u0008\u000b-\u001f\u007f-\u009f]/gu;
const BINARY_FILE =
  /\.(wasm|node|so|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf|eot|pdf|zip|gz|br|mp3|mp4|webm|ogg|wav)$/i;

type Change = { path: string; kind: "added" | "changed" | "removed" };

function changesBetween(before: PluginFiles, after: PluginFiles): Change[] {
  const paths = [...new Set([...before.keys(), ...after.keys()])].sort();
  return paths.flatMap((path): Change[] => {
    const [old, next] = [before.get(path), after.get(path)];
    if (old && next) return hashOf(old) === hashOf(next) ? [] : [{ path, kind: "changed" }];
    return [{ path, kind: next ? "added" : "removed" }];
  });
}

const showInvisible = (text: string) =>
  text.replace(INVISIBLE, (character) => `\\u{${character.codePointAt(0)!.toString(16)}}`);

function compare(directory: string, { path, kind }: Change): Promise<string> {
  const [before, after] = [
    kind === "added" ? NOTHING : `installed/${path}`,
    kind === "removed" ? NOTHING : `draft/${path}`,
  ];
  const args = [
    "-c",
    "core.quotepath=off",
    "diff",
    "--no-index",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    ...(BINARY_FILE.test(path) ? [] : ["--text"]),
    "--",
    before,
    after,
  ];
  return new Promise((resolve) => {
    execFile("git", args, { cwd: directory, maxBuffer: MAX_GIT_BYTES }, (_error, stdout) =>
      resolve(showInvisible(stdout) || `${path}: the difference could not be shown\n`),
    );
  });
}

function cut(text: string, path: string, room: number): string {
  const limit = Math.min(MAX_FILE_CHARACTERS, room);
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}\n[CUT: ${text.length - limit} more characters of the difference in ${path} are not shown]\n`;
}

async function describeChanges(directory: string, changes: Change[]): Promise<string> {
  const parts: string[] = [];
  let room = MAX_CHARACTERS;
  for (const change of changes) {
    const part = cut(await compare(directory, change), change.path, room);
    room = Math.max(0, room - part.length);
    parts.push(part);
  }
  return parts.join("\n");
}

export async function differenceBetween(before: PluginFiles, after: PluginFiles): Promise<string> {
  const changes = changesBetween(before, after);
  if (changes.length === 0) return "";
  const directory = mkdtempSync(join(tmpdir(), `${APP_NAME}-difference-`));
  try {
    writeFolder(join(directory, "installed"), before);
    writeFolder(join(directory, "draft"), after);
    const list = changes.map(({ path, kind }) => `${kind}: ${path}`).join("\n");
    return `${showInvisible(list)}\n\n${await describeChanges(directory, changes)}`;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
