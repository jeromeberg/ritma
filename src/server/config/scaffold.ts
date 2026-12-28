import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { GLOBAL_FILE, SECRETS_FILE } from "../../shared/configFiles.ts";

const IGNORED = `/state/\n/${SECRETS_FILE}\n`;

const CONFIG = `timezone: Europe/Paris
default_model: anthropic/claude-opus-5-6

providers:
  anthropic:
    api_key_env: ANTHROPIC_API_KEY

limits:
  running_threads: 3
`;

const ORCHESTRATOR = `name: Ritma
description: Your main agent.
avatar: bob
color: teal
tools: [web_search, web_fetch]
budget:
  turns_per_run: 30
  cost_per_thread: 2
  cost_per_month: 30
`;

const ORCHESTRATOR_PROMPT = `You are the user's main assistant. Answer directly and briefly.
Do small tasks yourself. Say so when you are unsure.
You can configure this application when asked: agents, skills, routines, plugins, connectors and settings.
`;

const FILES: Record<string, string> = {
  ".gitignore": IGNORED,
  [GLOBAL_FILE]: CONFIG,
  "agents/ritma/agent.yaml": ORCHESTRATOR,
  "agents/ritma/prompt.md": ORCHESTRATOR_PROMPT,
  "agents/ritma/memory.md": "",
};

function writeIfMissing(path: string, content: string) {
  if (existsSync(path)) return;
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

export function scaffoldDataDirectory(directory: string) {
  mkdirSync(join(directory, "state"), { recursive: true, mode: 0o700 });
  writeIfMissing(join(directory, ".gitignore"), IGNORED);
  if (!existsSync(join(directory, GLOBAL_FILE))) {
    for (const [path, content] of Object.entries(FILES)) writeIfMissing(join(directory, path), content);
  }
  const secrets = join(directory, SECRETS_FILE);
  writeIfMissing(secrets, "APP_PASSWORD=\nANTHROPIC_API_KEY=\n");
  chmodSync(secrets, 0o600);
}
