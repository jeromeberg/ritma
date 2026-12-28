type Page = [topic: string, title: string];

const group = (text: string, pages: Page[]) => ({
  text,
  items: pages.map(([topic, title]) => ({ text: title, link: `/guide/${topic}` })),
});

export const SIDEBAR = [
  group("Getting started", [
    ["introduction", "Introduction"],
    ["installation", "Installation"],
    ["model-providers", "Model providers"],
  ]),
  group("Features", [
    ["agents", "Agents"],
    ["threads", "Threads"],
    ["chats", "Chats"],
    ["memory", "Memory"],
    ["routines", "Routines"],
    ["skills", "Skills"],
    ["shortcuts", "Shortcuts and commands"],
    ["permissions", "Permissions"],
    ["budgets", "Budgets"],
    ["other-features", "Other features"],
  ]),
  group("Tools", [
    ["files", "Files and shell"],
    ["web", "Web"],
    ["browser", "Browser"],
    ["computer", "Own computer"],
    ["plugins", "Plugins"],
    ["connectors", "Connectors"],
  ]),
  group("Plugins", [
    ["mail", "Mail"],
    ["spreadsheets", "Spreadsheets"],
    ["calendar", "Calendar"],
    ["3d-viewer", "3D viewer"],
    ["build-plugins", "Build plugins"],
  ]),
  group("Maintenance", [
    ["configuration", "Configuration"],
    ["server", "Server"],
  ]),
];
