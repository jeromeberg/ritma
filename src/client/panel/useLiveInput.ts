import {
  type ClipboardEvent,
  type KeyboardEvent,
  type MouseEvent,
  type TouchEvent,
  useRef,
  type WheelEvent,
} from "react";
import type { LiveKind } from "../../shared/live.ts";
import { api, type LiveInput } from "../api.ts";
import type { LiveFrame } from "./useLiveStream.ts";
import { useQueue } from "./useQueue.ts";

const BUTTONS = ["left", "middle", "right"];

const modifiersOf = (event: MouseEvent | KeyboardEvent) =>
  Number(event.altKey) + 2 * Number(event.ctrlKey || event.metaKey) + 8 * Number(event.shiftKey);

function textOf(event: KeyboardEvent): string | undefined {
  if (event.ctrlKey || event.metaKey) return undefined;
  if (event.key === "Enter") return "\r";
  return [...event.key].length === 1 ? event.key : undefined;
}

export function useLiveInput(
  kind: LiveKind,
  agentId: string,
  frame: LiveFrame | undefined,
  onError: (message: string) => void,
) {
  const queue = useQueue<LiveInput>((inputs) => api.liveInput(kind, agentId, inputs), onError);
  const lastTouch = useRef<{ clientX: number; clientY: number } | null>(null);

  const push = (input: LiveInput) => {
    const last = queue.waiting.current.at(-1);
    if (input.action === "mouseMoved" && last?.action === "mouseMoved") queue.waiting.current.pop();
    queue.push(input);
  };

  const positionOf = (
    element: Element,
    { clientX, clientY }: { clientX: number; clientY: number },
    { width, height }: LiveFrame,
  ) => {
    const area = element.getBoundingClientRect();
    return {
      x: Math.max(0, ((clientX - area.left) / area.width) * width),
      y: Math.max(0, ((clientY - area.top) / area.height) * height),
    };
  };

  const mouse = (action: string, event: MouseEvent, extra: object = {}) => {
    if (frame)
      push({
        type: "mouse",
        action,
        ...positionOf(event.currentTarget, event, frame),
        modifiers: modifiersOf(event),
        ...extra,
      });
  };

  const swipe = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!frame || !touch || !lastTouch.current) return;
    const from = positionOf(event.currentTarget, lastTouch.current, frame);
    const to = positionOf(event.currentTarget, touch, frame);
    push({ type: "mouse", action: "mouseWheel", ...to, modifiers: 0, deltaX: from.x - to.x, deltaY: from.y - to.y });
    lastTouch.current = touch;
  };

  return {
    onMouseDown: (event: MouseEvent) =>
      mouse("mousePressed", event, { button: BUTTONS[event.button] ?? "none", clickCount: Math.min(event.detail, 3) }),
    onMouseUp: (event: MouseEvent) =>
      mouse("mouseReleased", event, { button: BUTTONS[event.button] ?? "none", clickCount: Math.min(event.detail, 3) }),
    onMouseMove: (event: MouseEvent) => mouse("mouseMoved", event, { button: event.buttons === 1 ? "left" : "none" }),
    onWheel: (event: WheelEvent) => mouse("mouseWheel", event, { deltaX: event.deltaX, deltaY: event.deltaY }),
    onTouchStart: (event: TouchEvent) => void (lastTouch.current = event.touches[0] ?? null),
    onTouchMove: swipe,
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
    onKeyDown(event: KeyboardEvent) {
      const isPaste = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "v";
      if (isPaste || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      push({
        type: "key",
        key: event.key,
        code: event.code,
        keyCode: Math.min(event.keyCode, 255),
        text: textOf(event),
        modifiers: modifiersOf(event),
      });
    },
    onPaste(event: ClipboardEvent) {
      event.preventDefault();
      push({ type: "text", text: event.clipboardData.getData("text/plain") });
    },
  };
}
