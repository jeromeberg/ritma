import type { CSSProperties } from "react";
import type { AgentAvatar } from "../../shared/agents.ts";
import { ACCESSORIES } from "./accessories.tsx";
import { CAST } from "./cast.ts";
import { EYES, MOUTHS } from "./faces.tsx";
import { MARKS } from "./marks.tsx";
import { OUTFITS } from "./outfits.tsx";
import { BLUSH, HAIR, SKIN, SKIN_SHADE } from "./paint.ts";
import { SKINS } from "./skins.ts";
import { Mirrored } from "./strokes.tsx";

const CLOSE_FRAME = "14 10 172 172";
const TALL_FRAME = "5 -8 190 190";

const skinStyle = (skin: keyof typeof SKINS) => {
  const { face, shade, line, blush } = SKINS[skin];
  return { color: line, "--skin": face, "--skin-shade": shade, "--blush": blush } as CSSProperties;
};

function Body() {
  return (
    <>
      <path fill={HAIR} d="M26 206C27 178 48 164 82 157H118C152 164 173 178 174 206Z" />
      <path fill={SKIN_SHADE} d="M87 130V158C91 170 109 170 113 158V130Z" />
    </>
  );
}

function Head() {
  return (
    <>
      <Mirrored>
        <ellipse cx="54" cy="108" rx="7" ry="9" fill={SKIN} />
      </Mirrored>
      <path fill={SKIN} d="M55 88C55 121 76 143 100 143C124 143 145 121 145 88C145 28 55 28 55 88Z" />
      <g fill={BLUSH} opacity=".6" stroke="none">
        <Mirrored>
          <ellipse cx="72" cy="120" rx="7.5" ry="4.8" />
        </Mirrored>
      </g>
    </>
  );
}

const Brows = () => <path fill="none" strokeWidth="3" d="M70 95C74 92 79 92 83 94M130 95C126 92 121 92 117 94" />;

export function Character({ avatar }: { avatar: AgentAvatar }) {
  const { hair, skin, outfit, eyes, mouth, hasLashes = false, mark, accessory } = CAST[avatar];
  const Eyes = EYES[eyes];
  return (
    <svg
      viewBox={hair.isTall ? TALL_FRAME : CLOSE_FRAME}
      aria-hidden="true"
      className="size-full"
      style={skinStyle(skin)}
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {hair.back}
      <Body />
      {OUTFITS[outfit]}
      <Head />
      {mark && MARKS[mark]}
      {!hasLashes && <Brows />}
      <Eyes hasLashes={hasLashes} />
      {MOUTHS[mouth]}
      {hair.front}
      {accessory && ACCESSORIES[accessory]}
    </svg>
  );
}
