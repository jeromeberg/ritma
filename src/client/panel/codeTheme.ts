import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";

const highlighted = "color-mix(in srgb, var(--tone) 22%, transparent)";
const highlightedMore = "color-mix(in srgb, var(--tone) 45%, transparent)";

const surfaces = EditorView.theme({
  "&": { height: "100%", color: "var(--ink)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "inherit", lineHeight: "1.6" },
  ".cm-content": { caretColor: "var(--ink)" },
  ".cm-gutters": { backgroundColor: "var(--sunken)", color: "var(--muted)", border: "none" },
  ".cm-activeLine": { backgroundColor: "color-mix(in srgb, var(--ink) 4%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--ink)" },
  ".cm-specialChar": { color: "var(--danger)" },
  "&.cm-focused .cm-matchingBracket": { backgroundColor: highlighted },
  "&.cm-focused .cm-nonmatchingBracket": { backgroundColor: "var(--danger-soft)" },
  ".cm-searchMatch": { backgroundColor: highlighted },
  ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: highlightedMore },
  ".cm-panels": { backgroundColor: "var(--sheet)", color: "var(--ink)" },
  ".cm-panels.cm-panels-bottom": { borderTop: "1px solid var(--line)" },
  ".cm-textfield": { backgroundColor: "var(--sheet)", border: "1px solid var(--line)", borderRadius: "0.375rem" },
  ".cm-button": {
    backgroundImage: "none",
    backgroundColor: "var(--sheet)",
    border: "1px solid var(--line)",
    borderRadius: "0.375rem",
  },
});

const syntax = HighlightStyle.define([
  { tag: [tags.keyword, tags.typeName, tags.className, tags.namespace], color: "var(--tone)" },
  { tag: [tags.string, tags.inserted], color: "var(--success)" },
  { tag: [tags.number, tags.bool, tags.atom, tags.labelName], color: "var(--attention)" },
  { tag: [tags.regexp, tags.escape, tags.deleted, tags.invalid], color: "var(--danger)" },
  { tag: [tags.comment, tags.meta, tags.contentSeparator], color: "var(--muted)" },
  { tag: [tags.link, tags.url], color: "var(--tone)", textDecoration: "underline" },
  { tag: [tags.heading, tags.strong], fontWeight: "600" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, textDecoration: "line-through" },
]);

export const codeTheme = [surfaces, syntaxHighlighting(syntax)];
