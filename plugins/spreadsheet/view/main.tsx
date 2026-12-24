import "@ironcalc/workbook/style.css";
import "../../common/view/base.css";
import "./styles.css";
import { startScreen } from "../../common/view/startScreen.ts";
import { messageOf } from "../../common/view/useAction.ts";
import { createApi } from "./api.ts";
import { App, type Listener } from "./App.tsx";
import { startEngine } from "./model.ts";
import { replaceBlockedFeatures } from "./sandbox.ts";

const engine = startEngine();

startScreen<Listener>("Spreadsheets", async ({ host, listen, tell }) => {
  await engine;
  const say = (text: string) => tell((listener) => listener.say(text));
  replaceBlockedFeatures({
    say,
    download: (name, data) => void host.download(name, data).catch((error) => say(messageOf(error))),
  });
  return <App api={createApi(host)} context={host.context} listen={listen} />;
});
