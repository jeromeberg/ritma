export const isEmpty = (value: unknown): boolean =>
  value === undefined ||
  value === "" ||
  value === false ||
  (typeof value === "object" && value !== null && Object.keys(value).length === 0);

export const withoutEmpty = (value: object) =>
  Object.fromEntries(Object.entries(value).filter(([, item]) => !isEmpty(item)));
