export interface CloseMatch {
  score: number;
  positions: number[];
}

export type Scorer = (text: string, positions: number[]) => number;

export interface CloseContext {
  distances: Map<string, number>;
}

const MAX_PIECE_TRIES = 400;
const PIECE_BONUS = 15;
const TYPO_MIN_LENGTH = 5;
const TWO_TYPOS_FROM = 9;
const TYPO_PENALTY = 20;

/**
 * Starts the shared state for one search's close matches, so a typo
 * check between the same typed word and the same word in a page is only
 * computed once across all pages.
 */
export function closeContext(): CloseContext {
  return { distances: new Map() };
}

/**
 * Tells whether a character is a letter or digit.
 */
function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  const code = ch.charCodeAt(0);
  if (code < 128) return (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
  return /[\p{L}\p{N}]/u.test(ch);
}

/**
 * Tells whether position i starts a word or a camelCase hump.
 */
function isStart(text: string, i: number): boolean {
  if (!isWordChar(text[i])) return false;
  if (i === 0 || !isWordChar(text[i - 1])) return true;
  const prev = text[i - 1];
  return prev === prev.toLowerCase() && prev !== prev.toUpperCase() && text[i] !== text[i].toLowerCase();
}

/**
 * Word-start pieces: a lowercase term split into pieces that each begin a
 * word or camelCase hump, in order, such as "nrktv" for NRK TV or "bfe" for
 * Blender Fusion Elite. Needs 3 letters or more and no capitals, since
 * capitals already mean word starts in an exact match. Tries every split
 * and prefers the one starting the most words, so "bfe" ranks Blender
 * Fusion Elite above "bird feeder".
 */
function wordStartPieces(term: string, text: string, score: Scorer): CloseMatch | null {
  const t = term.toLowerCase();
  if (t.length < 3 || t !== term) return null;
  const lower = text.toLowerCase();
  if (!lower.includes(t[0])) return null;
  const starts: number[] = [];
  for (let i = 0; i < text.length; i++) if (isStart(text, i)) starts.push(i);
  let tries = 0;
  let best: CloseMatch | null = null;
  const walk = (i: number, from: number, positions: number[], pieces: number): void => {
    if (i === t.length) {
      const value = score(text, positions) + PIECE_BONUS * pieces;
      if (!best || value > best.score) best = { score: value, positions: [...positions] };
      return;
    }
    if (++tries > MAX_PIECE_TRIES) return;
    for (const at of starts) {
      if (at < from) continue;
      let len = 0;
      while (i + len < t.length && lower[at + len] === t[i + len]) len++;
      for (; len >= 1; len--) walk(i + len, at + len, [...positions, ...Array.from({ length: len }, (_, k) => at + k)], pieces + 1);
    }
  };
  walk(0, 0, [], 0);
  return best;
}

/**
 * Capital pieces in any order: each piece of a term with capitals, such as
 * "pre" and "Ali" in "preAli", appears somewhere in the text, case
 * ignored. Every piece needs 2 letters or more, so "BFE" cannot match any
 * text that merely has a b, an f and an e.
 */
function piecesAnyOrder(term: string, text: string, score: Scorer): CloseMatch | null {
  const pieces = term.split(/(?=\p{Lu})/u).filter(Boolean);
  if (pieces.length < 2 || pieces.some((p) => p.length < 2)) return null;
  const lower = text.toLowerCase();
  const positions = new Set<number>();
  for (const piece of pieces) {
    const at = lower.indexOf(piece.toLowerCase());
    if (at === -1) return null;
    for (let i = 0; i < piece.length; i++) positions.add(at + i);
  }
  const sorted = [...positions].sort((a, b) => a - b);
  return { score: score(text, sorted), positions: sorted };
}

/**
 * Counts the edits (insert, delete, change, swap of neighbours) between
 * two short strings.
 */
export function editDistance(a: string, b: string): number {
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let d = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      row.push(d);
    }
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

/**
 * A typo: a term of 5 or more letters is one edit (two from 9 letters)
 * from a word in the text, or from the start of one, with the same first
 * letter. Distances are remembered in the search's context.
 */
function typoMatch(term: string, text: string, score: Scorer, ctx: CloseContext): CloseMatch | null {
  const t = term.toLowerCase();
  if (t.length < TYPO_MIN_LENGTH) return null;
  const allowed = t.length >= TWO_TYPOS_FROM ? 2 : 1;
  if (!text.toLowerCase().includes(t[0])) return null;
  let best: CloseMatch | null = null;
  for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const word = m[0].toLowerCase();
    if (word[0] !== t[0]) continue;
    const at = m.index ?? 0;
    for (let len = t.length - allowed; len <= t.length + allowed; len++) {
      if (len < TYPO_MIN_LENGTH - 1 || len > word.length) continue;
      const part = word.slice(0, len);
      const key = `${t}\u0000${part}`;
      let dist = ctx.distances.get(key);
      if (dist === undefined) {
        dist = editDistance(t, part);
        ctx.distances.set(key, dist);
      }
      if (dist === 0 || dist > allowed) continue;
      const positions = Array.from({ length: len }, (_, i) => at + i);
      const value = score(text, positions) - TYPO_PENALTY * dist;
      if (!best || value > best.score) best = { score: value, positions };
    }
  }
  return best;
}

/**
 * Finds the best close match for a typed word that is not in the text as
 * typed: word-start pieces, capital pieces in any order, or a typo.
 * Returns null when none fits.
 */
export function closeMatch(term: string, text: string, score: Scorer, ctx: CloseContext): CloseMatch | null {
  let best: CloseMatch | null = null;
  for (const m of [wordStartPieces(term, text, score), piecesAnyOrder(term, text, score), typoMatch(term, text, score, ctx)]) {
    if (m && (!best || m.score > best.score)) best = m;
  }
  return best;
}
