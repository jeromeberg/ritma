import { type KeyboardEvent, useRef, useState } from "react";
import type { Attachment } from "../../shared/attachments.ts";
import type { OpenPage } from "../../shared/plugins.ts";
import { api } from "../api.ts";
import {
  type Command,
  type CommandContext,
  type Confirmation,
  matchingCommands,
  type ParsedCommand,
  parseCommand,
} from "../commands.ts";
import { type Contact, matchingContacts, type Mention, parseMention } from "../mentions.ts";
import { isSubmitKey } from "../submitKey.ts";
import { useAction } from "../useAction.ts";
import { threadLink } from "../useLocation.ts";
import type { Suggestion } from "./SuggestionMenu.tsx";
import { toAttachment, useAttachments } from "./useAttachments.ts";

export type SendMessage = (text: string, files: Attachment[]) => Promise<unknown>;

const AS_MESSAGE = "Put a space first to send this as a message.";

function problemWithCommand({ name, argument, command }: ParsedCommand, hasFiles: boolean): string | undefined {
  if (!command) return `There is no command /${name} here. Type / to see the commands. ${AS_MESSAGE}`;
  if (argument && !command.argument) return `/${name} takes no text. ${AS_MESSAGE}`;
  if (hasFiles) return `Commands cannot take files. Remove them, or attach them to a message instead.`;
}

function problemWithMention({ id, message, contact }: Mention, hasFiles: boolean): string | undefined {
  if (!contact) return `There is no other agent @${id}. Type @ to see the agents. ${AS_MESSAGE}`;
  if (!message && !hasFiles) return `Write a message after @${id}.`;
}

export function useComposer(context: CommandContext, contacts: Contact[], page?: OpenPage, start?: SendMessage) {
  const [text, setText] = useState("");
  const [selected, setSelected] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const action = useAction();
  const field = useRef<HTMLTextAreaElement>(null);
  const attachments = useAttachments(action.run, field);
  const parsed = parseCommand(text, context.kind);
  const mention = parseMention(text, contacts);
  const hasFiles = attachments.files.length > 0;
  const canSend = !action.busy && (text.trim() !== "" || hasFiles);

  const write = (value: string) => {
    setText(value);
    setSelected(0);
    setDismissed(false);
    setConfirmation(undefined);
  };
  const clearIfUnchanged = () => setText((current) => (current === text ? "" : current));
  const runCommand = async (command: Command, argument = "") => {
    if (action.busy) return;
    await action.run(async () => {
      const result = await command.run(argument, context);
      clearIfUnchanged();
      setConfirmation(result ?? undefined);
    });
  };
  const deliver = async (post: SendMessage, message: string, delivered?: Confirmation) => {
    const { files } = attachments;
    if (!(await action.run(() => post(message, files.map(toAttachment))))) return;
    clearIfUnchanged();
    setConfirmation(delivered);
    attachments.removeAll(files);
  };
  const sendHere: SendMessage = start ?? ((message, files) => api.send(context.threadId, message, files, page));
  const refuse = (reason: string) =>
    action.run(async () => {
      throw new Error(reason);
    });
  const sendCommand = (command: ParsedCommand) => {
    const problem = problemWithCommand(command, hasFiles);
    return problem ? refuse(problem) : runCommand(command.command!, command.argument);
  };
  const sendMention = (mentioned: Mention) => {
    const problem = problemWithMention(mentioned, hasFiles);
    if (problem) return refuse(problem);
    const { name, chatId } = mentioned.contact!;
    return deliver((message, files) => api.send(chatId, message, files), mentioned.message, {
      text: `Sent to ${name}.`,
      link: { href: threadLink(chatId), label: "Open the chat" },
    });
  };

  const commandSuggestions = matchingCommands(text, context.kind).map((command): Suggestion => ({
    label: `/${command.name}`,
    argument: command.argument,
    description: command.description,
    choose: () => void runCommand(command),
  }));
  const contactSuggestions = matchingContacts(text, contacts).map(({ id, name, description }): Suggestion => ({
    label: `@${id}`,
    argument: name,
    description,
    choose: () => write(`@${id} `),
  }));
  const menu = dismissed ? [] : [...commandSuggestions, ...contactSuggestions];

  const send = () => {
    if (!canSend) return;
    const highlighted = menu[selected];
    const isCommandWithFiles = hasFiles && text.startsWith("/");
    if (highlighted && !isCommandWithFiles) return highlighted.choose();
    if (parsed) return void sendCommand(parsed);
    if (mention) return void sendMention(mention);
    void deliver(sendHere, text);
  };

  const onMenuKey = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (step) setSelected((selected + step + menu.length) % menu.length);
    else if (event.key === "Tab" && !event.shiftKey) write(`${menu[selected]!.label} `);
    else if (event.key === "Escape") setDismissed(true);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (menu.length > 0) onMenuKey(event);
    if (!isSubmitKey(event)) return;
    event.preventDefault();
    send();
  };

  const hint = menu.length === 0 && parsed?.command?.argument && !parsed.argument ? parsed.command : undefined;
  return { field, text, write, menu, selected, hint, confirmation, action, attachments, canSend, send, onKeyDown };
}
