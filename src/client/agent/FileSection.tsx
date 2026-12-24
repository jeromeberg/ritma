import type { AgentFiles } from "../../shared/types.ts";
import { api } from "../api.ts";
import { FileEditor } from "../FileEditor.tsx";

type FileName = keyof AgentFiles;

const PLACEHOLDERS: Record<FileName, string> = {
  "agent.yaml": "",
  "prompt.md": "You are...",
  "memory.md": "- One fact per line",
  "routines.yaml": 'morning-news:\n  title: Morning news\n  schedule: "0 8 * * 1-5"\n  task: Summarize the news.',
};
export const FILES = Object.keys(PLACEHOLDERS) as FileName[];

export function FileSection({ agentId, file }: { agentId: string; file: FileName }) {
  return (
    <FileEditor
      label={file}
      isProse={file.endsWith(".md")}
      placeholder={PLACEHOLDERS[file]}
      load={async () => (await api.files(agentId))[file]}
      save={(base, text) => api.saveFile(agentId, file, base, text)}
    />
  );
}
