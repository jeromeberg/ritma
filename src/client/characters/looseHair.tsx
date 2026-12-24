import type { Hair } from "./hair.ts";
import { CREAM, GOLD, HAIR, HAIR_SHADE, HAIR_UNDER } from "./paint.ts";
import { Cap, Mirrored, Shine, Strands } from "./strokes.tsx";

const FLOWER_ANGLES = [0, 72, 144, 216, 288];

function Flower() {
  return (
    <g transform="translate(146 66)">
      {FLOWER_ANGLES.map((angle) => (
        <circle key={angle} cy="-7.5" r="5.8" fill={CREAM} strokeWidth="2.6" transform={`rotate(${angle})`} />
      ))}
      <circle r="4" fill={GOLD} strokeWidth="2" />
    </g>
  );
}

export const bob: Hair = {
  back: <path fill={HAIR_UNDER} d="M46 90L48 148C62 160 138 160 152 148L154 90Z" />,
  front: (
    <>
      <path
        fill={HAIR}
        d="M42 156C31 134 32 104 36 80C42 40 68 20 100 20C132 20 158 40 164 80C168 104 169 134 158 156C151 160 143 158 138 153C146 134 147 114 143 94C140 80 134 70 127 60C130 71 129 82 123 91C118 88 115 83 113 77C111 87 106 93 98 97C91 93 87 86 85 77C83 83 80 87 76 90C71 80 71 70 73 60C66 70 60 80 57 94C53 114 54 134 62 153C57 158 49 160 42 156Z"
      />
      <Strands d="M46 92C43 112 44 130 49 146M154 92C157 112 156 130 151 146" />
      <Shine />
    </>
  ),
};

export const long: Hair = {
  back: <path fill={HAIR_UNDER} d="M44 80L40 206H160L156 80Z" />,
  front: (
    <>
      <path
        fill={HAIR}
        d="M36 192C28 150 30 104 36 80C42 40 68 20 100 20C132 20 158 40 164 80C170 104 172 150 164 192H143C149 150 149 114 144 90C130 94 115 95 100 95C85 95 70 94 56 90C51 114 51 150 57 192Z"
      />
      <Strands d="M84 76V88M100 74V90M116 76V88M44 100C41 126 42 150 45 174M156 100C159 126 158 150 155 174" />
      <path
        fill={CREAM}
        d="M43 62C52 36 74 25 100 25C126 25 148 36 157 62L151 68C142 44 124 34 100 34C76 34 58 44 49 68Z"
      />
    </>
  ),
};

export const waves: Hair = {
  back: (
    <>
      <path
        fill={HAIR}
        d="M46 66C24 88 38 106 27 126C18 144 36 158 27 182L30 206H170L173 182C164 158 182 144 173 126C162 106 176 88 154 66Z"
      />
      <Strands d="M42 104C44 122 32 136 40 154M158 104C156 122 168 136 160 154" />
    </>
  ),
  front: (
    <>
      <Cap fringe="side" />
      <Strands d="M118 34C110 54 92 70 70 76" />
      <Shine />
      <Flower />
    </>
  ),
};

export const cat: Hair = {
  isTall: true,
  back: (
    <>
      <path fill={HAIR_UNDER} d="M46 90L42 162C62 172 138 172 158 162L154 90Z" />
      <Mirrored>
        <path fill={HAIR} d="M38 70C34 44 36 20 42 4C58 10 76 22 88 34Z" />
        <path fill={HAIR_SHADE} stroke="none" d="M47 44C45 32 46 24 48 17C56 21 64 27 70 33Z" />
      </Mirrored>
    </>
  ),
  front: (
    <>
      <path
        fill={HAIR}
        d="M30 168C36 146 30 112 36 80C42 40 68 22 100 22C132 22 158 40 164 80C170 112 164 146 170 168C158 172 146 170 138 162C148 140 149 112 144 90C130 94 115 95 100 95C85 95 70 94 56 90C51 112 52 140 62 162C54 170 42 172 30 168Z"
      />
      <Strands d="M84 76V88M100 74V90M116 76V88M45 98C43 120 47 138 43 156M155 98C157 120 153 138 157 156" />
      <Shine />
    </>
  ),
};

export const shaggy: Hair = {
  back: <path fill={HAIR_UNDER} d="M52 90L48 150C58 147 66 150 72 156H128C134 150 142 147 152 150L148 90Z" />,
  front: (
    <>
      <path
        fill={HAIR}
        d="M50 140C46 132 40 127 29 125C36 117 37 108 35 97C30 72 38 47 58 33C72 23 86 19 102 19C126 19 147 31 157 50C168 71 168 92 164 104C163 113 165 119 172 125C161 127 154 132 150 140C142 133 139 126 139 118C146 104 147 94 142 82C136 88 130 91 124 92C124 84 122 78 119 72C112 86 102 94 88 98C90 90 89 84 87 78C80 88 72 93 62 95C60 92 60 90 60 86C54 98 55 108 61 118C61 126 58 133 50 140Z"
      />
      <Strands d="M104 34C110 44 111 54 108 64M84 36C84 48 78 58 68 66M46 84C44 96 46 106 50 116M154 84C156 96 154 106 150 116" />
      <Shine />
    </>
  ),
};
