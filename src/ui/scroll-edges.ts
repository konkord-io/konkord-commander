/** Which ends of a scrolling list have rows hidden beyond them. */
export interface ScrollEdges {
  up: boolean;
  down: boolean;
}

/**
 * Tells whether a list scrolled to `scrollTop` has rows hidden above or
 * below it. One pixel of slack absorbs fractional scroll positions.
 */
export function scrollEdges(scrollTop: number, clientHeight: number, scrollHeight: number): ScrollEdges {
  return { up: scrollTop > 1, down: scrollTop + clientHeight < scrollHeight - 1 };
}

/**
 * Keeps the palette's fade mask in step with a scrolling list. Sets
 * `--bp-edge-top` and `--bp-edge-bottom` to transparent where rows are
 * hidden, and `--bp-stick` to how far the stuck group header reaches: the
 * mask hides everything above that line and fades the rows just below it.
 * Because the mask also hides the stuck header itself, a copy of it floats
 * over the list, outside the mask, so headers need no background of their
 * own and the panel stays one colour. When `boxSelector` is given, a box
 * (an open stack's card) whose first row has scrolled up under that line
 * gets the same treatment: a copy of that row floats just below the group
 * header until the box's end pushes it away, and clicking the copy clicks
 * the row. Updates on scroll, on new content, on selection changes and on
 * resize; returns a function that stops watching.
 */
export function watchScrollEdges(list: HTMLElement, headerSelector: string, boxSelector?: string): () => void {
  const float = document.createElement("div");
  float.setAttribute("aria-hidden", "true");
  float.hidden = true;
  let boxFloat: HTMLElement | null = null;
  let boxHead: HTMLElement | null = null;

  const update = (): void => {
    const { up, down } = scrollEdges(list.scrollTop, list.clientHeight, list.scrollHeight);
    const box = list.getBoundingClientRect();
    let stuck: HTMLElement | null = null;
    if (up && !list.hidden) {
      for (const header of list.querySelectorAll<HTMLElement>(headerSelector)) {
        if (header.getBoundingClientRect().top <= box.top + 1) stuck = header;
      }
    }
    const stick = stuck ? Math.max(0, stuck.getBoundingClientRect().bottom - box.top) : 0;
    const boxStick = up && !list.hidden ? showBoxFloat(box, stick) : 0;
    list.style.setProperty("--bp-edge-top", up ? "transparent" : "#000");
    list.style.setProperty("--bp-edge-bottom", down ? "transparent" : "#000");
    list.style.setProperty("--bp-stick", `${Math.round(Math.max(stick, boxStick))}px`);
    showFloat(stuck, box);
    if (!boxStick) hideBoxFloat();
  };

  const hideBoxFloat = (): void => {
    boxFloat?.remove();
    boxFloat = null;
    boxHead = null;
  };

  const showBoxFloat = (box: DOMRect, stick: number): number => {
    const parent = list.parentElement;
    if (!boxSelector || !parent) return 0;
    const line = box.top + stick;
    for (const card of list.querySelectorAll<HTMLElement>(boxSelector)) {
      const head = card.querySelector<HTMLElement>(".bp-row");
      if (!head) continue;
      const at = card.getBoundingClientRect();
      const headAt = head.getBoundingClientRect();
      if (headAt.top >= line - 1 || at.bottom <= line + headAt.height) continue;
      const top = Math.min(line, at.bottom - headAt.height);
      const origin = parent.getBoundingClientRect();
      const copy = head.cloneNode(true) as HTMLElement;
      copy.removeAttribute("id");
      copy.removeAttribute("role");
      copy.classList.add("bp-stack-float");
      copy.setAttribute("aria-hidden", "true");
      copy.style.top = `${top - origin.top}px`;
      copy.style.left = `${headAt.left - origin.left}px`;
      copy.style.width = `${headAt.width}px`;
      copy.addEventListener("mousedown", (e) => e.preventDefault());
      copy.addEventListener("click", () => boxHead?.click());
      if (boxFloat) boxFloat.replaceWith(copy);
      else parent.append(copy);
      boxFloat = copy;
      boxHead = head;
      return top + headAt.height - box.top;
    }
    return 0;
  };

  const showFloat = (stuck: HTMLElement | null, box: DOMRect): void => {
    const parent = list.parentElement;
    if (!stuck || !parent) {
      float.hidden = true;
      return;
    }
    if (float.parentElement !== parent) parent.append(float);
    const at = stuck.getBoundingClientRect();
    const origin = parent.getBoundingClientRect();
    float.className = `${stuck.className} bp-group-float`;
    float.replaceChildren(...Array.from(stuck.childNodes, (node) => node.cloneNode(true)));
    float.style.paddingTop = getComputedStyle(stuck).paddingTop;
    float.style.top = `${at.top - origin.top}px`;
    float.style.left = `${box.left - origin.left}px`;
    float.style.width = `${list.clientWidth}px`;
    float.hidden = false;
  };

  const mutations = new MutationObserver(update);
  const resizes = new ResizeObserver(update);
  list.addEventListener("scroll", update, { passive: true });
  mutations.observe(list, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "aria-selected"] });
  resizes.observe(list);
  update();
  return () => {
    list.removeEventListener("scroll", update);
    mutations.disconnect();
    resizes.disconnect();
    float.remove();
    hideBoxFloat();
  };
}
