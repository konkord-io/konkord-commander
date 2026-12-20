export interface RowBox {
  top: number;
  bottom: number;
}

const SVG_NS = "http://www.w3.org/2000/svg";
const ROW_RADIUS = 10;
const STROKE = 1.5;
const DOT_STEP = 8;
const ROW_GAP = 2;

/**
 * Groups picked rows, given top to bottom, into runs of rows that follow
 * each other (no further apart than the 2px row gap, plus a pixel of
 * rounding), as [first, last] index pairs. A group header or the gap
 * under a stack splits a run.
 */
export function pickRuns(boxes: RowBox[]): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  boxes.forEach((box, i) => {
    const last = runs[runs.length - 1];
    if (last && box.top - boxes[last[1]].bottom <= ROW_GAP + 1) last[1] = i;
    else runs.push([i, i]);
  });
  return runs;
}

/**
 * Picks the length of one dot plus its gap for a rounded outline of the
 * given size, close to step, that fits a whole number of times around it,
 * so the moving dots loop without a seam.
 */
export function dashStep(width: number, height: number, radius: number, step = DOT_STEP): number {
  const r = Math.min(radius, width / 2, height / 2);
  const perimeter = 2 * (width + height - 4 * r) + 2 * Math.PI * r;
  return perimeter / Math.max(1, Math.round(perimeter / step));
}

/**
 * Draws a dotted outline, whose dots move around it, around each run of
 * picked rows in list, and marks the rows of a run that join the row above
 * (bp-pick-up) or below (bp-pick-down), so the run reads as one band.
 * Removes the outline when nothing is picked. Coordinates are taken from
 * the rows as drawn, so rows inside an open stack's card count too.
 */
export function drawPickOutlines(list: HTMLElement): void {
  list.querySelector(":scope > .bp-pick-outline")?.remove();
  const rows = Array.from(list.querySelectorAll<HTMLElement>(".bp-row"));
  for (const row of rows) row.classList.remove("bp-pick-up", "bp-pick-down");
  const picked = rows.filter((row) => row.classList.contains("bp-picked") && row.offsetParent !== null);
  if (picked.length === 0) return;
  const origin = list.getBoundingClientRect();
  const boxes = picked.map((row) => row.getBoundingClientRect());
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "bp-pick-outline");
  svg.setAttribute("aria-hidden", "true");
  svg.style.height = `${list.scrollHeight}px`;
  for (const [first, last] of pickRuns(boxes)) {
    for (let i = first; i <= last; i++) {
      picked[i].classList.toggle("bp-pick-up", i > first);
      picked[i].classList.toggle("bp-pick-down", i < last);
    }
    const half = STROKE / 2;
    const x = boxes[first].left - origin.left - list.clientLeft + list.scrollLeft + half;
    const y = boxes[first].top - origin.top - list.clientTop + list.scrollTop + half;
    const width = boxes[first].width - STROKE;
    const height = boxes[last].bottom - boxes[first].top - STROKE;
    const radius = ROW_RADIUS - half;
    const step = dashStep(width, height, radius);
    const rect = document.createElementNS(SVG_NS, "rect");
    for (const [name, value] of Object.entries({ x, y, width, height, rx: radius, ry: radius })) rect.setAttribute(name, String(value));
    rect.style.strokeDasharray = `${step / 2} ${step / 2}`;
    rect.style.setProperty("--bp-dot-step", `${step}px`);
    svg.append(rect);
  }
  list.append(svg);
}
