import type { Appearance } from "../shared/agents.ts";
import { Character } from "./characters/Character.tsx";

const SIZES = { small: "size-6 rounded-lg", medium: "size-9 rounded-xl", large: "size-16 rounded-2xl" };

export function Avatar({ avatar, color, size = "medium" }: Appearance & { size?: keyof typeof SIZES }) {
  return (
    <span data-color={color} aria-hidden="true" className={`block shrink-0 overflow-hidden bg-backdrop ${SIZES[size]}`}>
      <Character avatar={avatar} />
    </span>
  );
}
