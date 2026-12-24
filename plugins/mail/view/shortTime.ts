export function shortTime(date: string, locale?: string): string {
  const time = new Date(date);
  const now = new Date();
  if (time.toDateString() === now.toDateString()) return time.toLocaleTimeString(locale, { timeStyle: "short" });
  return time.toLocaleDateString(
    locale,
    time.getFullYear() === now.getFullYear() ? { day: "numeric", month: "short" } : { dateStyle: "short" },
  );
}
