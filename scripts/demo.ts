import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { stringify } from "yaml";
import { GLOBAL_FILE, SECRETS_FILE } from "../src/shared/configFiles.ts";
import { run } from "../src/server/run.ts";
import { createScriptedProvider, SCRIPTED_MODEL, type Script } from "../src/server/runtime/scripted.ts";

const TOKENS_PER_SECOND = 60;
const ANSWER =
  "This is a **scripted** model, so nothing here costs money.\n\n| Try | Result |\n|---|---|\n| `start a thread` | work in the background |\n| `run something` | a shell call |\n| `make some files` | files to open in the Files tab |\n| `ask me` | an approval card |\n| `improve yourself` | the agent edits its own memory |\n| `write a routine` | a routine you approve |\n| `use a skill` | Coder reads its skill |\n| `ask a question` | a thread waits for your answer |\n| `answer it` | the agent answers that thread itself |\n| `give yourself network` | a settings change you approve |\n| `delegate` | Ritma hands work to Coder |\n| `install a program` | Builder installs `cowsay` on its computer |\n| `try the network` | Builder cannot reach your network |\n| `look at the desktop` | Builder starts its desktop and looks |\n| `open the menu` | Builder clicks on its desktop, after you approve |\n| `browse` | Surfer opens a page you can take over |\n| `fill a spreadsheet` | a new spreadsheet, once Spreadsheets is installed and on for the agent |\n| `add a total` | the agent changes the spreadsheet `Sales`, for the chat on the Spreadsheets page |\n";

const agents = {
  ritma: { name: "Ritma", description: "Your main contact", avatar: "bob", color: "teal", tools: [] },
  surfer: { name: "Surfer", description: "Uses a web browser", avatar: "waves", color: "blue", tools: ["browser"] },
  coder: {
    name: "Coder",
    description: "Writes code in its own container",
    avatar: "sidepart",
    color: "violet",
    tools: ["shell", "files"],
    permissions: { write_file: "ask" },
  },
  builder: {
    name: "Builder",
    description: "Has its own computer",
    avatar: "beanie",
    color: "orange",
    tools: ["shell", "files"],
    computer: true,
    desktop: true,
  },
};

type DemoFiles = Record<string, string>;

const files: Record<string, DemoFiles> = {
  ritma: {
    "memory.md": "# Preferences\n\n- The user likes short answers.\n- Dates are written like 31 January.\n",
    "routines.yaml": stringify({
      "morning-summary": { title: "Morning summary", schedule: "0 8 * * 1-5", task: "Summarize what is waiting." },
    }),
  },
  coder: {
    "memory.md": "- Tests run with npm test.\n- The main branch is called main.\n",
    "routines.yaml": stringify({
      "tidy-workspace": {
        title: "Tidy the workspace",
        schedule: "30 18 * * 5",
        task: "Remove temporary files.",
        enabled: false,
      },
    }),
    "skills/release-notes.md":
      "---\ndescription: Write release notes from a list of commits\n---\n\n1. Group the changes into added, changed and fixed.\n2. Write one line for each, for people who use the project.\n3. Leave out internal changes.\n",
  },
};

const MAKE_FILES = [
  "mkdir -p report empty many",
  "printf '# Report\\n\\n| Month | Sales |\\n|---|---|\\n| May | 12 |\\n\\nSee **chart.png**.\\n' > report/report.md",
  "echo 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' | base64 -d > report/chart.png",
  "echo '<script>alert(1)</script>' > report/page.html",
  "printf 'def hello():\\n    return 42\\n' > 'a \"quoted\" name.py'",
  "touch -- '-rf' $'two\\nlines.txt'",
  "head -c 3000000 /dev/urandom > random.bin",
  "seq 1200 | sed 's|^|many/|' | xargs touch",
].join("; ");

const TRY_NETWORK =
  'for url in https://example.com http://192.168.1.1 http://172.17.0.1 http://host.docker.internal; do curl -s -m 5 -o /dev/null $url && echo "$url works" || echo "$url is blocked"; done; sudo nft flush ruleset';

const THREAD_ID = /\[([0-9a-f-]{36})\]/;

const REPLIES: [string, Awaited<ReturnType<Script>>][] = [
  [
    "start a thread",
    { calls: [{ name: "start_thread", arguments: { title: "Five steps", task: "Do five small steps." } }] },
  ],
  [
    "ask a question",
    {
      calls: [
        { name: "start_thread", arguments: { title: "Choose a colour", task: "Ask a question before you begin." } },
      ],
    },
  ],
  ["answer it", { calls: [{ name: "list_threads", arguments: {} }] }],
  [
    "write a routine",
    {
      calls: [
        {
          name: "save_routine",
          arguments: {
            title: "Weekend reading",
            task: "Suggest one article to read.",
            days: ["saturday", "sunday"],
            time: "10:00",
          },
        },
      ],
    },
  ],
  ["use a skill", { calls: [{ name: "read_skill", arguments: { id: "release-notes" } }] }],
  ["run something", { text: "Running it.", calls: [{ name: "shell", arguments: { command: "uname -a; id" } }] }],
  ["make some files", { calls: [{ name: "shell", arguments: { command: MAKE_FILES } }] }],
  [
    "install a program",
    {
      calls: [
        {
          name: "shell",
          arguments: {
            command:
              "sudo apt-get update -qq && sudo apt-get install -y -qq cowsay > /dev/null && /usr/games/cowsay installed",
          },
        },
      ],
    },
  ],
  ["try the network", { calls: [{ name: "shell", arguments: { command: TRY_NETWORK } }] }],
  ["look at the desktop", { calls: [{ name: "desktop_screenshot", arguments: {} }] }],
  ["open the menu", { calls: [{ name: "desktop_act", arguments: { action: "click", x: 14, y: 786 } }] }],
  [
    "improve yourself",
    {
      calls: [
        {
          name: "edit_own_prompt_or_memory",
          arguments: { file: "memory.md", old_text: "", new_text: "The user likes short answers.\n" },
        },
      ],
    },
  ],
  [
    "give yourself network",
    {
      calls: [
        {
          name: "propose_settings_change",
          arguments: {
            file: "agent.yaml",
            old_text: "model: scripted/test",
            new_text: "model: scripted/test\nnetwork: true",
          },
        },
      ],
    },
  ],
  [
    "delegate",
    {
      calls: [
        { name: "delegate", arguments: { agent: "coder", title: "Delegated steps", task: "Do five small steps." } },
      ],
    },
  ],
  ["browse", { calls: [{ name: "browser_open", arguments: { url: "https://example.com/" } }] }],
  [
    "fill a spreadsheet",
    {
      calls: [
        {
          name: "mcp__spreadsheet__create_spreadsheet",
          arguments: {
            name: "Sales",
            rows: [
              ["Month", "Sales"],
              ["May", 12],
              ["June", 19],
              ["Total", "=SUM(B2:B3)"],
            ],
          },
        },
      ],
    },
  ],
  [
    "add a total",
    {
      calls: [
        {
          name: "mcp__spreadsheet__set_cells",
          arguments: { spreadsheet: "Sales", cells: { C1: "Share", C2: "=B2/B4", C3: "=B3/B4", D1: "Checked" } },
        },
      ],
    },
  ],
  [
    "ask me",
    {
      text: "I need your approval.",
      calls: [{ name: "write_file", arguments: { path: "hello.txt", content: "Hello from the demo\n" } }],
    },
  ],
];

const answerTo = (text: string | undefined) => REPLIES.find(([request]) => text?.includes(request))?.[1];
const usesSpreadsheets = (answer: ReturnType<typeof answerTo>) =>
  answer?.calls?.some(({ name }) => name.startsWith("mcp__spreadsheet__")) ?? false;

const reply: Script = async ({ messages, tools }, signal) => {
  const last = messages.at(-1);
  const isThread = tools.includes("finish_thread");
  const steps = messages.filter((message) => message.role === "toolResult").length;
  if (
    isThread &&
    messages.some((message) => message.text.startsWith("Ask a question")) &&
    last?.role === "user" &&
    steps === 0 &&
    messages.length === 1
  )
    return { text: "Which colour should it be?" };
  const answer = answerTo(last?.text);
  if (isThread && last?.role === "user" && usesSpreadsheets(answer)) return answer!;
  if (isThread && last?.toolName?.startsWith("mcp__spreadsheet__"))
    return {
      calls: [
        {
          name: "finish_thread",
          arguments: {
            outcome: last.isError ? "failed" : "succeeded",
            done: "Worked on the spreadsheet.",
            result: last.text,
            unresolved: "",
          },
        },
      ],
    };
  if (isThread && steps < 5) {
    await sleep(1_500, undefined, { signal });
    return {
      text: `Step ${steps + 1}.`,
      calls: [{ name: "shell", arguments: { command: `echo step ${steps + 1}; ls -la` } }],
    };
  }
  if (isThread)
    return {
      calls: [
        {
          name: "finish_thread",
          arguments: { outcome: "succeeded", done: "Five small steps.", result: "Everything works.", unresolved: "" },
        },
      ],
    };
  const listedThread = last?.toolName === "list_threads" ? THREAD_ID.exec(last.text)?.[1] : undefined;
  if (listedThread)
    return { calls: [{ name: "change_thread", arguments: { thread: listedThread, action: "answer", text: "Blue." } }] };
  if (last?.role === "toolResult") return { text: `The tool ${last.isError ? "failed or was denied" : "answered"}.` };
  if (last?.text.startsWith("Report from")) return { text: "The thread finished. Its report is above." };
  return answer ?? { text: ANSWER };
};

function writeAgentFiles(directory: string, contents: DemoFiles) {
  for (const [path, content] of Object.entries(contents)) {
    mkdirSync(dirname(join(directory, path)), { recursive: true });
    writeFileSync(join(directory, path), content);
  }
}

function writeDemoConfiguration(directory: string) {
  for (const [id, settings] of Object.entries(agents)) {
    if (existsSync(join(directory, "agents", id))) continue;
    mkdirSync(join(directory, "agents", id), { recursive: true });
    writeFileSync(join(directory, "agents", id, "agent.yaml"), stringify({ ...settings, model: SCRIPTED_MODEL }));
    writeFileSync(join(directory, "agents", id, "prompt.md"), `You are the ${settings.name}.\n`);
    writeAgentFiles(join(directory, "agents", id), files[id] ?? {});
  }
  if (existsSync(join(directory, GLOBAL_FILE))) return;
  writeFileSync(join(directory, GLOBAL_FILE), "timezone: Europe/Paris\n");
  writeFileSync(join(directory, SECRETS_FILE), "APP_PASSWORD=demo\n", { mode: 0o600 });
}

const dataDirectory = process.env.DATA_DIR ?? join(import.meta.dirname, "..", ".demo-data");
writeDemoConfiguration(dataDirectory);
await run({ dataDirectory, extraProviders: [createScriptedProvider(reply, TOKENS_PER_SECOND)] });
