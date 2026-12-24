import "../../common/view/base.css";
import "./styles.css";
import type { HostEvents } from "../../common/view/host.ts";
import { startScreen } from "../../common/view/startScreen.ts";
import { createApi } from "./api.ts";
import { App } from "./App.tsx";

startScreen<HostEvents>("Mail", ({ host, listen }) => (
  <App api={createApi(host)} context={host.context} listen={listen} />
));
