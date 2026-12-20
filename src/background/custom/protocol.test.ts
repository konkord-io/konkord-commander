import { describe, expect, it, vi } from "vitest";
import { sourceHostPattern, sourceUrlProblem } from "../../shared/commands";
import { parseAction, parseDiscovery, parseSearch } from "./protocol";
import { arrangeSourceRows, isRedirect, redirectError, toActionDef } from "./provider";

const SOURCE = "https://ops.acme.test/konkord";

vi.stubGlobal("chrome", { runtime: { getURL: (path: string) => `chrome-extension://test${path}` } });

describe("parseDiscovery", () => {
  it("resolves the search address and keeps valid general actions", () => {
    const d = parseDiscovery(
      {
        konkord: 1,
        name: "Acme Ops",
        search: "/konkord/search",
        actions: [
          { id: "status", label: "Status", type: "open", url: "https://status.acme.test/" },
          { id: "status", label: "Duplicate", type: "open", url: "https://x.test/" },
          { id: "bad", label: "No url", type: "open" },
        ],
      },
      SOURCE,
    );
    expect(d.searchUrl).toBe("https://ops.acme.test/konkord/search");
    expect(d.name).toBe("Acme Ops");
    expect(d.actions.map((a) => a.id)).toEqual(["status"]);
  });

  it("refuses non-sources, newer versions and a search address on another site", () => {
    expect(() => parseDiscovery({}, SOURCE)).toThrow(/not a Konkord Commander source/);
    expect(() => parseDiscovery({ konkord: 2, search: "/s" }, SOURCE)).toThrow(/newer version/);
    expect(() => parseDiscovery({ konkord: 1, search: "https://evil.test/s" }, SOURCE)).toThrow(/same site/);
  });
});

describe("parseAction", () => {
  it("only lets call actions go to the source's own site, where the token goes", () => {
    expect(parseAction({ id: "r", label: "Restart", type: "call", url: "/act" }, SOURCE)?.url).toBe("https://ops.acme.test/act");
    expect(parseAction({ id: "r", label: "Restart", type: "call", url: "https://evil.test/act" }, SOURCE)).toBeNull();
    expect(parseAction({ id: "o", label: "Open", type: "open", url: "https://other.test/" }, SOURCE)?.url).toBe("https://other.test/");
  });

  it("refuses script URLs and copy actions without text", () => {
    expect(parseAction({ id: "x", label: "X", type: "open", url: "javascript:alert(1)" }, SOURCE)).toBeNull();
    expect(parseAction({ id: "c", label: "Copy", type: "copy" }, SOURCE)).toBeNull();
  });
});

describe("parseSearch", () => {
  it("keeps the source's order and groups, drops broken and repeated results, and honours the limit", () => {
    const r = parseSearch(
      {
        items: [
          { id: "a", title: "A", group: "Services", url: "/a" },
          { id: "a", title: "dup" },
          { title: "no id" },
          { id: "b", title: "B", group: "Runbooks" },
          { id: "c", title: "C" },
        ],
        message: "hi",
      },
      SOURCE,
      2,
    );
    expect(r.items.map((i) => [i.id, i.group, i.url])).toEqual([
      ["a", "Services", "https://ops.acme.test/a"],
      ["b", "Runbooks", undefined],
    ]);
    expect(r.message).toBe("hi");
  });
});

describe("arrangeSourceRows", () => {
  const discovery = parseDiscovery(
    {
      konkord: 1,
      search: "/s",
      actions: [
        { id: "status", label: "Open status page", type: "open", url: "https://status.acme.test/" },
        { id: "incident", label: "Declare incident", type: "call", url: "/act" },
      ],
    },
    SOURCE,
  );
  const items = parseSearch({ items: [{ id: "x", title: "billing" }] }, SOURCE, 50).items;

  it("puts all general actions on top before typing, and ungrouped results under Results", () => {
    const rows = arrangeSourceRows("p", discovery, items, "", SOURCE);
    expect(rows.map((r) => [r.title, r.group, r.actionId])).toEqual([
      ["Open status page", "Actions", "src:status"],
      ["Declare incident", "Actions", "src:incident"],
      ["billing", "Results", undefined],
    ]);
  });

  it("says what ↵ does on an action row, and marks a result with nothing to open", () => {
    const rows = arrangeSourceRows("p", discovery, items, "", SOURCE);
    expect(rows.map((r) => r.enterLabel)).toEqual(["Open", "Run", undefined]);
    expect(rows[2].noOpen).toBe(true);
    const linked = parseSearch({ items: [{ id: "y", title: "api", url: "https://ops.acme.test/api" }] }, SOURCE, 50).items;
    expect(arrangeSourceRows("p", discovery, linked, "", SOURCE)[2].noOpen).toBeUndefined();
  });

  it("keeps only matching general actions while typing", () => {
    const rows = arrangeSourceRows("p", discovery, items, "incid", SOURCE);
    expect(rows.map((r) => r.title)).toEqual(["Declare incident", "billing"]);
    expect(arrangeSourceRows("p", discovery, items, "zzz", SOURCE).map((r) => [r.title, r.group])).toEqual([["billing", undefined]]);
  });
});

describe("toActionDef", () => {
  it("asks first for call actions with a confirmation and shows dangerous ones in red", () => {
    const call = parseAction({ id: "r", label: "Restart", type: "call", url: "/act", confirm: "Restart billing?", danger: true }, SOURCE)!;
    expect(toActionDef(call)).toMatchObject({ id: "src:r", kind: "run", ask: "Restart billing?", danger: true });
    const quick = parseAction({ id: "q", label: "Ping", type: "call", url: "/act" }, SOURCE)!;
    expect(toActionDef(quick)).toMatchObject({ kind: "run", busyLabel: "Ping…" });
  });
});

describe("source address", () => {
  it("needs https, or http on localhost, and asks access for the host on any port", () => {
    expect(sourceUrlProblem("https://ops.acme.test/konkord")).toBeNull();
    expect(sourceUrlProblem("http://localhost:8787/konkord")).toBeNull();
    expect(sourceUrlProblem("http://ops.acme.test/konkord")).toMatch(/https/);
    expect(sourceUrlProblem("not a url")).toMatch(/full address/);
    expect(sourceHostPattern("http://localhost:8787/konkord")).toBe("http://localhost/*");
  });
});

describe("redirects", () => {
  it("recognises a redirect that was not followed", () => {
    expect(isRedirect({ type: "opaqueredirect", status: 0 })).toBe(true);
    expect(isRedirect({ type: "basic", status: 302 })).toBe(true);
    expect(isRedirect({ type: "basic", status: 200 })).toBe(false);
    expect(isRedirect({ type: "basic", status: 404 })).toBe(false);
  });

  it("tells the person to use the final address", () => {
    expect(redirectError("Acme Ops").message).toMatch(/Acme Ops redirected.*final address/);
  });
});
