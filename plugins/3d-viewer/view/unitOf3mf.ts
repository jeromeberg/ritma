import { unzipSync } from "three/addons/libs/fflate.module.js";

const SHORT: Record<string, string> = {
  micron: "µm",
  millimeter: "mm",
  centimeter: "cm",
  meter: "m",
  inch: "in",
  foot: "ft",
};
const MODEL_FILE = /^\/?3D\/[^/]+\.model$/i;
const START = 4_096;

export function unitOf3mf(data: ArrayBuffer): string {
  const [model] = Object.values(unzipSync(new Uint8Array(data), { filter: ({ name }) => MODEL_FILE.test(name) }));
  const start = new TextDecoder().decode(model?.subarray(0, START));
  return SHORT[/<model[^>]*\sunit="(\w+)"/.exec(start)?.[1] ?? "millimeter"] ?? "mm";
}
