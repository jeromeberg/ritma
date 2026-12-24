import type { AgentIcon, Appearance } from "../shared/agents.ts";

const DRAWINGS: Record<AgentIcon, string> = {
  robot: "M6 9h12v10H6zM12 9V5M12 4v1M9.5 13v1M14.5 13v1M10 16.5h4M3.5 13v3M20.5 13v3",
  compass: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M15.5 8.5l-2 5l-5 2l2-5z",
  code: "M8 7l-5 5l5 5M16 7l5 5l-5 5M13.5 5l-3 14",
  globe: "M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18",
  book: "M12 6v14M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2c2-1.5 5-2 8-2V4c-3 0-6 .5-8 2",
  pencil: "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3",
  chart: "M4 4v16h16M8 16v-4M12 16V8M16 16v-6",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",
  mail: "M3 6h18v12H3zM3 7l9 6l9-6",
  search: "M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M15.5 15.5L20 20",
  wrench: "M20 7a5 5 0 0 1-6.5 5.5L7 19a2 2 0 0 1-3-3l6.5-6.5A5 5 0 0 1 16 3l-2.5 3.5l3 3z",
  beaker: "M9 3h6M10 3v6l-5 10c-.5 1 0 2 1 2h12c1 0 1.5-1 1-2L14 9V3M7.5 15h9",
  music: "M9 18V5l11-2v13M6.5 15.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5M17.5 13.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5",
  camera: "M3 7h4l2-3h6l2 3h4v12H3zM12 9.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7",
  heart: "M12 20C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 20",
  bolt: "M13 3L5 14h6l-1 7l8-11h-6z",
  cube: "M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500l8-4.500M12 12v9",
  branch:
    "M7 7.500v9M7 3.500a2 2 0 1 0 0 4a2 2 0 1 0 0-4M7 16.500a2 2 0 1 0 0 4a2 2 0 1 0 0-4M17 5.500a2 2 0 1 0 0 4a2 2 0 1 0 0-4M17 9.500c0 4-10 2-10 6",
};

export function Drawing({ icon, className }: { icon: AgentIcon; className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 fill-none stroke-current stroke-[1.7] ${className}`}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={DRAWINGS[icon]} />
    </svg>
  );
}

const SIZES = { small: "size-6 rounded-lg", medium: "size-9 rounded-xl", large: "size-16 rounded-2xl" };

export function Avatar({ icon, color, size = "medium" }: Appearance & { size?: keyof typeof SIZES }) {
  return (
    <span
      data-color={color}
      aria-hidden="true"
      className={`grid shrink-0 place-items-center bg-tone-solid text-white ${SIZES[size]}`}
    >
      <Drawing icon={icon} className="size-[62%]" />
    </span>
  );
}
