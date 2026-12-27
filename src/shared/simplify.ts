export const simplify = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
