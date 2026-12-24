import type { ReactNode } from "react";
import { HAIR, HAIR_SHADE } from "./paint.ts";

export function Mirrored({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <g transform="translate(200 0) scale(-1 1)">{children}</g>
    </>
  );
}

export function Strands({ d }: { d: string }) {
  return <path fill="none" stroke={HAIR_SHADE} strokeWidth="2.6" d={d} />;
}

export function Shine() {
  return (
    <g fill="#fff" stroke="none" opacity=".6">
      <ellipse cx="60" cy="58" rx="4" ry="7" transform="rotate(32 60 58)" />
      <ellipse cx="70" cy="48" rx="2.6" ry="4.5" transform="rotate(30 70 48)" />
      <ellipse cx="140" cy="58" rx="4" ry="7" transform="rotate(-32 140 58)" />
    </g>
  );
}

const FRINGES = {
  locks:
    "C148 98 147 90 143 83C139 75 133 66 127 60C130 71 129 82 123 91C118 88 115 83 113 77C111 87 106 93 98 97C91 93 87 86 85 77C83 83 80 87 76 90C71 80 71 70 73 60C67 66 61 75 57 83C53 90 52 98 52 110Z",
  blunt: "C148 102 146 96 144 90C130 94 115 95 100 95C85 95 70 94 56 90C54 96 52 102 52 110Z",
  side: "C148 92 141 72 126 52C118 74 94 90 60 92C56 97 53 103 52 110Z",
  middle: "C149 99 146 91 141 86C121 82 108 68 100 46C92 68 79 82 59 86C54 91 51 99 52 110Z",
  swept: "C147 92 142 76 130 66C112 56 88 56 70 66C58 76 53 92 52 110Z",
};

export function Cap({ fringe }: { fringe: keyof typeof FRINGES }) {
  return (
    <path
      fill={HAIR}
      d={`M52 110C42 92 38 70 48 50C58 30 78 20 100 20C122 20 142 30 152 50C162 70 158 92 148 110${FRINGES[fringe]}`}
    />
  );
}

export function Stubble({ fill }: { fill: string }) {
  return (
    <path
      fill={fill}
      d="M54 102C44 72 50 42 76 30C92 23 108 23 124 30C150 42 156 72 146 102C146 88 142 78 134 70C116 63 84 63 66 70C58 78 54 88 54 102Z"
    />
  );
}
