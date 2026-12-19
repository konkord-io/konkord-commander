import type { ResultItem } from "./types";

export const ACTIONS_GROUP = "Actions";

export interface GroupCount {
  group: string;
  text: string | null;
}

/**
 * Tells how many pages a result row stands for: a stack or tab group row
 * counts as the pages or tabs it holds, any other row as one.
 */
function rowWeight(item: ResultItem): number {
  return item.stack ? item.stack.count : 1;
}

/**
 * Works out the count each group header shows, one entry per header in
 * the order the headers appear (a header starts wherever the group of the
 * rows changes). A group a source cut short gives its whole size in
 * groupTotal on its rows, which is shown as it is. Any other group counts
 * its rows (the pages inside a stack or tab group, not the stack's own
 * rows once opened). When the source has more to load, the last group is
 * still growing, so its count is the number loaded so far with a plus,
 * such as "50+". The Actions group has no count (text is null).
 */
export function groupCounts(items: ResultItem[], more: boolean): GroupCount[] {
  const out: GroupCount[] = [];
  let open: { group: string; count: number; total?: number } | null = null;
  const close = (last: boolean): void => {
    if (!open) return;
    const text =
      open.group === ACTIONS_GROUP ? null : open.total !== undefined ? String(open.total) : last && more ? `${open.count}+` : String(open.count);
    out.push({ group: open.group, text });
    open = null;
  };
  let previous: string | undefined;
  for (const item of items) {
    if (item.group && item.group !== previous) {
      close(false);
      open = { group: item.group, count: 0, total: item.groupTotal };
    }
    previous = item.group;
    if (open && item.group && !item.inStack) open.count += rowWeight(item);
  }
  close(true);
  return out;
}
