import type { ReactNode } from "react";

type Eyes = (props: { hasLashes: boolean }) => ReactNode;

const ClosedEye = ({ d }: { d: string }) => <path fill="none" strokeWidth="4.6" d={d} />;
const Lashes = ({ d }: { d: string }) => <path fill="none" strokeWidth="3.2" d={d} />;

const LEFT_LASHES = "M67 103C70 97 80 95 86 100M67 103L62 101";
const RIGHT_LASHES = "M133 103C130 97 120 95 114 100M133 103L138 101";

function OpenEye({ x }: { x: number }) {
  return (
    <g stroke="none" fill="#fff">
      <ellipse cx={x} cy="107" rx="6.5" ry="8.5" fill="currentColor" />
      <circle cx={x + 2.5} cy="103.5" r="2.7" />
      <circle cx={x - 2.2} cy="111" r="1.4" />
    </g>
  );
}

export const EYES = {
  open: ({ hasLashes }) => (
    <>
      <OpenEye x={77} />
      <OpenEye x={123} />
      {hasLashes && <Lashes d={LEFT_LASHES + RIGHT_LASHES} />}
    </>
  ),
  wink: ({ hasLashes }) => (
    <>
      <OpenEye x={77} />
      <ClosedEye d="M112 108C116 100 128 100 132 108" />
      {hasLashes && <Lashes d={LEFT_LASHES} />}
    </>
  ),
  happy: ({ hasLashes }) => (
    <>
      <ClosedEye d="M68 107C72 98 84 98 88 107M112 107C116 98 128 98 132 107" />
      {hasLashes && <Lashes d="M68 107L63 105M132 107L137 105" />}
    </>
  ),
  calm: ({ hasLashes }) => (
    <>
      <ClosedEye d="M68 104C72 112 84 112 88 104M112 104C116 112 128 112 132 104" />
      {hasLashes && <Lashes d="M69 106L64 109M131 106L136 109" />}
    </>
  ),
} satisfies Record<string, Eyes>;

export const MOUTHS = {
  open: (
    <path
      fill="#ee7d80"
      strokeWidth="3"
      d="M90 118C96 120 104 120 110 118C111 128 107 133 100 133C93 133 89 128 90 118Z"
    />
  ),
  smile: <path fill="none" strokeWidth="3.4" d="M91 121C95 127 105 127 109 121" />,
  cat: <path fill="none" strokeWidth="3.2" d="M89 120C90 126 98 126 100 120C102 126 110 126 111 120" />,
  smirk: <path fill="none" strokeWidth="3.4" d="M93 124C99 126 106 124 110 119" />,
};
