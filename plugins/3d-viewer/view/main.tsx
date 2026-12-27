import "../../common/view/base.css";
import "./styles.css";
import type { HostEvents } from "../../common/view/host.ts";
import { startScreen } from "../../common/view/startScreen.ts";
import { App } from "./App.tsx";

startScreen<HostEvents>("3D viewer", ({ host, listen }) => (
  <App theme={host.context.theme ?? "light"} listen={listen} />
));
