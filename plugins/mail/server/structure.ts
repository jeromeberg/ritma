import type { MessageStructureObject } from "imapflow";
import type { Attachment } from "../shared/protocol.ts";

type TextPart = { part: string; isHtml: boolean };

const PLAIN = "text/plain";
const HTML = "text/html";
const partOf = ({ part }: MessageStructureObject) => part ?? "1";
const nameOf = ({ parameters, dispositionParameters }: MessageStructureObject) =>
  dispositionParameters?.filename ?? parameters?.name;
const isText = (node: MessageStructureObject) =>
  [PLAIN, HTML].includes(node.type) && node.disposition !== "attachment" && !nameOf(node);
const leavesOf = (node: MessageStructureObject): MessageStructureObject[] =>
  node.childNodes?.flatMap(leavesOf) ?? [node];
const hasLeaf = (node: MessageStructureObject, type: string) =>
  leavesOf(node).some((leaf) => leaf.type === type && isText(leaf));

export function textParts(node: MessageStructureObject, wanted: typeof PLAIN | typeof HTML = PLAIN): TextPart[] {
  if (!node.childNodes) return isText(node) ? [{ part: partOf(node), isHtml: node.type === HTML }] : [];
  if (node.type !== "multipart/alternative") return node.childNodes.flatMap((child) => textParts(child, wanted));
  const chosen =
    node.childNodes.find((child) => hasLeaf(child, wanted)) ??
    node.childNodes.find((child) => hasLeaf(child, PLAIN) || hasLeaf(child, HTML));
  return chosen ? textParts(chosen, wanted) : [];
}

export const htmlParts = (node: MessageStructureObject) => textParts(node, HTML);

const fallbackName = ({ type }: MessageStructureObject) =>
  type === "message/rfc822"
    ? "message.eml"
    : type === "text/calendar"
      ? "invitation.ics"
      : `file.${type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "bin"}`;

export function attachmentsOf(node: MessageStructureObject): Attachment[] {
  return leavesOf(node)
    .filter((leaf) => !isText(leaf))
    .map((leaf) => ({
      part: partOf(leaf),
      name: nameOf(leaf) ?? fallbackName(leaf),
      type: leaf.type,
      size: Math.round((leaf.size ?? 0) * (leaf.encoding === "base64" ? 3 / 4 : 1)),
    }));
}
