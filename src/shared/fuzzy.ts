import { closeContext, closeMatch, type CloseContext } from "./close-match";

export interface FuzzyMatch {
  score: number;
  positions: number[];
}

export interface FuzzyField {
  text: string;
  weight: number;
}

export interface FieldsMatch {
  score: number;
  positions: number[][];
  close?: boolean;
}

interface TextView {
  text: string;
  from: number[];
  to: number[];
}

const SCORE_MATCH = 16;
const BONUS_BOUNDARY = 10;
const BONUS_CAMEL = 7;
const BONUS_CONSECUTIVE = 8;
const BONUS_FIRST_CHAR = 6;
const PENALTY_GAP_START = 3;
const PENALTY_GAP_EXTENSION = 1;
const MAX_GAP_PENALTY = 12;
const PENALTY_LEADING = 0.4;
const MAX_LEADING_PENALTY = 12;
const PENALTY_PIECE = 12;
const PENALTY_TAIL = 1;
const MAX_TAIL_PENALTY = 15;
const MAX_OCCURRENCES = 50;
const BONUS_WHOLE_WORD = 8;
export const CLOSE_WHEN_FEWER = 3;
export const CLOSE_LIMIT = 5;
const VIEW_CACHE_SIZE = 20000;
const WEB_PREFIX = /^https?:\/\/(www\.)?/i;
const PLAIN = /^[\x20-\x7e]*$/;
const SPECIAL_LETTERS: Record<string, string> = {
  ø: "o", Ø: "O", æ: "ae", Æ: "Ae", œ: "oe", Œ: "Oe", ß: "ss", đ: "d", Đ: "D", ł: "l", Ł: "L", þ: "th", Þ: "Th", ð: "d", Ð: "D",
};
const views = new Map<string, TextView | null>();

/**
 * Spells one character without accents, the way it is usually typed on
 * an English keyboard: "ø" as "o", "æ" as "ae", "é" as "e". Characters
 * that have no plain spelling stay as they are.
 */
function foldChar(ch: string): string {
  const special = SPECIAL_LETTERS[ch];
  if (special) return special;
  const plain = ch.normalize("NFD").replace(/\p{M}/gu, "");
  return plain || ch;
}

/**
 * Folds the accents out of a typed word, so "Elkjøp" and "elkjop" search
 * the same.
 */
export function foldQuery(query: string): string {
  if (PLAIN.test(query)) return query;
  return [...query].map(foldChar).join("");
}

/**
 * Decodes the percent escapes of one letter, such as "%C3%A6" into "æ",
 * or gives null when they are not one valid letter.
 */
function decodeLetter(escapes: string): string | null {
  try {
    const ch = decodeURIComponent(escapes);
    return [...ch].length === 1 ? ch : null;
  } catch {
    return null;
  }
}

/**
 * Decodes the percent escapes in a web address into the letters they
 * stand for, one UTF-8 letter at a time, and calls emit with each letter
 * and the range of the original text it came from. Escapes that do not
 * decode stay as typed.
 */
function decodeEscapes(text: string, start: number, emit: (ch: string, from: number, to: number) => void): void {
  let i = start;
  while (i < text.length) {
    if (text[i] === "%" && /^%[0-9a-f]{2}/i.test(text.slice(i, i + 3))) {
      const lead = parseInt(text.slice(i + 1, i + 3), 16);
      const bytes = lead < 0x80 ? 1 : lead >= 0xf0 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc0 ? 2 : 0;
      const end = i + bytes * 3;
      const ch = bytes > 0 ? decodeLetter(text.slice(i, end)) : null;
      if (ch) {
        emit(ch, i, end);
        i = end;
        continue;
      }
    }
    const ch = String.fromCodePoint(text.codePointAt(i) ?? 0);
    emit(ch, i, i + ch.length);
    i += ch.length;
  }
}

/**
 * Builds the text as search reads it, with a map back to the original
 * for highlighting: accents folded (Elkjøp reads as Elkjop), and in a web
 * address "https://" and "www." left out and percent escapes read as
 * their letters. Returns null when the text reads as it is, which is the
 * common case and costs nothing to keep.
 */
function viewOf(text: string): TextView | null {
  const web = WEB_PREFIX.exec(text);
  if (!web && PLAIN.test(text)) return null;
  const cached = views.get(text);
  if (cached !== undefined) return cached;
  let out = "";
  const from: number[] = [];
  const to: number[] = [];
  decodeEscapes(text, web ? web[0].length : 0, (ch, a, b) => {
    for (const unit of foldChar(ch)) {
      out += unit;
      from.push(a);
      to.push(b);
    }
  });
  const view = { text: out, from, to };
  if (views.size >= VIEW_CACHE_SIZE) views.clear();
  views.set(text, view);
  return view;
}

/**
 * Maps positions in a text's read view back to the original text, so the
 * highlight covers what the reader sees, such as the whole "%C3%A6" for
 * a matched "æ".
 */
function toOriginal(view: TextView | null, positions: number[]): number[] {
  if (!view) return positions;
  const out = new Set<number>();
  for (const p of positions) for (let i = view.from[p]; i < view.to[p]; i++) out.add(i);
  return [...out].sort((a, b) => a - b);
}

/**
 * Tells whether a character is a letter or digit, so word boundaries can be
 * detected after separators such as spaces, slashes, dots and dashes.
 */
function isWordChar(ch: string): boolean {
  return /[\p{L}\p{N}]/u.test(ch);
}

/**
 * Computes the bonus a matched character earns from its position in the
 * original text: start of string and start of word score highest, then a
 * camelCase hump.
 */
function positionBonus(text: string, i: number): number {
  if (i === 0) return BONUS_BOUNDARY;
  const prev = text[i - 1];
  const cur = text[i];
  if (!isWordChar(prev) && isWordChar(cur)) return BONUS_BOUNDARY;
  if (prev === prev.toLowerCase() && prev !== prev.toUpperCase() && cur !== cur.toLowerCase()) {
    return BONUS_CAMEL;
  }
  return 0;
}

/**
 * Scores a fixed set of matched positions, fzf-style: every hit earns a base
 * score plus a boundary or camelCase bonus, characters in a consecutive run
 * inherit the bonus of the run's first character, gaps cost a start penalty
 * plus a per-character penalty, every further piece that starts mid-word
 * costs points (pieces at word starts and camelCase humps are abbreviations
 * and stay free), a late start costs points, text after the last match costs
 * points (so the shortest text ending where the query ends wins, such as a
 * site's own URL over its subpages), and shorter texts win ties.
 */
function scorePositions(text: string, positions: number[]): number {
  let score = 0;
  let runBonus = 0;
  for (let k = 0; k < positions.length; k++) {
    const p = positions[k];
    const own = positionBonus(text, p);
    if (k > 0 && p === positions[k - 1] + 1) {
      score += SCORE_MATCH + Math.max(own, runBonus, BONUS_CONSECUTIVE);
      continue;
    }
    runBonus = own;
    score += SCORE_MATCH + own;
    if (k === 0) {
      score += p === 0 ? BONUS_FIRST_CHAR : 0;
    } else {
      const gap = p - positions[k - 1] - 1;
      score -= Math.min(PENALTY_GAP_START + (gap - 1) * PENALTY_GAP_EXTENSION, MAX_GAP_PENALTY);
      if (own === 0) score -= PENALTY_PIECE;
    }
  }
  score -= Math.min(positions[0] * PENALTY_LEADING, MAX_LEADING_PENALTY);
  score -= Math.min((text.length - 1 - positions[positions.length - 1]) * PENALTY_TAIL, MAX_TAIL_PENALTY);
  score -= text.length * 0.01;
  return score;
}

/**
 * Finds every place the term appears as-is in the text (case ignored) and
 * keeps the best: a whole word beats the start of a word, which beats a
 * camelCase hump, which beats the middle of a word; then earlier and
 * shorter texts win, as scorePositions weighs them.
 */
function substringMatch(lowerText: string, text: string, lowerTerm: string): FuzzyMatch | null {
  let best: FuzzyMatch | null = null;
  let tried = 0;
  for (let at = lowerText.indexOf(lowerTerm); at !== -1 && tried < MAX_OCCURRENCES; at = lowerText.indexOf(lowerTerm, at + 1), tried++) {
    const positions = Array.from({ length: lowerTerm.length }, (_, i) => at + i);
    const end = at + lowerTerm.length;
    const wholeWord = positionBonus(text, at) === BONUS_BOUNDARY && (end >= text.length || !isWordChar(text[end]));
    const score = scorePositions(text, positions) + (wholeWord ? BONUS_WHOLE_WORD : 0);
    if (!best || score > best.score) best = { score, positions };
  }
  return best;
}

/**
 * Splits a term with capitals into its humps: each capital starts a new
 * piece together with the letters typed after it, such as "BuCa" into "Bu"
 * and "Ca", or "gR" into "g" and "R".
 */
function humpsOf(term: string): string[] {
  return term.split(/(?=\p{Lu})/u).filter(Boolean);
}

/**
 * Matches the humps of a term in order, IntelliJ-style: every hump must
 * start a word or a camelCase hump in the text and continue there as
 * typed, so "BFE" finds Blender Fusion Elite and "BuCa" finds ID. Buzz
 * Cargo. Tries the possible starts (up to a cap) and keeps the best.
 */
function humpMatch(lowerText: string, text: string, humps: string[]): FuzzyMatch | null {
  const lower = humps.map((h) => h.toLowerCase());
  const starts: number[] = [];
  for (let i = 0; i < text.length; i++) if (isWordChar(text[i]) && positionBonus(text, i) > 0) starts.push(i);
  let best: FuzzyMatch | null = null;
  let tried = 0;
  const walk = (k: number, from: number, positions: number[]): void => {
    if (tried >= MAX_OCCURRENCES) return;
    if (k === lower.length) {
      tried++;
      const score = scorePositions(text, positions);
      if (!best || score > best.score) best = { score, positions: [...positions] };
      return;
    }
    for (const at of starts) {
      if (at < from || !lowerText.startsWith(lower[k], at)) continue;
      walk(k + 1, at + lower[k].length, [...positions, ...Array.from({ length: lower[k].length }, (_, i) => at + i)]);
    }
  };
  walk(0, 0, []);
  return best;
}

/**
 * Matches one typed word against a text. A word in lowercase must appear
 * as-is (case ignored). A word with capitals matches either as-is, such as
 * "VG" in "Forsiden - VG", or as word starts, IntelliJ CamelHumps-style:
 * each capital and the letters after it begin a word or camelCase hump, in
 * order, such as "BFE" for Blender Fusion Elite. Letters are never picked
 * from the middles of other words, so every hit visibly contains what was
 * typed. Returns the best placement with its positions for highlighting,
 * or null when the word is not there.
 */
function matchAsTyped(query: string, text: string): FuzzyMatch | null {
  if (query.length === 0) return { score: 0, positions: [] };
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  if (lowerQuery.length > lowerText.length) return null;
  const plain = substringMatch(lowerText, text, lowerQuery);
  const humps = humpsOf(query);
  if (!/\p{Lu}/u.test(query) || humps.length < 2) return plain;
  const hump = humpMatch(lowerText, text, humps);
  if (!plain) return hump;
  if (!hump) return plain;
  return hump.score > plain.score ? hump : plain;
}

/**
 * Matches one typed word against a text, as described for matchAsTyped,
 * reading both without accents and reading a web address without
 * "https://", "www." and percent escapes. Positions point into the
 * original text.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const view = viewOf(text);
  const m = matchAsTyped(foldQuery(query), view ? view.text : text);
  return m && { score: m.score, positions: toOriginal(view, m.positions) };
}

/**
 * Finds a close match for a typed word that is not in the text as typed
 * (see closeMatch), on the same read view and scale as fuzzyMatch.
 */
function closeFieldMatch(query: string, text: string, ctx: CloseContext): FuzzyMatch | null {
  const view = viewOf(text);
  const m = closeMatch(foldQuery(query), view ? view.text : text, scorePositions, ctx);
  return m && { score: m.score, positions: toOriginal(view, m.positions) };
}

/**
 * Splits a free-text query into whitespace-separated terms, the unit that
 * multi-field matching requires to all be present (fzf-style AND).
 */
export function splitTerms(query: string): string[] {
  return query.trim().split(/\s+/).filter(Boolean);
}

/**
 * Matches every term against a set of weighted fields. Each term must hit at
 * least one field; it counts towards the field where its weighted score is
 * highest, and its positions are recorded there for highlighting. With a
 * close-match context, a term found in no field as typed may also hit as a
 * close match, and the result is marked close; "missedAsTyped" skips the
 * as-typed try when it is already known to fail, as for a one-word query
 * that found nothing. Returns null when any term matches no field.
 */
export function matchFields(terms: string[], fields: FuzzyField[], close?: CloseContext, missedAsTyped = false): FieldsMatch | null {
  const positions: Set<number>[] = fields.map(() => new Set<number>());
  let total = 0;
  let anyClose = false;
  for (const term of terms) {
    let best = missedAsTyped ? null : bestField(fields, (text) => fuzzyMatch(term, text));
    if (!best && close) {
      best = bestField(fields, (text) => closeFieldMatch(term, text, close));
      anyClose ||= !!best;
    }
    if (!best) return null;
    total += best.score;
    for (const p of best.positions) positions[best.field].add(p);
  }
  return {
    score: total,
    positions: positions.map((set) => [...set].sort((a, b) => a - b)),
    ...(anyClose ? { close: true } : {}),
  };
}

/**
 * Finds the field where a matcher scores best once weighted, with its
 * weighted score and positions, or null when it matches no field.
 */
function bestField(fields: FuzzyField[], match: (text: string) => FuzzyMatch | null): { field: number; score: number; positions: number[] } | null {
  let best: { field: number; score: number; positions: number[] } | null = null;
  fields.forEach((field, idx) => {
    const m = match(field.text);
    if (!m) return;
    const weighted = m.score * field.weight;
    if (!best || weighted > best.score) best = { field: idx, score: weighted, positions: m.positions };
  });
  return best;
}

export const TITLE_WEIGHT = 1;
export const URL_WEIGHT = 0.8;

export interface Ranked<T> {
  item: T;
  positions: number[][];
  score: number;
  close?: boolean;
}

export interface RankOptions<T> {
  limit?: number;
  tieBreak?: (a: T, b: T) => number;
  adjust?: (item: T, score: number) => number;
  close?: boolean;
}

/**
 * Ranks items by how well every term matches their weighted fields: drops
 * items where a term matches nothing, sorts best first, and returns each
 * item with its score and the match positions per field for highlighting.
 * "adjust" can change an item's score (such as pushing archived repos down),
 * "tieBreak" orders items with equal scores (negative puts the first
 * argument first), and "limit" keeps only the top results. When fewer than
 * 3 items match as typed, up to 5 close matches follow them, marked close
 * and never ranked above an exact match; "close: false" leaves them out.
 */
export function rankByFields<T>(
  items: T[],
  terms: string[],
  fields: (item: T) => FuzzyField[],
  opts: RankOptions<T> = {},
): Ranked<T>[] {
  const ranked: Ranked<T>[] = [];
  const missed: T[] = [];
  for (const item of items) {
    const m = matchFields(terms, fields(item));
    if (m) ranked.push({ item, positions: m.positions, score: opts.adjust ? opts.adjust(item, m.score) : m.score });
    else missed.push(item);
  }
  const order = (a: Ranked<T>, b: Ranked<T>): number => b.score - a.score || (opts.tieBreak ? opts.tieBreak(a.item, b.item) : 0);
  ranked.sort(order);
  const exact = opts.limit == null ? ranked : ranked.slice(0, opts.limit);
  if (opts.close === false || terms.length === 0 || ranked.length >= CLOSE_WHEN_FEWER) return exact;
  const room = Math.min(CLOSE_LIMIT, opts.limit == null ? CLOSE_LIMIT : opts.limit - exact.length);
  if (room <= 0) return exact;
  const ctx = closeContext();
  const close: Ranked<T>[] = [];
  for (const item of missed) {
    const m = matchFields(terms, fields(item), ctx, terms.length === 1);
    if (m?.close) close.push({ item, positions: m.positions, score: opts.adjust ? opts.adjust(item, m.score) : m.score, close: true });
  }
  close.sort(order);
  return [...exact, ...close.slice(0, room)];
}
