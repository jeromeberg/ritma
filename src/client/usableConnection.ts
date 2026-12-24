import type { Connection } from "../shared/types.ts";

export const isUsable = ({ connected, needsKey, hasKey }: Connection) => connected && (hasKey || !needsKey);
