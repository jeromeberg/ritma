import type { AgentFiles } from "../../shared/types.ts";
import { api } from "../api.ts";
import { FileEditor } from "../FileEditor.tsx";
import { detailsLink } from "../useLocation.ts";
import { Section } from "./Section.tsx";
import { SectionLinks } from "./SectionLinks.tsx";

const PLACEHOLDERS: Record<keyof AgentFiles, string> = {
  "agent.yaml": "",
  "prompt.md": "You are...",
  "memory.md": "- One fact per line",
  "routines.yaml": 'morning-news:\n  title: Morning news\n  schedule: "0 8 * * 1-5"\n  task: Summarize the news.',
};
const FILES = Object.keys(PLACEHOLDERS) as (keyof AgentFiles)[];

export function FilesSection({ agentId, item }: { agentId: string; item: string }) {
  const file = FILES.find((name) => name === item) ?? "agent.yaml";
  return (
    <Section title="Configuration files" lead="The same settings as text. Everything you change elsewhere on this page is stored here.">
      <SectionLinks label="Configuration files" selected={file} links={FILES.map((name) => ({ name, label: name, href: detailsLink(agentId, "files", name) }))} />
      <FileEditor
        key={file} label={file} isProse={file.endsWith(".md")} placeholder={PLACEHOLDERS[file]}
        load={async () => (await api.files(agentId))[file]} save={(base, text) => api.saveFile(agentId, file, base, text)}
      />
    </Section>
  );
}
