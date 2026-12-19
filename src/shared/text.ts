/**
 * Says how many of something there are, with the singular or plural word:
 * "1 page", "3 pages", or with an irregular plural, "2 matches".
 */
export function quantity(n: number, word: string, plural = `${word}s`): string {
  return `${n} ${n === 1 ? word : plural}`;
}
