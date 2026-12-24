import "@fullcalendar/react/skeleton.css";
import "@fullcalendar/react/themes/classic/theme.css";
import "../../common/view/base.css";
import "./styles.css";
import type { HostEvents } from "../../common/view/host.ts";
import { startScreen } from "../../common/view/startScreen.ts";
import { createApi } from "./api.ts";
import { App } from "./App.tsx";

startScreen<HostEvents>("Calendar", ({ host, listen }) => (
  <App api={createApi(host)} context={host.context} listen={listen} />
));
