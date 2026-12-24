import type { ControlState } from "../../shared/live.ts";
import { errorText } from "../../shared/errorText.ts";
import { UserError } from "../errors.ts";
import { type BrowserCommands, createBrowserCommands, type PageElement, type PageView } from "./commands.ts";
import { type AgentCaller, type ControlHost, createControl, INPUT_SETTLE_MS } from "../live/control.ts";
import { type LiveStream, openLiveStream, type StreamHandlers } from "../live/stream.ts";
import type { UserInput } from "../live/userInput.ts";
import { tellPrivacy, toStreamMessages } from "./input.ts";
import { createPrivacy } from "./privacy.ts";

type BrowserHost = ControlHost & {
  startContainer(): Promise<string>;
  stopContainer(): Promise<void>;
  isAlive(container: string): Promise<boolean>;
};

export type BrowserReply = { text: string; interrupted: boolean };

const RELAY = ["node", "/opt/relay.js"];
const INTERRUPTED_NOTE =
  "The user controlled the browser in the meantime. Your action was not performed. This is the page now:";

export function createBrowserSession(host: BrowserHost) {
  let container: string | undefined;
  let starting: Promise<string> | undefined;
  let stopping: Promise<void> = Promise.resolve();
  let privacy = createPrivacy();
  const control = createControl(host, "browser");
  let needsFreshView = false;
  let page: { url: string; elements: Record<string, PageElement> } = { url: "", elements: {} };
  let userStream: LiveStream | undefined;

  const start = async () => {
    container = undefined;
    await stopping;
    const name = await host.startContainer();
    privacy = createPrivacy();
    page = { url: "", elements: {} };
    await createBrowserCommands(name).run("open");
    container = name;
    host.changed();
    return name;
  };

  const findOrStart = async () => (container && (await host.isAlive(container)) ? container : start());

  const ensureContainer = (): Promise<string> => {
    starting ??= findOrStart().finally(() => {
      starting = undefined;
    });
    return starting;
  };

  const loseControl = (stream: LiveStream) => {
    if (userStream !== stream) return;
    userStream = undefined;
    needsFreshView = true;
    control.release();
  };

  const look = async (commands: BrowserCommands, interactiveOnly: boolean): Promise<PageView> => {
    const view = await commands.view(interactiveOnly);
    if (privacy.active || needsFreshView) privacy.hideUnknownValues(await commands.fieldValues());
    page = { url: view.url, elements: view.elements };
    needsFreshView = false;
    return view;
  };

  const describe = ({ url, text }: PageView) => privacy.redact(`${url}\n${text}`);

  const perform = async (work: (commands: BrowserCommands) => Promise<string>): Promise<BrowserReply> => {
    const commands = createBrowserCommands(await ensureContainer());
    if (needsFreshView)
      return { text: `${INTERRUPTED_NOTE}\n${describe(await look(commands, false))}`, interrupted: true };
    try {
      return { text: await work(commands), interrupted: false };
    } catch (error) {
      throw new Error(privacy.redact(errorText(error)));
    }
  };

  const asAgent = (caller: AgentCaller, work: (commands: BrowserCommands) => Promise<string>): Promise<BrowserReply> =>
    control.asAgent(caller, () => perform(work));

  return {
    asAgent,
    look,
    describe,
    typedByAgent: (text: string) => privacy.agentTyped(text),
    showsPrivateText: ({ text }: PageView) => privacy.redact(text) !== text,
    describeElement(ref: string): string {
      const element = page.elements[ref];
      return privacy.redact(
        `${element ? `${element.role} "${element.name}"` : `unknown element ${ref}`} on ${page.url || "an empty page"}`,
      );
    },
    hasElement: (ref: string) => page.elements[ref] !== undefined,
    state: (): ControlState => ({ running: container !== undefined, control: control.current() }),

    async watch(handlers: StreamHandlers): Promise<LiveStream> {
      return openLiveStream([await ensureContainer(), ...RELAY], handlers);
    },

    takeControl: () =>
      control.take(async () => {
        const name = await ensureContainer();
        privacy.knownValues(await createBrowserCommands(name).fieldValues());
        const stream = openLiveStream([name, ...RELAY], {
          onFrame: (_frame, shown) => shown(),
          onUrl: () => undefined,
          onClose: () => loseControl(stream),
        });
        userStream = stream;
      }),

    enter(inputs: UserInput[]) {
      if (!control.byUser || !userStream) throw new UserError("Take control of the browser first");
      inputs.forEach((input) => tellPrivacy(privacy, input));
      userStream.send(inputs.flatMap(toStreamMessages));
    },

    async openAsUser(url: string) {
      if (!control.byUser || !userStream) throw new UserError("Take control of the browser first");
      privacy.userEnteredText(url);
      await createBrowserCommands(await ensureContainer())
        .run("open", url)
        .catch(() => {
          throw new UserError("This page could not be opened");
        });
    },

    returnControl: () =>
      control.giveBack(async () => {
        const stream = userStream;
        userStream = undefined;
        await new Promise((resolve) => setTimeout(resolve, INPUT_SETTLE_MS));
        stream?.close();
        const commands = createBrowserCommands(await ensureContainer());
        const values = await commands.fieldValues().catch(async () => {
          await commands.run("open", "about:blank");
          return [];
        });
        privacy.hideUnknownValues(values);
        needsFreshView = true;
      }),

    async end() {
      await starting?.catch(() => undefined);
      if (!container) return;
      if (userStream) loseControl(userStream);
      container = undefined;
      const stopped = host.stopContainer();
      stopping = stopped.catch(() => undefined);
      host.changed();
      await stopped;
    },
  };
}

export type BrowserSession = ReturnType<typeof createBrowserSession>;
