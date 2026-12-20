import { saveSettings, type Settings } from "../shared/settings";

type StepperKey = "dimPage" | "glow" | "transparency" | "historyAutostackMin";

const SAVE_DELAY_MS = 400;

/**
 * Reads a stepper's limits and step size from its data attributes.
 */
function limits(stepper: HTMLElement): { min: number; max: number; step: number } {
  return { min: Number(stepper.dataset.min), max: Number(stepper.dataset.max), step: Number(stepper.dataset.step) };
}

/**
 * Shows a value in a stepper: the value between its buttons, as a
 * percentage or with the unit its data-unit names (such as "5 pages"), the
 * same text for a screen reader, and greys out − at the lowest value and +
 * at the highest.
 */
function show(stepper: HTMLElement, value: number): void {
  const { min, max } = limits(stepper);
  const text = stepper.dataset.unit ? `${value} ${stepper.dataset.unit}` : `${value}%`;
  stepper.dataset.value = String(value);
  stepper.setAttribute("aria-valuenow", String(value));
  stepper.setAttribute("aria-valuetext", text);
  const shown = stepper.querySelector(".opt-stepper-value");
  if (shown) shown.textContent = text;
  const [less, more] = stepper.querySelectorAll<HTMLButtonElement>("button");
  if (less) less.disabled = value <= min;
  if (more) more.disabled = value >= max;
}

/**
 * Shows the saved values in every −/+ stepper on the page.
 */
export function syncSteppers(settings: Settings): void {
  for (const stepper of document.querySelectorAll<HTMLElement>(".opt-stepper[data-setting]")) {
    show(stepper, settings[stepper.dataset.setting as StepperKey]);
  }
}

/**
 * Wires the −/+ steppers. − and + move the value one step, as do the arrow
 * keys when the stepper has focus; Home and End go to the lowest and
 * highest value. The new value shows at once and is saved once the
 * clicking stops, so a quick run of clicks is one write to Chrome sync.
 */
export function initSteppers(): void {
  for (const stepper of document.querySelectorAll<HTMLElement>(".opt-stepper[data-setting]")) {
    const key = stepper.dataset.setting as StepperKey;
    const { min, max, step } = limits(stepper);
    stepper.setAttribute("aria-valuemin", String(min));
    stepper.setAttribute("aria-valuemax", String(max));
    let timer: number | undefined;
    const set = (value: number): void => {
      const next = Math.min(max, Math.max(min, value));
      if (next === Number(stepper.dataset.value)) return;
      show(stepper, next);
      clearTimeout(timer);
      timer = window.setTimeout(() => void saveSettings({ [key]: next } as Partial<Settings>), SAVE_DELAY_MS);
    };
    const current = (): number => Number(stepper.dataset.value);
    const [less, more] = stepper.querySelectorAll<HTMLButtonElement>("button");
    less?.addEventListener("click", () => set(current() - step));
    more?.addEventListener("click", () => set(current() + step));
    stepper.addEventListener("keydown", (e) => {
      const moves: Record<string, number> = { ArrowUp: step, ArrowRight: step, ArrowDown: -step, ArrowLeft: -step };
      if (e.key in moves) set(current() + moves[e.key]);
      else if (e.key === "Home") set(min);
      else if (e.key === "End") set(max);
      else return;
      e.preventDefault();
    });
  }
}
