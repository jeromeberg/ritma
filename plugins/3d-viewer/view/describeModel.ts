import type { Model } from "./model.ts";

const length = new Intl.NumberFormat("en", { maximumSignificantDigits: 4 });
const amount = new Intl.NumberFormat("en");

export function describeModel({ size, unit, triangles }: Pick<Model, "size" | "unit" | "triangles">): string {
  const lengths = [size.x, size.y, size.z].map((side) => length.format(side)).join(" × ");
  const dimensions = unit ? `${lengths} ${unit}` : `${lengths} (the file names no unit)`;
  return `${dimensions}, ${triangles > 0 ? `${amount.format(triangles)} triangles` : "points only"}`;
}
