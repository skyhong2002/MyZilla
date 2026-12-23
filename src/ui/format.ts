// Timestamps in the interface stop at minutes; seconds are noise for people.
export const minuteFormat: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
};
// Show percent-encoded URLs (e.g. Chinese paths) in readable form; links keep the original.
export function displayUrl(url: string) {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}
const startOfDay = (n: number) => new Date(n).setHours(0, 0, 0, 0);
// Recent days read as words; older ones as a date without a needless year.
export function dayLabel(n: number, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(n)) / 86400000);
  if (days === 0) return "今天";
  if (days === 1) return "昨天";
  const sameYear = new Date(n).getFullYear() === new Date(now).getFullYear();
  return new Date(n).toLocaleDateString("zh-TW", {
    ...(sameYear ? {} : { year: "numeric" }),
    month: "long",
    day: "numeric",
  });
}
export const clockTime = (n: number) =>
  new Date(n).toLocaleTimeString("zh-TW", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
export const recentTime = (n: number) => `${dayLabel(n)} ${clockTime(n)}`;
// A short address for scanning; the full one stays in the link and its tooltip.
export function shortUrl(url: string) {
  return displayUrl(url)
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/\/$/, "");
}
