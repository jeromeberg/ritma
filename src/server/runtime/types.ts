import type { ThinkingChoice, ThinkingLevel } from "../../shared/agents.ts";
import type { Inspection, LiveState, Message, OfferedTool, SignInState, ToolRequest } from "../../shared/types.ts";
import type { GlobalConfig } from "../config/schema.ts";

export type ToolEffect = "none" | "workspace" | "outside";

export type ToolContext = {
  conversationId: number;
  callTaskId: number;
  signal: AbortSignal;
  stream(text: string): void;
};

export type ToolImage = { data: string; mimeType: string };
export type PreparedImage = { image: ToolImage; notes: string[] };
export type ToolOutput = { text?: string; images?: ToolImage[]; isError?: boolean; endsRun?: boolean };

export type ToolDefinition = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  effect: ToolEffect;
  repeatable: boolean;
  alwaysAsks?: boolean;
  describeCall?(args: Record<string, unknown>): string;
  execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolOutput>;
};

export type PendingCall = ToolRequest & { conversationId: number; callTaskId: number };
export type Verdict = { decision: "allow" } | { decision: "ask" } | { decision: "deny"; reason: string };

export type PromptSections = { role: string; memory: string; environment: string };

export type RuntimeHost = {
  renderPrompt(conversationId: number): PromptSections;
  authorize(call: PendingCall, answer: boolean | undefined): Verdict;
  afterRound(conversationId: number, interrupted: ToolRequest[]): Promise<"continue" | "stop">;
  runEnded(conversationId: number): void;
  reportError(message: string): void;
};

export type ConversationSetup = {
  model: string;
  thinking: ThinkingLevel;
  toolset: string;
  turnsPerRun: number;
};

export type AttachedContent = { note: string; image?: ToolImage };

export type Submission = {
  text: string;
  attachments?: AttachedContent[];
  source: "user" | "report";
  requestId?: string;
  startsRun: boolean;
};

type RunFailure = { reason: string; detail: string };
export type ConversationStatus = { busy: boolean; failure: RunFailure | null; lastText: string };
export type ModelUsage = {
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  dollars: number;
  priceKnown: boolean;
};
type ConversationUpdate = { messages: Message[]; hasEarlier: boolean; live: LiveState };

export type Runtime = {
  configureProviders(config: GlobalConfig): void;
  hasModel(reference: string): boolean;
  readsImages(reference: string): boolean;
  thinkingChoice(reference: string, wanted: ThinkingLevel): ThinkingChoice;
  prepareImage(reference: string, bytes: Uint8Array, mimeType: string): Promise<PreparedImage | undefined>;
  message(conversationId: number, messageId: number): Promise<Message | undefined>;
  userImage(conversationId: number, messageId: number, index: number): Promise<ToolImage | undefined>;
  modelNames(providerId: string): string[];
  setToolset(name: string, tools: ToolDefinition[]): void;
  toolIn(toolset: string, name: string): ToolDefinition | undefined;
  createConversation(setup: ConversationSetup): Promise<number>;
  configureConversation(conversationId: number, setup: ConversationSetup): Promise<void>;
  submit(conversationId: number, submission: Submission): Promise<void>;
  continueRun(conversationId: number): Promise<void>;
  abort(conversationId: number): Promise<void>;
  clear(conversationId: number): Promise<void>;
  answerApproval(callTaskId: number, allow: boolean): Promise<"delivered" | "closed">;
  status(conversationId: number): Promise<ConversationStatus>;
  usage(conversationId: number): Promise<ModelUsage[]>;
  messagesBefore(
    conversationId: number,
    before: number | undefined,
  ): Promise<{ messages: Message[]; hasEarlier: boolean }>;
  messagesAfter(
    conversationId: number,
    after: number,
  ): Promise<{ messages: Message[]; newest: number; hasLater: boolean }>;
  inspect(conversationId: number): Promise<Pick<Inspection, "systemPrompt"> & { tools: OfferedTool[] }>;
  watch(conversationId: number, listener: (update: ConversationUpdate) => void): Promise<() => void>;
  signIn: SignIn;
  resume(): void;
  close(): Promise<void>;
};

export type SignIn = {
  state(): SignInState;
  start(): void;
  finish(callbackUrl: string): void;
  signOut(): Promise<void>;
};
