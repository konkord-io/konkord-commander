import { splitTerms } from "../shared/fuzzy";
import type { SearchResult } from "../shared/types";

const MAX_TRIES = 4;

/**
 * Lists the ways to put one space into a typed word with capitals inside
 * it, before each inner capital, such as "AliEx Vi" and "Ali ExVi" for
 * "AliExVi", keeping the other words as typed.
 */
export function spaceVariants(query: string): string[] {
  const terms = splitTerms(query);
  const out: string[] = [];
  terms.forEach((term, k) => {
    const parts = term.split(/(?=\p{Lu})/u).filter(Boolean);
    for (let cut = parts.length - 1; cut >= 1; cut--) {
      const split = `${parts.slice(0, cut).join("")} ${parts.slice(cut).join("")}`;
      out.push([...terms.slice(0, k), split, ...terms.slice(k + 1)].join(" "));
    }
  });
  return out.slice(0, MAX_TRIES);
}

/**
 * Finds a version of a query that matches nothing with one space added
 * before a capital (see spaceVariants) that finds something as typed, so
 * the empty list can suggest it: each word is matched on its own, so
 * "AliEx Vi" can find the title in one word and the address in the other.
 * Gives undefined when no such version finds anything.
 */
export async function spaceHint(query: string, search: (query: string) => Promise<SearchResult>): Promise<string | undefined> {
  for (const variant of spaceVariants(query)) {
    const { items } = await search(variant);
    if (items.some((i) => !i.close)) return variant;
  }
  return undefined;
}
