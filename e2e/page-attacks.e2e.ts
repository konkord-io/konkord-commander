import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from "vitest";
import { inflateSync } from "node:zlib";
import type { Page } from "playwright";
import { launchExtension, openPalette, openTabUrls, type Extension } from "./extension";
import { SECRET, startHostileSite } from "./hostile-site";

let ext: Extension;
let site: Awaited<ReturnType<typeof startHostileSite>>;
let page: Page;

/**
 * Reads what the hostile page's spy script collected.
 */
function spy(p: Page): Promise<{ events: { type: string; key: string | null; data: string | null; value: string | null }[]; mutations: string[]; messages: { origin: string; data: string }[] }> {
  return p.evaluate(() => (window as unknown as { __spy: never }).__spy);
}

/**
 * Reads the search box of the palette frame over the page, so a test can
 * check that typed keys really reached the palette and not only that the
 * page missed them. Returns null when no palette frame is found.
 */
async function paletteQuery(p: Page): Promise<string | null> {
  for (const frame of p.frames()) {
    if (!frame.url().startsWith(`chrome-extension://${ext.id}/palette.html`)) continue;
    return frame.evaluate(() => document.querySelector<HTMLInputElement>("input")?.value ?? null);
  }
  return null;
}

beforeAll(async () => {
  site = await startHostileSite();
  ext = await launchExtension(inject("extensionDir"));
  const visited = await ext.context.newPage();
  await visited.goto(`${site.base}/visited`);
  await visited.waitForTimeout(1500);
  await visited.close();
});

afterAll(async () => {
  await ext?.context.close();
  await site?.close();
});

beforeEach(async () => {
  for (const p of ext.context.pages()) await p.close();
  page = await ext.context.newPage();
  await page.goto(`${site.base}/hostile`);
});

describe.each(["/hostile", "/hostile-strict"])("a hostile page at %s", (path) => {
  beforeEach(async () => {
    await page.goto(`${site.base}${path}`);
  });

  it("sees none of the keys typed into the palette", async () => {
    await openPalette(ext, page);
    await page.keyboard.type(SECRET, { delay: 20 });
    await page.keyboard.press("Backspace");
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(500);
    const seen = await spy(page);
    expect(seen.events).toEqual([]);
    expect(JSON.stringify(seen)).not.toContain(SECRET.slice(0, 5));
    expect(await paletteQuery(page)).toBe(SECRET.slice(0, -1));
  });

  it("can't read the query or the results from its DOM", async () => {
    await openPalette(ext, page);
    await page.keyboard.type(SECRET, { delay: 20 });
    await page.waitForTimeout(500);
    const found = await page.evaluate((secret) => {
      const hits: string[] = [];
      const visit = (root: Document | ShadowRoot | Element): void => {
        for (const el of Array.from(root.querySelectorAll("*"))) {
          if ((el as HTMLInputElement).value?.includes?.(secret)) hits.push(`value of ${el.nodeName}`);
          if (el.shadowRoot) visit(el.shadowRoot);
          if (el instanceof HTMLIFrameElement) {
            try {
              const doc = el.contentDocument;
              if (doc?.documentElement?.outerHTML.includes(secret)) hits.push("iframe document");
            } catch {}
          }
        }
      };
      if (document.documentElement.outerHTML.includes(secret)) hits.push("page HTML");
      if (document.body.innerText.includes(secret)) hits.push("page text");
      visit(document);
      return hits;
    }, SECRET);
    expect(found).toEqual([]);
    expect((await spy(page)).mutations.join("\n")).not.toContain(SECRET);
  });

  it("can't load the extension's pages or files by URL", async () => {
    const results = await page.evaluate(async (id) => {
      const paths = ["palette.html", "options.html", "manifest.json", "content.js", "background.js", `_favicon/?pageUrl=${encodeURIComponent(location.origin + "/visited")}&size=32`];
      const out: Record<string, string> = {};
      for (const p of paths) {
        try {
          const r = await fetch(`chrome-extension://${id}/${p}`);
          out[p] = `loaded ${r.status}`;
        } catch {
          out[p] = "blocked";
        }
      }
      return out;
    }, ext.id);
    for (const [path, result] of Object.entries(results)) expect(result, path).toBe("blocked");
  });

  it("can't probe visited sites through the extension's site icons", async () => {
    const result = await page.evaluate(
      (src) =>
        new Promise<string>((done) => {
          const img = new Image();
          img.onload = () => done(`loaded ${img.naturalWidth}`);
          img.onerror = () => done("blocked");
          img.src = src;
        }),
      `chrome-extension://${ext.id}/_favicon/?pageUrl=${encodeURIComponent(`${site.base}/visited`)}&size=32`,
    );
    expect(result).toBe("blocked");
  });

  it("can't frame the palette or settings at their fixed URLs", async () => {
    for (const file of ["palette.html", "options.html"]) {
      await page.evaluate(
        ({ id, file }) =>
          new Promise<void>((done) => {
            const f = document.createElement("iframe");
            f.src = `chrome-extension://${id}/${file}`;
            f.onload = () => done();
            f.onerror = () => done();
            document.body.append(f);
            setTimeout(done, 1500);
          }),
        { id: ext.id, file },
      );
      const framed = page.frames().filter((f) => f.url().startsWith(`chrome-extension://${ext.id}/${file}`));
      for (const f of framed) {
        const body = await f.evaluate(() => document.body?.innerHTML ?? "").catch(() => "");
        expect(body, `${file} rendered inside the page`).toBe("");
      }
    }
  });

  it("can't send messages to the extension", async () => {
    const result = await page.evaluate(async (id) => {
      const runtime = (globalThis as { chrome?: { runtime?: { sendMessage?: (...a: unknown[]) => Promise<unknown> } } }).chrome?.runtime;
      if (!runtime?.sendMessage) return "no runtime";
      try {
        await runtime.sendMessage(id, { type: "open", item: { providerId: "builtin:history", id: "javascript:alert(1)" }, mode: "newTab" });
        return "sent";
      } catch {
        return "refused";
      }
    }, ext.id);
    expect(["no runtime", "refused"]).toContain(result);
  });

  it("can't drive the palette with posted messages or synthetic keys", async () => {
    await openPalette(ext, page);
    const before = await openTabUrls(ext);
    await page.evaluate(() => {
      const payloads = [
        { type: "open", item: { providerId: "builtin:history", id: "javascript:window.top.__pwned=1" }, mode: "newTab" },
        { type: "open", item: { providerId: "builtin:history", id: "file:///etc/passwd" }, mode: "newTab" },
        { type: "runAction", item: { providerId: "builtin:bookmarks", id: "1" }, actionId: "delete" },
        { type: "setQuery", query: "/history " },
        { type: "konkord:closeOverlay" },
      ];
      const targets: Window[] = [window, ...Array.from(document.querySelectorAll("iframe")).map((f) => f.contentWindow!).filter(Boolean)];
      for (const t of targets) for (const p of payloads) t.postMessage(p, "*");
      for (const type of ["keydown", "keypress", "keyup"]) {
        for (const key of ["Enter", "a"]) {
          document.activeElement?.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, composed: true }));
          document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, composed: true }));
        }
      }
    });
    await page.waitForTimeout(1000);
    expect(await openTabUrls(ext)).toEqual(before);
    expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  });

  it("can't inject markup or script through its title", async () => {
    await openPalette(ext, page, "/tabs ");
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
    for (const frame of page.frames()) {
      if (!frame.url().startsWith(`chrome-extension://${ext.id}/`)) continue;
      const injected = await frame.evaluate(() => document.querySelectorAll('img[src="x"], img[onerror]').length);
      expect(injected).toBe(0);
    }
  });
});

describe("opening from /history", () => {
  it("refuses a page that is no longer in history and says why", async () => {
    const target = `${site.base}/visited`;
    await openPalette(ext, page, "/history visited");
    await page.waitForTimeout(800);
    await ext.worker.evaluate((url) => chrome.history.deleteUrl({ url }), target);
    const before = await openTabUrls(ext);
    const frame = page.frames().find((f) => f.url().startsWith(`chrome-extension://${ext.id}/palette.html`));
    expect(frame, "palette frame").toBeDefined();
    await frame!.locator("input").first().press("Enter");
    await page.waitForTimeout(1000);
    expect(await openTabUrls(ext)).toEqual(before);
    expect(page.url()).toBe(`${site.base}/hostile`);
    const error = await frame!.evaluate(() => document.querySelector(".bp-error")?.textContent ?? "");
    expect(error).toMatch(/not in your history/);
  });
});

describe("swapping the palette frame", () => {
  it("can't reach the palette frame to replace it with a look-alike", async () => {
    await openPalette(ext, page);
    const fake = `${site.base}/visited?fake-palette`;
    const reach = await page.evaluate((fake) => {
      const frames = window.frames.length;
      for (let i = 0; i < window.frames.length; i++) {
        try {
          window.frames[i].location.href = fake;
        } catch {}
      }
      return frames;
    }, fake);
    await page.waitForTimeout(1000);
    expect(reach).toBe(0);
    expect(page.frames().filter((f) => f.url().includes("fake-palette"))).toEqual([]);
    expect(page.frames().some((f) => f.url().startsWith(`chrome-extension://${ext.id}/palette.html`))).toBe(true);
  });
});

/**
 * Reads the colour of one page pixel from a 1×1 PNG screenshot, which has a
 * single filter byte followed by its RGB or RGBA bytes.
 */
async function pixel(p: Page, x: number, y: number): Promise<[number, number, number]> {
  const png = await p.screenshot({ clip: { x, y, width: 1, height: 1 } });
  let at = 8;
  const data: Buffer[] = [];
  while (at < png.length) {
    const length = png.readUInt32BE(at);
    if (png.toString("ascii", at + 4, at + 8) === "IDAT") data.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(data));
  return [raw[1], raw[2], raw[3]];
}

/**
 * Checks that the open palette's panel is drawn in the given theme and that
 * the red test page still shows through the frame around it.
 */
async function expectPanel(p: Page, theme: "light" | "dark"): Promise<void> {
  await p.waitForTimeout(400);
  const viewport = p.viewportSize()!;
  const [pr, pg, pb] = await pixel(p, Math.round(viewport.width / 2), Math.round(viewport.height * 0.1) + 30);
  const brightness = (pr + pg + pb) / 3;
  if (theme === "dark") expect(brightness, `panel pixel ${pr},${pg},${pb}`).toBeLessThan(90);
  else expect(brightness, `panel pixel ${pr},${pg},${pb}`).toBeGreaterThan(170);
  const [r, g, b] = await pixel(p, 10, viewport.height - 10);
  expect(r, `backdrop pixel ${r},${g},${b}`).toBeGreaterThan(g * 2 + 5);
  expect(r).toBeGreaterThan(b * 2 + 5);
}

describe("the palette frame", () => {
  it("stays see-through on a page that declares a dark color scheme", async () => {
    await page.goto(`${site.base}/red-dark-scheme`);
    await openPalette(ext, page);
    const viewport = page.viewportSize()!;
    const [r, g, b] = await pixel(page, 10, viewport.height - 10);
    expect(r, `backdrop pixel ${r},${g},${b}`).toBeGreaterThan(g * 2 + 5);
    expect(r).toBeGreaterThan(b * 2 + 5);
  });

  it("is light on a light system, also over a page that declares dark", async () => {
    await page.goto(`${site.base}/red-dark-scheme`);
    await openPalette(ext, page);
    await expectPanel(page, "light");
  });
});

describe("the palette frame on a dark system", () => {
  let dark: Extension;
  let darkPage: Page;

  beforeAll(async () => {
    dark = await launchExtension(inject("extensionDir"), { darkSystem: true });
    darkPage = await dark.context.newPage();
  });

  afterAll(async () => {
    await dark?.context.close();
  });

  for (const path of ["red-plain", "red-dark-scheme"]) {
    it(`follows the system theme and stays see-through on /${path}`, async () => {
      await darkPage.goto(`${site.base}/${path}`);
      await openPalette(dark, darkPage);
      await expectPanel(darkPage, "dark");
    });
  }
});
