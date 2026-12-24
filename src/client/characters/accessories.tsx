import { CREAM, GOLD } from "./paint.ts";
import { Mirrored } from "./strokes.tsx";

export const ACCESSORIES = {
  glasses: (
    <g fill="none" strokeWidth="3">
      <circle cx="77" cy="107" r="15" />
      <circle cx="123" cy="107" r="15" />
      <path d="M92 105C96 102 104 102 108 105" />
    </g>
  ),
  headset: (
    <>
      <path fill="none" strokeWidth="10" d="M44 98C36 10 164 10 156 98" />
      <path fill="none" stroke={CREAM} strokeWidth="4.5" d="M44 98C36 10 164 10 156 98" />
      <Mirrored>
        <rect x="34" y="92" width="18" height="30" rx="8" fill={CREAM} />
      </Mirrored>
      <path fill="none" d="M46 122C50 136 64 142 78 138" />
      <circle cx="80" cy="137" r="4" fill={CREAM} />
    </>
  ),
  earrings: (
    <Mirrored>
      <circle cx="51" cy="121" r="4.5" fill={GOLD} strokeWidth="2.6" />
    </Mirrored>
  ),
};
