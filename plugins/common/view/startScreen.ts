import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { applyTheme } from "./applyTheme.ts";
import { connectToHost, type Host, type HostEvents } from "./host.ts";
import { messageOf } from "./useAction.ts";

type Screen<Events> = { host: Host; listen: (events: Events) => void; tell: (work: (events: Events) => void) => void };

async function connect<Events extends HostEvents>(appName: string): Promise<Screen<Events>> {
  const { promise: listening, resolve: listen } = Promise.withResolvers<Events>();
  const tell = (work: (events: Events) => void) => void listening.then(work);
  const host = await connectToHost(appName, {
    onContext: (context) => tell((events) => events.onContext(context)),
    onChanged: () => tell((events) => events.onChanged()),
    onOpenFile: (file) => tell((events) => events.onOpenFile(file)),
  });
  return { host, listen, tell };
}

export function startScreen<Events extends HostEvents>(
  appName: string,
  show: (screen: Screen<Events>) => ReactNode | Promise<ReactNode>,
): void {
  const element = document.getElementById("app")!;
  const start = async () => {
    const screen = await connect<Events>(appName);
    applyTheme(screen.host.context.theme ?? "light");
    createRoot(element).render(await show(screen));
  };
  start().catch((error) => element.append(`The screen could not start: ${messageOf(error)}`));
}
