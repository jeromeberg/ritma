import { defineConfig } from "vitepress";
import { SIDEBAR } from "./sidebar.ts";

const BASE = "/ritma/";
const REPOSITORY = "https://github.com/jeromeberg/ritma";

export default defineConfig({
  title: "Ritma",
  description: "Personal AI agents on your own server",
  base: BASE,
  head: [["link", { rel: "icon", type: "image/svg+xml", href: `${BASE}logo.svg` }]],
  cleanUrls: true,
  ignoreDeadLinks: "localhostLinks",
  srcExclude: ["architecture.md", "decisions.md"],
  themeConfig: {
    logo: "/logo.svg",
    nav: [{ text: "Guide", link: "/guide/introduction", activeMatch: "/guide/" }],
    sidebar: SIDEBAR,
    outline: [2, 3],
    search: { provider: "local" },
    socialLinks: [{ icon: "github", link: REPOSITORY }],
  },
});
