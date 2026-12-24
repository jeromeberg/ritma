export type Point = readonly [x: number, y: number];
type Ellipse = { x: number; y: number; width: number; height: number };

export function pointsAround({ x, y, width, height }: Ellipse, from: number, to: number, count: number): Point[] {
  return Array.from({ length: count + 1 }, (_, index) => {
    const angle = ((from + ((to - from) * index) / count) * Math.PI) / 180;
    return [Math.round(x + (width / 2) * Math.cos(angle)), Math.round(y + (height / 2) * Math.sin(angle))];
  });
}

export const bumpsThrough = (points: readonly Point[], radius: number) =>
  points.map(([x, y]) => `A${radius} ${radius} 0 0 1 ${x} ${y}`).join("");

export const cloud = (ellipse: Ellipse, bumps: number, radius: number) => {
  const [[x, y], ...others] = pointsAround(ellipse, 0, 360, bumps) as [Point, ...Point[]];
  return `M${x} ${y}${bumpsThrough(others, radius)}Z`;
};
