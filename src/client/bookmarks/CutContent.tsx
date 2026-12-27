import { type ReactNode, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { CUT_HEIGHT, useCut } from "./useCut.ts";

export function CutContent({ children }: { children: ReactNode }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const { content, isLong } = useCut(isExpanded);
  const frame = useRef<HTMLDivElement>(null);
  const id = useId();
  const toggle = () => {
    flushSync(() => setIsExpanded(!isExpanded));
    if (isExpanded) frame.current?.scrollIntoView({ block: "nearest" });
  };
  return (
    <>
      <div
        id={id}
        ref={frame}
        style={isExpanded ? undefined : { maxHeight: CUT_HEIGHT }}
        className={isExpanded ? "" : `overflow-y-clip ${isLong ? "mask-b-from-60%" : ""}`}
      >
        <div ref={content}>{children}</div>
      </div>
      {isLong && (
        <button
          type="button"
          aria-expanded={isExpanded}
          aria-controls={id}
          onClick={toggle}
          className="w-fit text-xs font-medium text-tone hover:underline max-md:min-h-10"
        >
          {isExpanded ? "Show less" : "Show more"}
        </button>
      )}
    </>
  );
}
