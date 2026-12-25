export const ONLY_FOR_AGENTS = { ui: { visibility: ["model"] } };
export const ONLY_FOR_THE_SCREEN = { ui: { visibility: ["app"] } };

export const say = (text: string) => ({ content: [{ type: "text" as const, text }] });
export const answer = (result: object) => ({ content: [], structuredContent: { ...result } });
export const answerRemembered = (remembered: object | undefined) => answer({ remembered: remembered ?? null });
export const count = (amount: number, noun: string) => `${amount} ${noun}${amount === 1 ? "" : "s"}`;
