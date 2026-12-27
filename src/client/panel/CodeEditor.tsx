import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, indentOnInput, indentUnit, LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState } from "@codemirror/state";
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
} from "@codemirror/view";
import { useEffect, useLayoutEffect, useRef } from "react";
import { codeTheme } from "./codeTheme.ts";
import { visibleName } from "./filePaths.ts";
import { indentUnitOf, lineBreaksOf } from "./textFormat.ts";
import type { LoadedText } from "./useFileDraft.ts";

type Props = {
  name: string;
  loadedText: LoadedText;
  isReadOnly: boolean;
  onChange: (text: string) => void;
  onSave: () => void;
};
type Handlers = Pick<Props, "onChange" | "onSave">;

const language = new Compartment();

const alwaysOn = [
  lineNumbers(),
  highlightActiveLine(),
  highlightActiveLineGutter(),
  highlightSpecialChars(),
  history(),
  indentOnInput(),
  bracketMatching(),
  search(),
  EditorView.lineWrapping,
  codeTheme,
];

function keysFor(handlers: () => Handlers) {
  const save = () => {
    handlers().onSave();
    return true;
  };
  return keymap.of([{ key: "Mod-s", run: save }, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]);
}

function createState(text: string, name: string, isReadOnly: boolean, handlers: () => Handlers): EditorState {
  const lineBreaks = lineBreaksOf(text);
  return EditorState.create({
    doc: text,
    extensions: [
      alwaysOn,
      lineBreaks.extension,
      keysFor(handlers),
      indentUnit.of(indentUnitOf(text)),
      language.of(LanguageDescription.matchFilename(languages, name)?.support ?? []),
      EditorState.readOnly.of(isReadOnly),
      EditorView.contentAttributes.of({ "aria-label": visibleName(name) }),
      EditorView.updateListener.of(({ docChanged, state }) => {
        if (docChanged) handlers().onChange(lineBreaks.textOf(state.doc));
      }),
    ],
  });
}

function showText(view: EditorView, state: EditorState) {
  const scrollPosition = view.scrollSnapshot();
  view.setState(state);
  view.dispatch({ effects: scrollPosition });
}

export default function CodeEditor({ name, loadedText, isReadOnly, onChange, onSave }: Props) {
  const area = useRef<HTMLDivElement>(null);
  const editor = useRef<EditorView>(undefined);
  const handlers = useRef<Handlers>({ onChange, onSave });
  handlers.current = { onChange, onSave };

  useLayoutEffect(() => {
    const view = new EditorView({ parent: area.current! });
    editor.current = view;
    return () => view.destroy();
  }, []);

  useLayoutEffect(() => {
    if (editor.current)
      showText(
        editor.current,
        createState(loadedText.text, name, isReadOnly, () => handlers.current),
      );
  }, [loadedText]);

  useEffect(() => {
    const load = async () => {
      const support = await LanguageDescription.matchFilename(languages, name)?.load();
      if (support) editor.current?.dispatch({ effects: language.reconfigure(support) });
    };
    load().catch(() => undefined);
  }, [name]);

  return (
    <div
      ref={area}
      className="h-full overflow-hidden rounded-lg border border-line bg-sunken font-mono text-[0.8125rem] focus-within:border-tone max-md:text-base"
    />
  );
}
