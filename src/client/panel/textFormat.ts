import { EditorState, type Extension, type Text } from "@codemirror/state";

type LineBreaks = { extension: Extension; textOf: (document: Text) => string };

export function lineBreaksOf(text: string): LineBreaks {
  const found = new Set(text.match(/\r\n|\r|\n/g));
  const isMixed = found.size > 1;
  const [first = "\n"] = found;
  const lineBreak = isMixed ? "\n" : first;
  return {
    extension: isMixed ? EditorState.lineSeparator.of("\n") : [],
    textOf: (document) => document.sliceString(0, document.length, lineBreak),
  };
}

export const indentUnitOf = (text: string): string => /^(\t| {2,8})(?=\S)/m.exec(text)?.[1] ?? "  ";
