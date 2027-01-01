const DRAWINGS = {
  inbox: "M4 13l2.5-8h11L20 13v6H4zM4 13h5l1 2.5h4l1-2.5h5",
  board: "M4 5h16v14H4zM9.300 5v14M14.700 5v14",
  quickChat: "M5 5h14v11h-7l-4 4v-4H5zM13 7.500l-3 3.500h4l-3 3",
  bookmark: "M7 4h10v16l-5-4l-5 4z",
  routine: "M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16M12 8v4l3 2",
  settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  chevronDown: "M7 10l5 5l5-5",
  chevronRight: "M10 7l5 5l-5 5",
  chevronLeft: "M14 7l-5 5l5 5",
  sidebarLeft: "M4 5h16v14H4zM9.5 5v14",
  sidebarRight: "M4 5h16v14H4zM14.5 5v14",
  threads: "M5 6h14M5 12h14M5 18h9",
  browser: "M4 5h16v14H4zM4 9h16M7 7h.01",
  folder: "M4 6h5.500l2 2.500H20V18H4z",
  file: "M7 4h7l4 4v12H7zM14 4v4h4",
  download: "M12 4v11M7.500 11l4.500 4.500l4.500-4.500M5 20h14",
  upload: "M12 16V5M7.500 9l4.500-4.500L16.500 9M5 20h14",
  terminal: "M4 5h16v14H4zM7.500 9.500l3 2.500l-3 2.500M12.500 15h4",
  desktop: "M4 5h16v11H4zM9 20h6M12 16v4",
  camera: "M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 10.500a3 3 0 1 0 0 6a3 3 0 1 0 0-6",
  play: "M8 5l11 7l-11 7z",
  stop: "M7 7h10v10H7z",
  send: "M12 19V5M6 11l6-6l6 6",
  attach: "M19 11.5l-7.5 7.5a4.5 4.5 0 0 1-6.5-6.5l8-8a3 3 0 0 1 4.5 4.5l-8 8a1.5 1.5 0 0 1-2-2l7-7",
  edit: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  trash: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5",
  refresh: "M19 8a8 8 0 1 0 1 5M19.5 4v4.5H15",
  alert: "M12 4L3 19.5h18zM12 10v4M12 17v.01",
  question: "M9 9.5a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.7M12 17v.01M12 3.5a8.5 8.5 0 1 0 0 17a8.5 8.5 0 1 0 0-17",
  key: "M8 11a4 4 0 1 0 0 8a4 4 0 1 0 0-8M11 12l8-8M16 7l3 3",
  moon: "M19 14.5A8 8 0 0 1 9.5 5a7.5 7.5 0 1 0 9.500 9.500",
  puzzle: "M4 8h4a2.500 2.500 0 1 1 5 0h4v4a2.500 2.500 0 1 1 0 5v3H4z",
  plug: "M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4",
  memory: "M7 4h10v16H7zM4 8h3M4 12h3M4 16h3M17 8h3M17 12h3M17 16h3M10 8h4M10 12h4",
  external: "M14 4h6v6M20 4l-9 9M17 14v5H5V7h5",
  help: "M4 7h16v11H4zM7 10.500h.01M10.500 10.500h.01M14 10.500h.01M17 10.500h.01M8 14.500h8",
  search: "M10.5 4.500a6 6 0 1 0 0 12a6 6 0 1 0 0-12M15 15l5 5",
  signOut: "M10 4H5v16h5M14 8l4 4l-4 4M18 12H9",
} as const;

export type IconName = keyof typeof DRAWINGS;

export function Icon({ name, className = "size-4.5" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 fill-none stroke-current stroke-[1.7] ${className}`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={DRAWINGS[name]} />
    </svg>
  );
}
