import type { App } from "../app.ts";
import type { AgentConfig } from "../config/schema.ts";
import { UserError } from "../errors.ts";
import { modelOf } from "../models.ts";
import type { AttachedContent, PreparedImage } from "../runtime/types.ts";
import type { StoredThread } from "../store/threads.ts";
import { markUntrusted } from "../tools/untrusted.ts";
import { agentOf, hasWorkspace, sandboxOf, workingDirectory } from "./lookup.ts";
import { countWorkspaceChange } from "./workspaceChange.ts";

export type AttachedFile = { name: string; type: string; data: Buffer };
type CheckedFile = AttachedFile & { prepared: PreparedImage | undefined; text: string | undefined };

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/bmp"];
const MAX_INLINE_BYTES = 100_000;
const NAME_LENGTH = 60;
const SAVE_TIMEOUT_SECONDS = 60;
const SAVE_WITHOUT_OVERWRITING =
  'set -C; mkdir -p uploads || exit 1; n=0; file="uploads/$1$2"; until { true > "$file"; } 2>/dev/null; do n=$((n+1)); [ "$n" -lt 1000 ] || exit 1; file="uploads/$1-$n$2"; done; cat >> "$file" && printf %s "$file"';

export function safeName(name: string): { stem: string; extension: string } {
  const clean = name
    .normalize("NFC")
    .replace(/[^\p{L}\p{M}\p{N}._ -]+/gu, "-")
    .replace(/^[.\s-]+/, "")
    .trim();
  const extension = /\.[a-z0-9]{1,10}$/i.exec(clean)?.[0] ?? "";
  const stem = [...clean.slice(0, clean.length - extension.length)].slice(0, NAME_LENGTH - extension.length).join("");
  return { stem: stem || "file", extension };
}

function readText(data: Buffer): string | undefined {
  if (data.length > MAX_INLINE_BYTES || data.includes(0)) return undefined;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    return undefined;
  }
}

async function prepareImage(app: App, model: string, { name, type, data }: AttachedFile): Promise<PreparedImage> {
  if (!app.runtime.readsImages(model)) throw new UserError(`The model ${model} cannot read images`);
  const prepared = await app.runtime.prepareImage(model, data, type);
  if (!prepared) throw new UserError(`${name} could not be read as an image`);
  return prepared;
}

async function checkFile(app: App, agent: AgentConfig, model: string, file: AttachedFile): Promise<CheckedFile> {
  if (IMAGE_TYPES.includes(file.type))
    return { ...file, prepared: await prepareImage(app, model, file), text: undefined };
  const text = hasWorkspace(agent) ? undefined : readText(file.data);
  if (!hasWorkspace(agent) && text === undefined) {
    throw new UserError(
      `${agent.name} cannot open ${file.name}. Without the shell or files tool, it can only take images and text files up to 100 KB.`,
    );
  }
  return { ...file, prepared: undefined, text };
}

async function saveFile(
  app: App,
  agent: AgentConfig,
  thread: StoredThread,
  { name, data }: AttachedFile,
): Promise<string> {
  const { stem, extension } = safeName(name);
  const { code, stdout, stderr } = await app.containers.run(sandboxOf(app, agent), {
    directory: workingDirectory(thread),
    argv: ["sh", "-c", SAVE_WITHOUT_OVERWRITING, "save", stem, extension],
    input: data,
    timeoutSeconds: SAVE_TIMEOUT_SECONDS,
  });
  if (code !== 0) throw new UserError(`${name} could not be saved. ${stderr.trim()}`.trim());
  countWorkspaceChange(app, agent.id);
  return stdout;
}

export async function attachFiles(app: App, thread: StoredThread, files: AttachedFile[]): Promise<AttachedContent[]> {
  const agent = agentOf(app, thread);
  const checked: CheckedFile[] = [];
  for (const file of files) checked.push(await checkFile(app, agent, thread.model ?? modelOf(app.config, agent), file));
  const contents: AttachedContent[] = [];
  for (const { prepared, text, ...file } of checked) {
    const { stem, extension } = safeName(file.name);
    const place = hasWorkspace(agent) ? `, saved as ${await saveFile(app, agent, thread, file)}` : "";
    const label = `Attached ${prepared ? "image" : "file"}: ${stem}${extension}${place}`;
    const details = [
      ...(prepared?.notes ?? []),
      ...(text === undefined ? [] : [markUntrusted(`${stem}${extension}`, text)]),
    ];
    contents.push({ note: [label, ...details].join("\n"), ...(prepared ? { image: prepared.image } : {}) });
  }
  return contents;
}
