import { docker } from "../containers/docker.ts";

export type PageElement = { role: string; name: string };
export type PageView = { url: string; elements: Record<string, PageElement>; text: string };

const COMMAND_SECONDS = 45;

const READ_FIELDS = `(() => {
  const values = [];
  const plain = new Set(["hidden", "checkbox", "radio", "button", "submit", "reset", "image", "file", "range", "color"]);
  const visit = (root) => {
    for (const element of root.querySelectorAll("*")) {
      if (element instanceof element.ownerDocument.defaultView.HTMLTextAreaElement) values.push(element.value);
      else if (element instanceof element.ownerDocument.defaultView.HTMLInputElement && !plain.has(element.type)) values.push(element.value);
      else if (element.contentEditable === "true") values.push(element.innerText);
      if (element.shadowRoot) visit(element.shadowRoot);
      if (element.tagName === "IFRAME") try { if (element.contentDocument) visit(element.contentDocument); } catch {}
    }
  };
  visit(document);
  return values.filter(Boolean);
})()`;

type Reply = { success: boolean; data: Record<string, unknown> | null; error: string | null };

export function createBrowserCommands(container: string) {
  const execute = async (args: string[]): Promise<Record<string, unknown>> => {
    const command = ["exec", "--interactive", container, "timeout", String(COMMAND_SECONDS), "agent-browser", ...args];
    const { code, stdout } = await docker(command);
    if (code === 124) throw new Error("The browser did not answer in time");
    const line = stdout.trim().split("\n").at(-1) ?? "";
    const reply = (
      line.startsWith("{") ? JSON.parse(line) : { success: false, data: null, error: "The browser gave no answer" }
    ) as Reply;
    if (!reply.success) throw new Error(reply.error ?? "The browser refused the command");
    return reply.data ?? {};
  };

  return {
    run: (name: string, ...values: string[]) => execute([name, "--json", ...values]),
    async view(interactiveOnly: boolean): Promise<PageView> {
      const { origin, refs, snapshot } = await execute([
        "snapshot",
        "--json",
        ...(interactiveOnly ? ["--interactive"] : []),
      ]);
      const { url } = await execute(["get", "url", "--json"]);
      return { url: String(url ?? origin), elements: refs as Record<string, PageElement>, text: String(snapshot) };
    },
    async fieldValues(): Promise<string[]> {
      const { result } = await execute(["eval", "--json", READ_FIELDS]);
      if (!Array.isArray(result)) throw new Error("The page's fields could not be read");
      return result.map(String);
    },
    async screenshot(): Promise<string> {
      await execute(["screenshot", "/tmp/page.png", "--json"]);
      const { code, stdout } = await docker(["exec", container, "base64", "--wrap=0", "/tmp/page.png"]);
      if (code !== 0) throw new Error("The screenshot could not be read");
      return stdout.trim();
    },
  };
}

export type BrowserCommands = ReturnType<typeof createBrowserCommands>;
