/**
 * Says how many of something there are, with the singular or plural word:
 * "1 page", "3 pages", or with an irregular plural, "2 matches".
 */
export function quantity(n: number, word: string, plural = `${word}s`): string {
  return `${n} ${n === 1 ? word : plural}`;
}

/**
 * Says how long ago something happened, in the shortest natural words:
 * "just now", "2 min ago", "3 h ago" or "4 days ago".
 */
export function timeAgo(time: number, now: number = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - time) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return quantity(Math.floor(hours / 24), "day") + " ago";
}
