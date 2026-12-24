const LIGHT_FROM = 0.4;
const WEIGHTS = [0.2126, 0.7152, 0.0722];

export function contrastOf(color: string): string {
  const luminance = WEIGHTS.reduce(
    (sum, weight, index) => sum + weight * (parseInt(color.slice(1 + index * 2, 3 + index * 2), 16) / 255) ** 2.2,
    0,
  );
  return luminance > LIGHT_FROM ? "#1a1f2c" : "#ffffff";
}
