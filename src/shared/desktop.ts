import type { ControlState } from "./live.ts";

export const DESKTOP_WIDTH = 1280;
export const DESKTOP_HEIGHT = 800;
export const DESKTOP_MEMORY_MB = 1024;

export type DesktopState = ControlState & { modelSeesImages: boolean; memoryProblem: string | null };
