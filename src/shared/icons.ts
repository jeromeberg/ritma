export const ICONS = [
  "robot",
  "compass",
  "code",
  "globe",
  "book",
  "pencil",
  "chart",
  "calendar",
  "mail",
  "search",
  "wrench",
  "beaker",
  "music",
  "camera",
  "heart",
  "bolt",
  "cube",
  "branch",
] as const;

export type IconId = (typeof ICONS)[number];
