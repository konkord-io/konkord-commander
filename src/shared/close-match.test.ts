import { describe, expect, it } from "vitest";
import { rankByFields, TITLE_WEIGHT, URL_WEIGHT } from "./fuzzy";

const PAGES = [
  { title: "AliExpress", url: "https://vivaldi.com/bk/ali-nb-bk" },
  { title: "Gmail – Inbox", url: "https://mail.google.com/mail/u/0/#inbox" },
  { title: "NRK TV – se på nett", url: "https://tv.nrk.no/" },
  { title: "Blender Fusion Elite – kitchen blender", url: "https://www.shop.example/product/blender-fusion-elite" },
  { title: "Durable wooden bird feeder", url: "https://www.garden.example/durable-wooden-feeder" },
  { title: "Google Calendar – Week", url: "https://calendar.google.com/calendar/u/0/r/week" },
  { title: "Wiki – Main Page", url: "https://wiki.example.org/wiki/Main_Page" },
  { title: "Forsiden - VG", url: "https://www.vg.no/" },
  { title: "Volkswagen Norge", url: "https://www.volkswagen.no/" },
  { title: "Elkjøp – elektronikk", url: "https://www.elkjop.no/" },
  { title: "Yr – været", url: "https://www.yr.no/nb/v%C3%A6rvarsel/daglig-tabell/1-72837/Norge/Oslo/Oslo/Oslo" },
];

/**
 * Searches the sample pages and lists the titles found, close matches
 * marked with a leading "~".
 */
function search(query: string): string[] {
  return rankByFields(PAGES, query.split(" "), (p) => [
    { text: p.title, weight: TITLE_WEIGHT },
    { text: p.url, weight: URL_WEIGHT },
  ]).map((r) => (r.close ? "~" : "") + r.item.title);
}

describe("close matches", () => {
  it("finds a small typo in a longer word", () => {
    expect(search("gmial")).toEqual(["~Gmail – Inbox"]);
    expect(search("calender")).toEqual(["~Google Calendar – Week"]);
  });

  it("finds the start letters of words written together", () => {
    expect(search("nrktv")).toEqual(["~NRK TV – se på nett"]);
    expect(search("bfe")[0]).toBe("~Blender Fusion Elite – kitchen blender");
  });

  it("finds pieces typed with capitals in another order", () => {
    expect(search("preAli")).toEqual(["~AliExpress"]);
  });

  it("never pieces words together from letters in other words", () => {
    expect(search("blender")).toEqual(["Blender Fusion Elite – kitchen blender"]);
    expect(search("vg.no")).toEqual(["Forsiden - VG"]);
    expect(search("BFE")).toEqual(["Blender Fusion Elite – kitchen blender"]);
  });

  it("leaves short words alone", () => {
    expect(search("mail")).toEqual(["Gmail – Inbox"]);
  });

  it("comes after every exact match and only when fewer than 3 match", () => {
    for (const query of ["google", "calender", "nett", "wiki"]) {
      const found = search(query);
      const firstClose = found.findIndex((t) => t.startsWith("~"));
      if (firstClose >= 0) expect(found.slice(firstClose).every((t) => t.startsWith("~"))).toBe(true);
    }
    expect(search("no").length).toBeGreaterThanOrEqual(3);
    expect(search("no").some((t) => t.startsWith("~"))).toBe(false);
  });

  it("can be turned off", () => {
    expect(rankByFields(PAGES, ["gmial"], (p) => [{ text: p.title, weight: 1 }], { close: false })).toEqual([]);
  });
});

describe("reading titles and addresses", () => {
  it("ignores accents and Nordic letters", () => {
    expect(search("elkjop")).toEqual(["Elkjøp – elektronikk"]);
    expect(search("Elkjøp")).toEqual(["Elkjøp – elektronikk"]);
    expect(search("vaeret")).toEqual(["Yr – været"]);
  });

  it("reads escaped letters in an address and highlights the whole escape", () => {
    const [hit] = rankByFields(PAGES, ["vaervarsel"], (p) => [{ text: p.url, weight: 1 }]);
    expect(hit.item.title).toBe("Yr – været");
    const url = PAGES[10].url;
    const shown = hit.positions[0].map((i) => url[i]).join("");
    expect(shown).toBe("v%C3%A6rvarsel");
  });

  it("ignores https:// and www. in addresses", () => {
    expect(search("https")).toEqual([]);
    expect(search("www")).toEqual([]);
  });
});
