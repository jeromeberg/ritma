import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef } from "react";
import { useStored } from "./useStored.ts";

const DEFAULT_WIDTH = 320;
const MIN_WIDTH = 288;
const SPACE_FOR_THE_REST = 640;
const KEY_STEPS: Record<string, number> = { ArrowLeft: 24, ArrowRight: -24 };

const maxWidth = () => Math.max(MIN_WIDTH, window.innerWidth - SPACE_FOR_THE_REST);
const clamp = (width: number) => Math.round(Math.min(maxWidth(), Math.max(MIN_WIDTH, width)));

export function ResizableColumn({ label, children }: { label: string; children: ReactNode }) {
  const column = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useStored("panel-width", DEFAULT_WIDTH);
  const resizeBy = (change: number) => setWidth(clamp(column.current!.offsetWidth + change));
  const drag = (event: PointerEvent) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      setWidth(clamp(column.current!.getBoundingClientRect().right - event.clientX));
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = KEY_STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    resizeBy(step);
  };
  return (
    <div
      ref={column}
      className="relative min-h-0 shrink-0"
      style={{ width, maxWidth: `max(${MIN_WIDTH}px, calc(100vw - ${SPACE_FOR_THE_REST}px))` }}
    >
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={`Width of the ${label.toLowerCase()}`}
        aria-valuenow={width}
        aria-valuemin={MIN_WIDTH}
        aria-valuemax={maxWidth()}
        tabIndex={0}
        title="Drag to change the width. Double-click to reset it."
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={drag}
        onDoubleClick={() => setWidth(DEFAULT_WIDTH)}
        onKeyDown={onKeyDown}
        className="absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none select-none before:absolute before:inset-y-4 before:left-1/2 before:w-0.5 before:-translate-x-1/2 before:rounded-full before:transition-colors hover:before:bg-line focus-visible:outline-none focus-visible:before:bg-tone active:before:bg-tone active:after:fixed active:after:inset-0"
      />
      {children}
    </div>
  );
}
