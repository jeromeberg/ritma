import { join } from "node:path";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/chord/context";
import type { AssistantMessage, Provider } from "@earendil-works/pi-ai";
import { getCurrentSystemPrompt, getCurrentTools } from "@earendil-works/pi-ai/utils/transcript";
import {
  type AgentChange,
  AssistantEntry,
  type Conversation,
  type ConversationId,
  createRegistry,
  defineExtension,
  type EntryId,
  type EntryRecord,
  Harness,
  LiveDoc,
  ResetEntry,
  type TaskId,
  UsageDoc,
  type UserInput,
} from "@earendil-works/pi-durable";
import { openNodeSqliteStorage } from "@earendil-works/pi-durable/storage/sqlite/node";
import type { Secrets } from "../config/secrets.ts";
import { APPROVAL_KEY, Approval, CORE_EXTENSION, createCoreExtension } from "./core.ts";
import { REPORT_ENTRY, textOf, toLiveState, toMessage } from "./messages.ts";
import { createImagePreparer, userImage } from "./images.ts";
import { createProviderCatalog, splitReference } from "./providers.ts";
import { createSignIn } from "./signIn.ts";
import { thinkingChoice } from "./thinking.ts";
import { toRegistration } from "./tools.ts";
import type {
  AttachedContent,
  ConversationSetup,
  ConversationStatus,
  ModelUsage,
  Runtime,
  RuntimeHost,
  Submission,
  ToolDefinition,
} from "./types.ts";

const PAGE_SIZE = 50;
const SETTINGS = {
  toolExecution: "sequential",
  steeringMode: "all",
  compaction: { reserveTokens: 16_384, keepRecentTokens: 20_000 },
} as const;

export type RuntimeOptions = {
  stateDirectory: string;
  secrets: Secrets;
  host: RuntimeHost;
  onSignInChange: () => void;
  extraProviders?: Provider[];
};

function toAgentChange(setup: ConversationSetup): AgentChange {
  return {
    model: splitReference(setup.model),
    thinkingLevel: setup.thinking,
    extensions: [{ name: CORE_EXTENSION }, { name: setup.toolset }],
    maxTurns: setup.turnsPerRun,
  };
}

function toContent(text: string, attachments: AttachedContent[]): UserInput {
  if (attachments.length === 0) return text;
  const parts = attachments.flatMap(({ note, image }) => [
    { type: "text" as const, text: note },
    ...(image ? [{ type: "image" as const, ...image }] : []),
  ]);
  return [{ type: "text", text }, ...parts];
}

async function submitTo(
  conversation: Conversation,
  { text, attachments = [], source, requestId, startsRun }: Submission,
) {
  const identity = requestId === undefined ? {} : { requestId };
  if (!startsRun) {
    const model = [{ role: "user" as const, content: text, timestamp: Date.now() }];
    await conversation.submit({ type: "write", entry: { kind: REPORT_ENTRY, model }, ...identity }, context);
    return;
  }
  const placement =
    source === "report"
      ? { whenBusy: "followUp" as const, onAbort: "keep" as const, entry: { kind: REPORT_ENTRY } }
      : { whenBusy: "steer" as const };
  await conversation.submit(
    { type: "input", content: toContent(text, attachments), ...placement, ...identity },
    context,
  );
}

async function newestEntries(conversation: Conversation) {
  return (await conversation.entries({}, 10, undefined, context)).items;
}

function lastAssistantText(items: readonly EntryRecord[]): string {
  const message = items.find((entry) => AssistantEntry.is(entry))?.model?.[0] as AssistantMessage | undefined;
  return message ? textOf(message.content.filter((part) => part.type === "text")) : "";
}

export async function openRuntime(options: RuntimeOptions): Promise<Runtime> {
  const { stateDirectory, secrets, host } = options;
  const catalog = createProviderCatalog(
    join(stateDirectory, "credentials.json"),
    secrets,
    options.extraProviders ?? [],
  );
  const prepareImage = await createImagePreparer(catalog);
  const registry = createRegistry();
  registry.install(createCoreExtension(host));
  const toolsets = new Map<string, Map<string, ToolDefinition>>();
  const harness = await Harness.open(
    await openNodeSqliteStorage(join(stateDirectory, "pi.sqlite")),
    {
      models: catalog.models,
      registry,
      settings: SETTINGS,
      onReport: (report) => host.reportError(`${report.kind}: ${String(report.error)}`),
    },
    context,
  );

  const conversationOf = async (id: number): Promise<Conversation> => {
    const conversation = await harness.conversation(id as ConversationId, context);
    if (!conversation) throw new Error(`Conversation ${id} does not exist`);
    return conversation;
  };

  const entryOf = async (id: number, messageId: number): Promise<EntryRecord | undefined> => {
    const range = { minEntryId: messageId as EntryId, maxEntryId: messageId as EntryId };
    return (await (await conversationOf(id)).entries(range, 1, undefined, context)).items[0];
  };

  const status = async (id: number): Promise<ConversationStatus> => {
    const live = await harness.snapshot(LiveDoc, id as ConversationId, context);
    const entries = await newestEntries(await conversationOf(id));
    const wasCleared = entries[0] !== undefined && ResetEntry.is(entries[0]);
    const failure =
      live?.runFailure && !wasCleared ? { reason: live.runFailure.reason, detail: live.runFailure.detail ?? "" } : null;
    return { busy: live?.run !== undefined, failure, lastText: lastAssistantText(entries) };
  };

  const usage = async (id: number): Promise<ModelUsage[]> => {
    const totals = await harness.snapshot(UsageDoc, id as ConversationId, context);
    return Object.entries(totals?.models ?? {}).map(([model, { input, output, cacheRead, cacheWrite, cost }]) => ({
      model,
      input,
      output,
      cacheRead,
      cacheWrite,
      dollars: cost.total,
      priceKnown: catalog.isPriceKnown(model),
    }));
  };

  return {
    configureProviders: catalog.configure,
    hasModel(reference) {
      const { provider, modelId } = splitReference(reference);
      return catalog.models.getModel(provider, modelId) !== undefined;
    },
    readsImages(reference) {
      const { provider, modelId } = splitReference(reference);
      return catalog.models.getModel(provider, modelId)?.input.includes("image") ?? false;
    },
    thinkingChoice(reference, wanted) {
      const { provider, modelId } = splitReference(reference);
      return thinkingChoice(catalog.models.getModel(provider, modelId), wanted);
    },
    prepareImage,
    async message(id, messageId) {
      const entry = await entryOf(id, messageId);
      return entry && toMessage(entry)[0];
    },
    async userImage(id, messageId, index) {
      return userImage(await entryOf(id, messageId), index);
    },
    modelNames: (providerId) => catalog.models.getModels(providerId).map(({ id }) => `${providerId}/${id}`),
    setToolset(name, tools) {
      toolsets.set(name, new Map(tools.map((tool) => [tool.name, tool])));
      registry.install(defineExtension({ name, tools: tools.map(toRegistration) }));
    },
    toolIn: (toolset, name) => toolsets.get(toolset)?.get(name),
    async createConversation(setup) {
      const conversation = await harness.createConversation(
        { ownership: { kind: "ownerless" }, agent: toAgentChange(setup) },
        context,
      );
      return conversation.id;
    },
    configureConversation: async (id, setup) => (await conversationOf(id)).configure(toAgentChange(setup), context),
    submit: async (id, submission) => submitTo(await conversationOf(id), submission),
    async continueRun(id) {
      await (await conversationOf(id)).submit({ type: "continue" }, context);
    },
    async abort(id) {
      await (await conversationOf(id)).abort(context);
    },
    clear: async (id) => (await conversationOf(id)).reset(undefined, context),
    async answerApproval(callTaskId, allow) {
      const result = await harness.signal(callTaskId as TaskId, Approval, APPROVAL_KEY, { allow }, context);
      return result === "delivered" ? "delivered" : "closed";
    },
    status,
    usage,
    async messagesBefore(id, before) {
      const query = before === undefined ? {} : { maxEntryId: (before - 1) as EntryId };
      const { items, next } = await (await conversationOf(id)).entries(query, PAGE_SIZE, undefined, context);
      return { messages: items.toReversed().flatMap(toMessage), hasEarlier: next !== undefined };
    },
    async messagesAfter(id, after) {
      const query = { minEntryId: (after + 1) as EntryId, order: "ascending" as const };
      const { items, next } = await (await conversationOf(id)).entries(query, PAGE_SIZE, undefined, context);
      return { messages: items.flatMap(toMessage), newest: items.at(-1)?.id ?? after, hasLater: next !== undefined };
    },
    async inspect(id) {
      const { messages } = await (await conversationOf(id)).context(context);
      const tools = getCurrentTools(messages).map(({ name, description, parameters }) => ({
        name,
        description,
        parameters,
      }));
      return { systemPrompt: getCurrentSystemPrompt(messages), tools };
    },
    async watch(id, listener) {
      const watch = await (await conversationOf(id)).watch(context, { min: PAGE_SIZE });
      let newest = 0;
      const publish = (view: typeof watch.value) => {
        const added = view.entries.filter((entry) => entry.id > newest);
        newest = view.entries.at(-1)?.id ?? newest;
        listener({
          messages: added.flatMap(toMessage),
          hasEarlier: view.before !== undefined,
          live: toLiveState(view),
        });
      };
      publish(watch.value);
      watch.start(async (call) => {
        if (call.kind === "value") publish(call.value);
      });
      return () => void watch.stop();
    },
    signIn: await createSignIn(catalog, join(stateDirectory, "device-id"), options.onSignInChange),
    resume: () => harness.resume(),
    close: () => harness.close(context),
  };
}
