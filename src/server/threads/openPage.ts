import type { OpenPage } from "../../shared/plugins.ts";
import type { App } from "../app.ts";
import { requirePlugin } from "../plugins/usage.ts";
import { markUntrusted } from "../tools/untrusted.ts";

export function describeOpenPage(app: App, { plugin, text }: OpenPage): string {
  const { name } = requirePlugin(app.config, plugin).manifest;
  return `Open beside this conversation: ${name}\n${markUntrusted(`the page of ${name}`, text)}`;
}
