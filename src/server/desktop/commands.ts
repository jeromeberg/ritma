import { readFileSync } from "node:fs";
import { DESKTOP_HEIGHT, DESKTOP_WIDTH } from "../../shared/desktop.ts";
import { docker, dockerOrThrow } from "../containers/docker.ts";
import { stopSupervised, supervised, supervisorUser } from "../containers/supervised.ts";
import type { DesktopStep } from "./input.ts";

const RELAY = readFileSync(new URL("./relay.py", import.meta.url), "utf8");
const SUPERVISED_NAME = "desktop";
const ACTION_SECONDS = 180;
const START_SECONDS = 20;
const BACKGROUND =
  "import Xlib.display as x; d = x.Display(); r = d.screen().root; r.change_attributes(background_pixel=0x33475b); r.clear_area(); d.sync()";
const START = `umask 022; mkdir -p "$HOME"; mkdir -p -m 1777 /tmp/.X11-unix; rm -f /tmp/.X1-lock
Xvfb "$DISPLAY" -screen 0 ${DESKTOP_WIDTH}x${DESKTOP_HEIGHT}x24 -nolisten tcp -noreset &
until xdpyinfo > /dev/null 2>&1; do sleep 0.1; done
python3 -I -c '${BACKGROUND}'
openbox & lxpanel & wait`;
const WAIT_UNTIL_SHOWN = `for attempt in $(seq ${START_SECONDS * 5}); do xdotool search --onlyvisible --class lxpanel > /dev/null 2>&1 && sleep 0.5 && exit 0; sleep 0.2; done; exit 1`;

export const relayCommand = (container: string) => [container, "python3", "-I", "-c", RELAY, "stream"];

export async function isShown(container: string): Promise<boolean> {
  return (await docker(["exec", container, "xdpyinfo"], { timeoutSeconds: 5 })).code === 0;
}

export async function startDesktop(container: string) {
  await dockerOrThrow([
    "exec",
    "--detach",
    "--user",
    supervisorUser(true),
    container,
    ...supervised(SUPERVISED_NAME, ["sh", "-c", START]),
  ]);
  const { code } = await docker(["exec", container, "sh", "-c", WAIT_UNTIL_SHOWN], { timeoutSeconds: START_SECONDS });
  if (code !== 0)
    throw new Error(
      "The desktop did not start. Its programs may be missing or damaged; a reset of the computer brings them back.",
    );
}

export const stopDesktop = (container: string) => stopSupervised(container, SUPERVISED_NAME, true);

export async function actOnDesktop(container: string, steps: DesktopStep[]): Promise<string> {
  const { code, stdout } = await docker(["exec", "--interactive", container, "python3", "-I", "-c", RELAY, "act"], {
    input: JSON.stringify(steps),
    timeoutSeconds: ACTION_SECONDS,
  });
  const picture = stdout.trim();
  if (code !== 0 || !/^[A-Za-z0-9+/]+=*$/.test(picture)) throw new Error("The desktop did not answer");
  return picture;
}
