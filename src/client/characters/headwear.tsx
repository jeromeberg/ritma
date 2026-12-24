import { cloud } from "./cloud.ts";
import type { Hair } from "./hair.ts";
import { CREAM, HAIR, HAIR_SHADE, HAIR_UNDER } from "./paint.ts";
import { Strands } from "./strokes.tsx";

function Tufts() {
  return (
    <path
      fill={HAIR}
      d="M52 110C45 98 43 86 46 74H154C157 86 155 98 148 110C147 100 146 94 142 87C136 92 130 94 122 95C120 91 118 87 116 82C108 92 96 97 82 97C82 92 82 88 81 84C74 91 66 93 60 93C55 97 53 103 52 110Z"
    />
  );
}

export const hijab: Hair = {
  front: (
    <>
      <path
        fill={HAIR_SHADE}
        d="M60 90C64 64 80 52 100 52C120 52 136 64 140 90C130 74 116 68 100 68C84 68 70 74 60 90Z"
      />
      <path
        fill={HAIR}
        fillRule="evenodd"
        d="M30 206C28 186 38 170 48 158C34 132 32 84 46 56C58 30 78 19 100 19C122 19 142 30 154 56C168 84 166 132 152 158C162 170 172 186 170 206ZM100 59C76 59 59 76 59 102C59 126 78 143 100 143C122 143 141 126 141 102C141 76 124 59 100 59Z"
      />
      <Strands d="M58 146C74 164 108 170 146 158M54 160C74 176 104 180 132 176M62 40C52 54 48 72 48 90M140 40C148 52 152 66 153 82" />
    </>
  ),
};

export const beret: Hair = {
  isTall: true,
  back: <path fill={HAIR_SHADE} d="M46 90L46 142C62 156 138 156 154 142L154 90Z" />,
  front: (
    <>
      <path
        fill={HAIR}
        d="M36 146C30 136 40 124 36 108C32 88 36 60 50 46H150C164 60 168 88 164 108C160 124 170 136 164 146C154 152 144 150 138 143C146 128 147 108 143 90C130 94 115 95 100 95C85 95 70 94 57 90C53 108 54 128 62 143C56 150 46 152 36 146Z"
      />
      <Strands d="M84 76V88M100 74V90M116 76V88" />
      <path fill="none" strokeWidth="6" d="M108 12C107 4 110 0 115 -2" />
      <path
        fill={HAIR_UNDER}
        d="M40 66C18 48 40 12 100 9C156 7 184 34 162 60C160 68 152 68 144 65C116 56 84 58 56 69C49 72 44 71 40 66Z"
      />
      <path fill="none" stroke="#fff" opacity=".45" strokeWidth="4" d="M56 38C64 28 78 22 92 21" />
    </>
  ),
};

export const beanie: Hair = {
  isTall: true,
  front: (
    <>
      <Tufts />
      <path fill={CREAM} d={cloud({ x: 100, y: 10, width: 24, height: 22 }, 7, 7)} />
      <path fill={HAIR_UNDER} d="M42 70C38 36 64 18 100 18C136 18 162 36 158 70Z" />
      <rect x="35" y="58" width="130" height="24" rx="11" fill={CREAM} />
      <path
        fill="none"
        strokeWidth="2.4"
        opacity=".45"
        d="M54 65V75M69 65V75M84 65V75M100 65V75M116 65V75M131 65V75M146 65V75"
      />
    </>
  ),
};

export const cap: Hair = {
  front: (
    <>
      <Tufts />
      <circle cx="100" cy="19" r="5" fill={CREAM} />
      <path fill={HAIR_UNDER} d="M42 74C38 38 64 20 100 20C136 20 162 38 158 74Z" />
      <path fill={CREAM} d="M72 66C70 44 82 32 100 32C118 32 130 44 128 66Z" />
      <path
        fill={HAIR_SHADE}
        d="M36 76C46 54 154 54 164 76C168 86 160 90 150 86C118 74 82 74 50 86C40 90 32 86 36 76Z"
      />
    </>
  ),
};
