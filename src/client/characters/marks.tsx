import { CREAM, HAIR } from "./paint.ts";
import { Mirrored } from "./strokes.tsx";

export const MARKS = {
  freckles: (
    <g fill="currentColor" opacity=".45" stroke="none">
      <Mirrored>
        <circle cx="70" cy="119" r="1.7" />
        <circle cx="76" cy="122" r="1.7" />
        <circle cx="82" cy="119" r="1.7" />
      </Mirrored>
    </g>
  ),
  plaster: (
    <g fill={CREAM} transform="rotate(-16 129 122)">
      <rect x="119" y="117.5" width="20" height="9" rx="4" strokeWidth="2.6" />
      <path strokeWidth="2" d="M126 120V124M132 120V124" />
    </g>
  ),
  beard: (
    <path
      fill={HAIR}
      d="M55 94C55 124 74 147 100 147C126 147 145 124 145 94C144 110 140 122 130 128C122 131 116 125 113 116C108 111 104 111 100 114C96 111 92 111 87 116C84 125 78 131 70 128C60 122 56 110 55 94Z"
    />
  ),
};
