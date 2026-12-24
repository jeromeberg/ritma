import type { Hair } from "./hair.ts";
import { cloud } from "./cloud.ts";
import { CREAM, GOLD, HAIR, HAIR_UNDER } from "./paint.ts";
import { Cap, Mirrored, Shine, Strands, Stubble } from "./strokes.tsx";

const BRAID_LINKS = [
  { x: 47, y: 116 },
  { x: 42, y: 131 },
  { x: 41, y: 147 },
];
const SIDE_BRAID_LINKS = [
  { x: 152, y: 114 },
  { x: 157, y: 131 },
  { x: 154, y: 149 },
];
const RINGLET_TURNS = [
  { y: 88, radius: 17 },
  { y: 104, radius: 17 },
  { y: 120, radius: 15 },
  { y: 135, radius: 12 },
  { y: 148, radius: 8 },
];
const PUFF = cloud({ x: 38, y: 42, width: 42, height: 42 }, 8, 9);

function Bow() {
  return (
    <g fill={CREAM} transform="translate(45 60)">
      <path d="M0 0C-6 -9 -14 -10 -15 -6C-16 0 -16 4 -14 8C-10 10 -5 6 0 0C5 6 10 10 14 8C16 4 16 0 15 -6C14 -10 6 -9 0 0Z" />
      <circle r="3.8" />
    </g>
  );
}

export const twintails: Hair = {
  back: (
    <Mirrored>
      <path fill={HAIR} d="M54 58C30 48 14 74 19 106C22 128 27 142 20 162C38 158 50 140 51 118C52 102 52 90 56 78Z" />
      <Strands d="M38 72C28 88 32 112 35 134" />
    </Mirrored>
  ),
  front: (
    <>
      <Cap fringe="blunt" />
      <Strands d="M84 76V88M100 74V90M116 76V88M100 21V38" />
      <Mirrored>
        <Bow />
      </Mirrored>
    </>
  ),
};

export const ponytail: Hair = {
  back: (
    <>
      <path
        fill={HAIR}
        d="M126 38C146 6 186 26 182 72C180 102 170 118 180 148C158 144 146 122 148 96C150 74 144 56 126 38Z"
      />
      <Strands d="M158 40C170 58 162 92 164 122" />
    </>
  ),
  front: (
    <>
      <Cap fringe="side" />
      <Strands d="M118 34C110 54 92 70 70 76M58 98C56 90 55 82 56 74" />
      <Shine />
      <ellipse cx="141" cy="35" rx="6" ry="10" transform="rotate(-48 141 35)" fill={CREAM} />
    </>
  ),
};

export const buns: Hair = {
  back: (
    <Mirrored>
      <circle cx="52" cy="34" r="19" fill={HAIR} />
      <Strands d="M43 34C43 26 52 23 58 28" />
    </Mirrored>
  ),
  front: (
    <>
      <Cap fringe="middle" />
      <Strands d="M100 22V44M86 34C80 50 72 62 60 70M114 34C120 50 128 62 140 70" />
    </>
  ),
};

export const braids: Hair = {
  front: (
    <>
      <Mirrored>
        {BRAID_LINKS.map(({ x, y }) => (
          <ellipse key={y} cx={x} cy={y} rx="11" ry="10" fill={HAIR} />
        ))}
        <path fill={HAIR} d="M36 162C32 172 34 182 42 190C50 182 52 172 48 162Z" />
        <rect x="34" y="156" width="16" height="7" rx="3" fill={CREAM} />
      </Mirrored>
      <Cap fringe="locks" />
      <Strands d="M92 30C82 34 77 41 75 48M108 30C118 34 123 41 125 48" />
      <Shine />
    </>
  ),
};

export const sidebraid: Hair = {
  front: (
    <>
      {SIDE_BRAID_LINKS.map(({ x, y }) => (
        <ellipse key={y} cx={x} cy={y} rx="15" ry="12" fill={HAIR} />
      ))}
      <Strands d="M144 112C148 118 156 118 160 112M149 129C153 135 161 135 165 129M146 147C150 153 158 153 162 147" />
      <path fill={HAIR} d="M142 166C138 178 142 190 150 198C160 188 162 176 158 166Z" />
      <rect x="140" y="159" width="20" height="8" rx="3.5" fill={CREAM} />
      <Cap fringe="side" />
      <Strands d="M118 34C110 54 92 70 70 76M140 42C148 54 152 66 151 80" />
      <Shine />
    </>
  ),
};

export const topbun: Hair = {
  isTall: true,
  back: (
    <>
      <circle cx="100" cy="13" r="20" fill={HAIR} />
      <Strands d="M90 12C90 3 101 0 108 6" />
    </>
  ),
  front: (
    <>
      <Cap fringe="blunt" />
      <Strands d="M84 76V88M100 74V90M116 76V88M88 34C76 40 68 50 64 60M112 34C124 40 132 50 136 60" />
      <rect x="84" y="21" width="32" height="9" rx="4.5" fill={CREAM} />
    </>
  ),
};

export const puffs: Hair = {
  isTall: true,
  back: (
    <Mirrored>
      <path fill={HAIR} d={PUFF} />
      <Strands d="M28 36C31 30 38 30 40 36M34 48C37 42 44 42 46 48" />
    </Mirrored>
  ),
  front: (
    <>
      <Cap fringe="swept" />
      <Strands d="M100 22V54M82 28C78 38 74 46 66 56M118 28C122 38 126 46 134 56" />
      <Mirrored>
        <ellipse cx="55" cy="50" rx="5" ry="10" transform="rotate(38 55 50)" fill={CREAM} />
      </Mirrored>
    </>
  ),
};

export const ringlets: Hair = {
  isTall: true,
  front: (
    <>
      <Mirrored>
        {RINGLET_TURNS.toReversed().map(({ y, radius }) => (
          <ellipse key={y} cx="40" cy={y} rx={radius} ry="10" transform={`rotate(-16 40 ${y})`} fill={HAIR} />
        ))}
      </Mirrored>
      <Cap fringe="middle" />
      <Strands d="M86 40C80 54 72 64 60 70M114 40C120 54 128 64 140 70" />
      <Shine />
      <path fill={GOLD} d="M78 29L74 6L89 15L100 -1L111 15L126 6L122 29C108 25 92 25 78 29Z" />
    </>
  ),
};

export const topknot: Hair = {
  isTall: true,
  back: (
    <>
      <circle cx="100" cy="10" r="16" fill={HAIR} />
      <Strands d="M92 9C92 2 101 0 106 5" />
    </>
  ),
  front: (
    <>
      <Stubble fill={HAIR_UNDER} />
      <path fill={HAIR} d="M56 62C56 38 76 21 100 21C124 21 144 38 144 62C130 56 115 54 100 54C85 54 70 56 56 62Z" />
      <Strands d="M100 28V48M86 30C78 36 73 42 70 50M114 30C122 36 127 42 130 50" />
      <rect x="88" y="19" width="24" height="8" rx="4" fill={CREAM} />
    </>
  ),
};
