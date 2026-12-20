import { beforeAll, describe, expect, it } from "vitest";
import type { ActionDef, ResultItem, SearchResponse } from "../../../../../src/shared/types";
import { createFakeChrome } from "./fake-chrome";
import { DEMO_TAB_ID, installFetch, sampleData } from "./sample-data";

/**
 * Sends a message to the real background through the fake chrome, the way
 * the palette's host does on the website.
 */
async function send<T>(msg: unknown): Promise<T> {
  const answer = (await (globalThis as unknown as { chrome: { runtime: { sendMessage(m: unknown): Promise<unknown> } } }).chrome.runtime.sendMessage(msg)) as T & { error?: string };
  if (answer && typeof answer === "object" && "error" in answer && answer.error) throw new Error(answer.error);
  return answer;
}

/**
 * Searches like the palette does when the given text is in the field.
 */
function search(query: string, folderId?: string): Promise<SearchResponse> {
  return send<SearchResponse>({ type: "search", query, seq: 1, ctx: { tabId: DEMO_TAB_ID }, folderId });
}

/**
 * Lists the ⌘K actions for a result.
 */
async function actions(item: ResultItem): Promise<ActionDef[]> {
  return (await send<{ actions: ActionDef[] }>({ type: "actions", item, ctx: { tabId: DEMO_TAB_ID } })).actions;
}

/**
 * Flattens results so rows inside stacks count too.
 */
function rows(items: ResultItem[]): ResultItem[] {
  return items.flatMap((i) => [i, ...(i.stack?.items ?? [])]);
}

/**
 * Finds a row by title, failing the test with the titles that were there.
 */
function row(items: ResultItem[], title: string): ResultItem {
  const hit = rows(items).find((i) => i.title === title);
  if (!hit) throw new Error(`No row “${title}” in: ${rows(items).map((i) => i.title).join(", ")}`);
  return hit;
}

/*
 * The front-page demo runs the extension's real background and palette on
 * sample data (see HeroDemo/real). These checks play every scene of the
 * demo script against the real code, so a change to the extension that
 * would break or empty a scene fails here instead of on the website.
 */
describe("front-page demo", () => {
  beforeAll(async () => {
    (globalThis as Record<string, unknown>).chrome = createFakeChrome(sampleData(), DEMO_TAB_ID, "0.0.0");
    installFetch();
    await import("../../../../../src/background/index");
  });

  it("opens on favorites", async () => {
    const res = await search("");
    expect(res.items.filter((i) => i.favorite).map((i) => i.title)).toEqual(expect.arrayContaining(["Inbox", "Team calendar", "Weeknight pasta", "Pull requests"]));
  });

  it("finds a bookmark from a few letters", async () => {
    const res = await search("pasta rec");
    expect(res.items.some((i) => i.title.startsWith("Pasta recipes"))).toBe(true);
  });

  it("finds Blender Fusion Elite from its capitals and has actions for it", async () => {
    const res = await search("BFE");
    const blender = row(res.items, "Blender Fusion Elite");
    expect(res.items.find((i) => !i.folder && !i.actionId)?.title).toBe("Blender Fusion Elite");
    expect((await actions(blender)).length).toBeGreaterThan(2);
  });

  it("lists tabs and acts on three picked ones", async () => {
    const res = await search("/tabs ");
    expect(res.multiSelect).toBe(true);
    const picked = ["Design review notes", "Pull requests", "Weeknight pasta"].map((t) => row(res.items, t));
    const bulk = { id: "bulk", providerId: picked[0].providerId, title: "3 tabs", subtitle: "", titleMatches: [], subtitleMatches: [], detailMatches: [], bulk: picked };
    expect((await actions(bulk)).map((a) => a.label)).toContain("Close 3 tabs");
  });

  it("folds pipeline runs into stacks in /history", async () => {
    const res = await search("/history pipe");
    const stacks = res.items.filter((i) => i.stack).map((i) => i.stack?.name);
    expect(stacks).toEqual(expect.arrayContaining(["Pipelines · web", "Pipelines · api"]));
  });

  it("ranks GitHub repos and steps into octo-org", async () => {
    const res = await search("/gh web");
    expect(res.items[0]?.title).toBe("octo-org/web");
    const home = await search("/gh ");
    const org = row(home.items, "octo-org");
    expect(org.folder).toBe(true);
    const inside = await search("/gh ", org.folderId ?? org.id);
    expect(inside.items.map((i) => i.title)).toEqual(expect.arrayContaining(["api", "web", "infra"]));
  });

  it("shows /ops services and asks before Restart", async () => {
    const res = await search("/ops ");
    const billing = row(res.items, "billing");
    const restart = (await actions(billing)).find((a) => a.label === "Restart");
    expect(restart?.ask).toBe("Restart billing?");
  });
});
