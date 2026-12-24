import "@ironcalc/workbook/style.css";
import "./styles.css";
import { createRoot } from "react-dom/client";
import { createApi } from "./api.ts";
import { App, type Listener } from "./App.tsx";
import { connectToHost } from "./host.ts";
import { startEngine } from "./model.ts";
import { replaceBlockedFeatures } from "./sandbox.ts";
import { applyTheme } from "./theme.ts";
import { messageOf } from "./useAction.ts";

let deliver: (listener: Listener) => void = () => {};
const listening = new Promise<Listener>((resolve) => {
  deliver = resolve;
});
const tell = (work: (listener: Listener) => void) => void listening.then(work);

async function start(element: HTMLElement): Promise<void> {
  const [host] = await Promise.all([
    connectToHost("Spreadsheets", {
      onContext: (context) => tell((listener) => listener.onContext(context)),
      onChanged: () => tell((listener) => listener.onChanged()),
      onOpenFile: (file) => tell((listener) => listener.onOpenFile(file)),
    }),
    startEngine(),
  ]);
  const say = (text: string) => tell((listener) => listener.say(text));
  replaceBlockedFeatures({ say, download: (name, data) => void host.download(name, data).catch((error) => say(messageOf(error))) });
  applyTheme(host.context.theme ?? "light");
  createRoot(element).render(<App api={createApi(host)} context={host.context} listen={deliver} />);
}

const element = document.getElementById("app");
if (element) start(element).catch((error) => element.append(`The screen could not start: ${messageOf(error)}`));
