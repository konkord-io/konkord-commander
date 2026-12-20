import type { DemoPalette } from "./boot";

const STOPPED = Symbol("stopped");
const PACE = 1.5;
const KEY_MS = 120;
const KEY_JITTER_MS = 80;
const ERASE_MS = 40;
const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

interface Scene {
  text: string;
  run: (d: Driver) => Promise<void>;
}

/**
 * Plays the demo on the real palette by typing into its search field and
 * pressing keys on it, the way a person would. play() starts the loop,
 * stop() ends it at the next step.
 */
export class Driver {
  private run = 0;

  /**
   * Takes the mounted palette and an element for the scene caption.
   */
  constructor(
    private palette: DemoPalette,
    private caption: HTMLElement | null,
  ) {}

  /**
   * Starts the loop from the first scene; a running loop restarts.
   */
  play(): void {
    const run = ++this.run;
    void this.loop(run);
  }

  /**
   * Stops the loop and leaves the palette as it is.
   */
  stop(): void {
    this.run++;
  }

  /**
   * Runs the scenes one after another until stopped.
   */
  private async loop(run: number): Promise<void> {
    try {
      for (;;) {
        for (const scene of SCENES) {
          if (run !== this.run) return;
          if (this.caption) this.caption.textContent = scene.text;
          await scene.run(this);
        }
      }
    } catch (e) {
      if (e !== STOPPED) throw e;
    }
  }

  /**
   * Waits, stretched by PACE, and ends the scene when the loop was stopped
   * or restarted meanwhile.
   */
  wait(ms: number): Promise<void> {
    const run = this.run;
    return new Promise((resolve, reject) => setTimeout(() => (run === this.run ? resolve() : reject(STOPPED)), ms * PACE));
  }

  /**
   * Shows a query from scratch, leaving any actions view, as the palette
   * does when a shortcut opens it on a command.
   */
  reset(query = ""): void {
    this.palette.setQuery(query);
  }

  /**
   * Types text into the search field one key at a time.
   */
  async type(text: string): Promise<void> {
    const input = this.palette.input;
    for (const ch of text) {
      input.value += ch;
      input.setSelectionRange(input.value.length, input.value.length);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await this.wait((KEY_MS + Math.random() * KEY_JITTER_MS) / PACE);
    }
  }

  /**
   * Deletes characters from the end until the field holds only the given
   * start.
   */
  async erase(to = ""): Promise<void> {
    const input = this.palette.input;
    while (input.value.length > to.length) {
      input.value = input.value.slice(0, -1);
      input.setSelectionRange(input.value.length, input.value.length);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await this.wait(ERASE_MS / PACE);
    }
  }

  /**
   * Presses a key on the search field. mod is ⌘ on a Mac and Ctrl elsewhere.
   */
  async press(key: string, opts: { mod?: boolean; shift?: boolean; code?: string } = {}): Promise<void> {
    const init: KeyboardEventInit = {
      key,
      code: opts.code ?? (key.length === 1 ? `Key${key.toUpperCase()}` : key),
      metaKey: !!opts.mod && IS_MAC,
      ctrlKey: !!opts.mod && !IS_MAC,
      shiftKey: !!opts.shift,
      bubbles: true,
      cancelable: true,
      composed: false,
    };
    this.palette.input.dispatchEvent(new KeyboardEvent("keydown", init));
    this.palette.input.dispatchEvent(new KeyboardEvent("keyup", init));
    await this.wait(60);
  }

  /**
   * Returns the text of the selected row.
   */
  selected(): string {
    return this.palette.root.querySelector(".bp-row[aria-selected=true]")?.textContent ?? "";
  }

  /**
   * Moves the selection down, a key at a time, until the selected row
   * contains the text, or gives up after a dozen rows.
   */
  async select(text: string): Promise<void> {
    for (let i = 0; i < 12 && !this.selected().includes(text); i++) {
      await this.press("ArrowDown");
      await this.wait(260);
    }
  }
}

const SCENES: Scene[] = [
  { text: "Opens on any page, favorites first", run: async (d) => { d.reset(""); await d.wait(2400); } },
  { text: "A few letters of a title, address or folder", run: async (d) => { await d.type("pasta rec"); await d.wait(2200); } },
  { text: "Capitals are word starts", run: async (d) => { await d.erase(); await d.type("BFE"); await d.wait(1800); } },
  { text: "Actions on anything you find", run: async (d) => { await d.press("k", { mod: true }); await d.wait(2400); } },
  { text: "Every tab in every window", run: async (d) => { d.reset(""); await d.wait(300); await d.type("/tabs "); await d.wait(2200); } },
  {
    text: "Pick several, act on all of them at once",
    run: async (d) => {
      await d.select("Design review");
      for (let i = 0; i < 2; i++) {
        await d.press("ArrowDown", { shift: true });
        await d.wait(550);
      }
      await d.wait(600);
      await d.press("k", { mod: true });
      await d.wait(2400);
    },
  },
  {
    text: "Runs and pages fold into stacks",
    run: async (d) => {
      d.reset("");
      await d.wait(300);
      await d.type("/history ");
      await d.wait(1600);
      await d.type("pipe");
      await d.wait(1400);
      await d.press("ArrowRight");
      await d.wait(2400);
    },
  },
  { text: "Every repo in your GitHub orgs", run: async (d) => { d.reset(""); await d.wait(300); await d.type("/gh "); await d.wait(1400); await d.type("web"); await d.wait(2400); } },
  {
    text: "Step into an org and search only there",
    run: async (d) => {
      await d.erase("/gh ");
      await d.wait(700);
      await d.select("octo-org");
      await d.press("ArrowRight");
      await d.wait(2600);
    },
  },
  {
    text: "Your own services, with their status and actions",
    run: async (d) => {
      d.reset("");
      await d.wait(300);
      await d.type("/ops ");
      await d.wait(1800);
      await d.select("billing");
      await d.wait(500);
      await d.press("k", { mod: true });
      await d.wait(1200);
      await d.select("Restart");
      await d.wait(400);
      await d.press("Enter");
      await d.wait(2400);
      await d.press("Escape");
      await d.wait(300);
    },
  },
];
