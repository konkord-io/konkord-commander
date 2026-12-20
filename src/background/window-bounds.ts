export interface WindowBounds {
  left?: number;
  top?: number;
  height: number;
}

export interface ParentWindow {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
}

const DEFAULT_HEIGHT = 480;

/**
 * Places the fallback palette window over the browser window it opens from,
 * the way the overlay palette sits on a page: centred, a tenth of the way
 * down, and as tall as the overlay can grow there (80% of the window, at
 * least 360px, at most 90% less 8px). Without a known browser window it is
 * 480px tall and Chrome places it.
 */
export function fallbackWindowBounds(parent: ParentWindow | null | undefined, width: number): WindowBounds {
  if (parent?.height == null) return { height: DEFAULT_HEIGHT };
  const h = parent.height;
  const height = Math.round(Math.min(Math.max(360, h * 0.8), h * 0.9 - 8));
  const left = parent.left != null && parent.width != null ? Math.round(parent.left + (parent.width - width) / 2) : undefined;
  const top = parent.top != null ? Math.round(parent.top + h * 0.1) : undefined;
  return { left, top, height };
}

/**
 * Gives the left edge that keeps a window centred where it is when its width
 * changes to the given one, so switching the Width setting in the fallback
 * window grows or shrinks it evenly on both sides. Without a known position
 * or width it leaves the left edge to Chrome.
 */
export function recentredLeft(current: ParentWindow, width: number): number | undefined {
  if (current.left == null || current.width == null) return undefined;
  return Math.round(current.left + (current.width - width) / 2);
}
