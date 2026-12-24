import type { ScreenFile } from "./readParams.ts";

const KEEP_FOR = 60_000;

export function offerDownload({ name, data }: ScreenFile) {
  if (!navigator.userActivation.isActive) throw new Error("A download can only start right after a click");
  const url = URL.createObjectURL(new Blob([data], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), KEEP_FOR);
}
