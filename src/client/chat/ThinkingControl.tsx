import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { ThinkingChoice, ThinkingLevel } from "../../shared/agents.ts";
import { THINKING_LABELS } from "../thinkingLabels.ts";
import { Icon } from "../ui/Icon.tsx";
import { InlineError } from "../ui/Notes.tsx";
import { useAction } from "../useAction.ts";

export type ThinkingSetting = ThinkingChoice & { onChange: (level: ThinkingLevel) => Promise<unknown> | void };

function useOutsidePress(isActive: boolean, onPress: () => void) {
  const area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isActive) return;
    const check = ({ target }: PointerEvent) => {
      if (!area.current?.contains(target as Node)) onPress();
    };
    addEventListener("pointerdown", check);
    return () => removeEventListener("pointerdown", check);
  }, [isActive]);
  return area;
}

function ThinkingSlider({ level, levels, onChange }: ThinkingSetting) {
  const [dragged, setDragged] = useState(level);
  const { error, run } = useAction();
  const slider = useRef<HTMLInputElement>(null);
  useEffect(() => setDragged(level), [level]);
  useEffect(() => {
    const save = () => void run(async () => onChange(levels[slider.current!.valueAsNumber]!));
    slider.current!.addEventListener("change", save);
    return () => slider.current?.removeEventListener("change", save);
  }, [levels]);
  return (
    <div
      role="group"
      aria-label="Thinking"
      className="absolute bottom-full left-0 z-20 mb-2 grid w-64 gap-2 rounded-xl border border-line bg-sheet p-3 shadow-lg"
    >
      <p className="flex justify-between font-medium">
        Thinking <span className="text-tone">{THINKING_LABELS[dragged]}</span>
      </p>
      <input
        ref={slider}
        type="range"
        autoFocus
        min={0}
        max={levels.length - 1}
        value={levels.indexOf(dragged)}
        aria-label="Thinking"
        aria-valuetext={THINKING_LABELS[dragged]}
        onChange={(event) => setDragged(levels[event.target.valueAsNumber]!)}
        className="w-full accent-tone max-md:h-8"
      />
      <p className="text-xs text-muted">Applies to this conversation. More thinking is slower and costs more.</p>
      <InlineError className="text-xs">{error}</InlineError>
    </div>
  );
}

export function ThinkingControl(setting: ThinkingSetting) {
  const [isOpen, setIsOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const area = useOutsidePress(isOpen, () => setIsOpen(false));
  if (setting.levels.length < 2) return null;
  const closeWithEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || !isOpen) return;
    event.stopPropagation();
    setIsOpen(false);
    button.current?.focus();
  };
  return (
    <div ref={area} className="relative" onKeyDown={closeWithEscape}>
      <button
        ref={button}
        type="button"
        aria-expanded={isOpen}
        aria-label={`Thinking: ${THINKING_LABELS[setting.level]}`}
        title="How much the model thinks"
        onClick={() => setIsOpen(!isOpen)}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-ink/8 hover:text-ink max-md:min-h-10"
      >
        {THINKING_LABELS[setting.level]}
        <Icon name="chevronDown" className="size-3.5" />
      </button>
      {isOpen && <ThinkingSlider {...setting} />}
    </div>
  );
}
