import { bumpsThrough, cloud, pointsAround } from "./cloud.ts";
import type { Hair } from "./hair.ts";
import { CREAM, HAIR, HAIR_UNDER } from "./paint.ts";
import { Cap, Strands } from "./strokes.tsx";

const CURL_CROWN = bumpsThrough(pointsAround({ x: 100, y: 84, width: 114, height: 116 }, 180, 360, 9), 13);
const CURL_FRINGE = bumpsThrough(
  [
    [137, 82],
    [122, 73],
    [107, 77],
    [92, 72],
    [77, 75],
    [63, 83],
    [54, 100],
  ],
  9.5,
);
const AFRO_CROWN = bumpsThrough(pointsAround({ x: 100, y: 72, width: 150, height: 146 }, 170, 370, 12), 16);

const LOCKS = [
  "M66 42C46 58 42 84 44 112",
  "M134 42C154 58 158 84 156 112",
  "M74 36C58 50 54 66 55 88",
  "M126 36C142 50 146 66 145 88",
  "M82 32C70 46 68 62 71 82",
  "M118 32C130 46 132 62 129 82",
  "M92 28C85 46 84 62 86 86",
  "M108 28C115 46 116 62 114 86",
  "M100 27V80",
];

function Lock({ d }: { d: string }) {
  return (
    <g fill="none">
      <path strokeWidth="15" d={d} />
      <path stroke={HAIR} strokeWidth="9" d={d} />
    </g>
  );
}

export const curls: Hair = {
  back: <path fill={HAIR} d={cloud({ x: 100, y: 96, width: 110, height: 92 }, 12, 14.5)} />,
  front: (
    <>
      <path fill={HAIR} d={`M54 100${CURL_CROWN}A12 12 0 0 1 146 100${CURL_FRINGE}Z`} />
      <Strands d="M70 48C74 42 82 42 84 48M104 40C108 34 116 35 118 41M124 58C128 52 136 53 137 59M88 60C92 55 99 56 100 61" />
    </>
  ),
};

export const curlytop: Hair = {
  front: (
    <>
      <path
        fill={HAIR_UNDER}
        d="M54 104C46 88 46 68 56 54H144C154 68 154 88 146 104C146 92 142 82 134 74H66C58 82 54 92 54 104Z"
      />
      <path fill={HAIR} d={cloud({ x: 100, y: 52, width: 92, height: 52 }, 12, 13.5)} />
      <Strands d="M72 46C76 39 85 40 86 47M96 36C100 30 109 31 110 38M118 48C122 41 131 42 132 49M94 60C98 54 107 55 108 62" />
    </>
  ),
};

export const locs: Hair = {
  front: (
    <>
      <Cap fringe="swept" />
      {LOCKS.map((d) => (
        <Lock key={d} d={d} />
      ))}
    </>
  ),
};

export const afro: Hair = {
  isTall: true,
  front: (
    <>
      <path
        fill={HAIR}
        d={`M52 104A16 16 0 0 1 26 85${AFRO_CROWN}A16 16 0 0 1 148 104C147 90 142 80 134 74H66C58 80 53 90 52 104Z`}
      />
      <Strands d="M60 34C64 27 73 28 74 35M94 16C98 9 107 10 108 17M126 34C130 27 139 28 140 35M88 42C92 35 101 36 102 43" />
      <path fill={CREAM} d="M47 78C62 62 138 62 153 78L150 93C134 78 66 78 50 93Z" />
    </>
  ),
};
