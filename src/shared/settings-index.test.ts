import { describe, expect, it } from "vitest";
import { CHROME_KEY_ROWS } from "./chrome-commands";
import { PALETTE_KEY_IDS, PALETTE_KEY_LABELS } from "./palette-keys";
import { findSetting, SETTINGS_INDEX, settingPlace, withSymbol } from "./settings-index";
import { SETTINGS_TABS } from "./settings-tabs";
import html from "../../options.html?raw";

const FLOWS_NOT_SETTINGS = ["cmd-choose", "command-editor"];
const LABELS_NOT_SETTINGS = ["More appearance", "One regular expression per line"];

/**
 * Cuts the part of options.html that is one settings page, from its panel
 * to the next panel, leaving out the add-command flows, which are forms,
 * not settings.
 */
function panelHtml(tab: string): string {
  const start = html.indexOf(`id="panel-${tab}"`);
  const next = html.indexOf('role="tabpanel"', start + 1);
  let part = html.slice(start, next < 0 ? undefined : next);
  for (const id of FLOWS_NOT_SETTINGS) {
    const at = part.indexOf(`id="${id}"`);
    if (at < 0) continue;
    const tag = part.lastIndexOf("<", at);
    const name = /^<(\w+)/.exec(part.slice(tag))?.[1] ?? "section";
    const end = part.indexOf(`</${name}>`, at);
    part = part.slice(0, tag) + part.slice(end + name.length + 3);
  }
  return part;
}

/**
 * Lists the labels of a settings page's rows as written in options.html.
 */
function labelsIn(tab: string): string[] {
  const labels = [...panelHtml(tab).matchAll(/<span class="opt-label"[^>]*>([^<]+)<\/span>/g)].map((m) => m[1].trim());
  return labels.filter((l) => !LABELS_NOT_SETTINGS.includes(l));
}

describe("settings index", () => {
  it("has every setting row of every settings page in options.html", () => {
    for (const tab of SETTINGS_TABS) {
      const indexed = SETTINGS_INDEX.filter((e) => e.tab === tab.id).map((e) => e.label);
      for (const label of labelsIn(tab.id)) expect(indexed, `${tab.label} › ${label}`).toContain(label);
    }
  });

  it("has no setting that is not on its page", () => {
    const drawn = new Set([...PALETTE_KEY_IDS.map((id) => PALETTE_KEY_LABELS[id]), ...CHROME_KEY_ROWS.map((r) => r.label)]);
    for (const entry of SETTINGS_INDEX) {
      if (entry.tab === "keyboard") expect(drawn.has(entry.label), entry.label).toBe(true);
      else expect(labelsIn(entry.tab), entry.label).toContain(entry.label);
    }
  });

  it("names the folded section a setting sits in, as in the page", () => {
    for (const entry of SETTINGS_INDEX.filter((e) => e.fold)) {
      expect(panelHtml(entry.tab)).toContain(`<span class="opt-label">${entry.fold}</span>`);
    }
  });

  it("gives every setting a unique id that finds it again", () => {
    const ids = SETTINGS_INDEX.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(findSetting("appearance.glow")?.label).toBe("Glow");
    expect(findSetting("nope")).toBeUndefined();
  });

  it("says where a setting lives as Page › Section", () => {
    expect(settingPlace(findSetting("appearance.glow")!)).toBe("Appearance › More appearance");
    expect(settingPlace(findSetting("appearance.show-info")!)).toBe("Appearance › Results");
    expect(settingPlace(findSetting("palette.favorites")!)).toBe("Palette › Before you type");
    expect(settingPlace(findSetting("backup.export-settings")!)).toBe("Export/Import");
  });

  it("writes commands with the chosen symbol, but not a slash inside a word", () => {
    expect(withSymbol("Open /tabs", ">")).toBe("Open >tabs");
    expect(withSymbol("Type /history, or / alone", ":")).toBe("Type :history, or : alone");
    expect(withSymbol("Export/Import", ">")).toBe("Export/Import");
  });
});
