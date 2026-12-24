const DRAWINGS = {
  plus: "M12 5v14M5 12h14",
  upload: "M12 16V5M7.500 9l4.500-4.500L16.500 9M5 20h14",
  back: "M14 7l-5 5l5 5",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  sheet: "M4 5h16v14H4zM4 10h16M4 14.500h16M10 10v9",
  close: "M6 6l12 12M18 6L6 18",
} as const;

export type IconName = keyof typeof DRAWINGS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`icon icon-${name}`}>
      <path d={DRAWINGS[name]} />
    </svg>
  );
}
