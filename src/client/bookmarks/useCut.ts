import { useLayoutEffect, useRef, useState } from "react";

export const CUT_HEIGHT = 280;
const REACHABLE_BY_KEYBOARD = "a, summary, table";

function setHiddenInert(content: HTMLElement, isCut: boolean) {
  const cutAt = content.getBoundingClientRect().top + CUT_HEIGHT;
  const controls = [...content.querySelectorAll<HTMLElement>(REACHABLE_BY_KEYBOARD)].map((element) => ({
    element,
    isHidden: isCut && element.getBoundingClientRect().top >= cutAt,
  }));
  for (const { element, isHidden } of controls) element.inert = isHidden;
}

export function useCut(isExpanded: boolean) {
  const content = useRef<HTMLDivElement>(null);
  const [isLong, setIsLong] = useState(false);
  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    const measure = () => {
      setIsLong(element.offsetHeight > CUT_HEIGHT);
      setHiddenInert(element, !isExpanded);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isExpanded]);
  return { content, isLong };
}
