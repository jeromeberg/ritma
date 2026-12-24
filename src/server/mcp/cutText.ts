export const MAX_RESULT_CHARACTERS = 50_000;

export const cutText = (text: string, limit = MAX_RESULT_CHARACTERS): string =>
  text.length > limit ? `${text.slice(0, limit)}\n[cut]` : text;
