// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { byWho, cardOf, coverOf, day, figures, lasts, mediaOf, rowOf, short, toNumber, toSeconds, typeLine } from "../src/lib/card.js";

describe("numbers", () => {
  it("are read however a page writes them", () => {
    for (const [raw, n] of [["12k", 12000], ["3.39m", 3390000], ["1,134,972", 1134972], ["1.234.567", 1234567], ["1.2M", 1200000], ["3.4 million", 3400000], ["52 k", 52000], [48, 48], ["many", null], ["", null], ["10.1038/x", null]]) expect(toNumber(raw), String(raw)).toBe(n);
    expect(short(12345)).toBe("12.3K");
  });
  it("and so are lengths", () => {
    for (const [raw, s] of [["PT1H2M3S", 3723], ["PT7M55S", 475], ["1:02:03", 3723], ["12:34", 754], ["475", 475], ["P", null], ["soon", null]]) expect(toSeconds(raw), raw).toBe(s);
    expect(lasts(754)).toBe("13 min");
    expect(lasts(4980)).toBe("1 h 23 min");
    expect(lasts(20)).toBe("1 min");
  });
  it("show the ones that matter first, in words", () => {
    expect(figures({ stats: { views: 1200, citations: 1 }, facts: { status: "RECRUITING", phase: "Phase 2", enrollment: "120 participants (estimated)" }, seconds: 754 }).map((f) => [f.value, f.label].filter(Boolean).join(" "))).toEqual(["Recruiting", "Phase 2", "120 participants", "13 min", "1 citation", "1.2K views"]);
    expect(figures({})).toEqual([]);
  });
});

describe("the form it's in", () => {
  const media = (url, page = {}, kind = "webpage") => mediaOf(new URL(url), page, kind);
  it("is said when the type doesn't say it", () => {
    expect(media("https://www.youtube.com/watch?v=x")).toBe("Video");
    expect(media("https://podcasts.apple.com/us/podcast/x")).toBe("Podcast");
    expect(media("https://example.org/a.pdf")).toBe("PDF");
    expect(media("https://example.org/a")).toBeNull();
    expect(typeLine("paper", "PDF")).toBe("Paper · PDF");
    expect(typeLine("talk", "Video")).toBe("Video");
    expect(typeLine("talk", null)).toBe("Talk");
  });
});

describe("the cover", () => {
  const cover = (src) => coverOf({ meta: { "og:image": [src] } }, "https://example.org/a/b");
  it("is the page's own picture, over https, and never a logo", () => {
    expect(cover("/img/lab.jpg")).toBe("https://example.org/img/lab.jpg");
    expect(cover("http://example.org/lab.jpg")).toBe("https://example.org/lab.jpg");
    for (const dull of ["https://example.org/logo.png", "https://example.org/img/site-logo.png", "https://example.org/default-share.jpg", "https://example.org/x.svg", "data:image/png;base64,AAAA", "javascript:alert(1)"]) expect(cover(dull), dull).toBeNull();
  });
});

describe("a card", () => {
  it("puts together what the page says", () => {
    const c = cardOf(
      { meta: { "og:site_name": ["Nature"], "og:image": ["https://media.example.org/f1.png"] }, jsonld: [], counts: { views: "1.34m", citations: "17k" }, abstract: "The whole abstract, longer than the description." },
      "https://www.nature.com/articles/x",
      { kind: "paper", reason: "DOI", ids: {}, title: "T", summary: "The whole", authors: [], journal: "Nature", published: "2020/03/12", site: "nature.com" },
    );
    expect(c).toMatchObject({ producer: "Nature", cover: "https://media.example.org/f1.png", stats: { views: 1340000, citations: 17000 }, abstract: "The whole abstract, longer than the description.", published: "2020/03/12", media: null });
  });
  it("names the owner of a patent", () => {
    const c = cardOf({ meta: { "dc.contributor.assignee": ["Raytheon Co"] } }, "https://patents.google.com/patent/US10000000B2/en", { kind: "patent", reason: "", ids: {}, title: "T", summary: null, authors: [], journal: null, published: null, site: "patents.google.com" });
    expect(c.producer).toBe("Raytheon Co");
  });
});

describe("a row", () => {
  it("tells what an item is, however its details are named", () => {
    expect(rowOf({ data: { authors: ["Zhou, Peng", "Yang, Xing-Lou", "Hu, Ben"], journal: "Nature", date: "2020-03-12", image: "http://example.org/x.jpg" }, note: " Read \n it " })).toEqual({ by: "Peng Zhou and 2 others", source: "Nature", date: "2020-03-12", media: null, cover: null, evidence: 0, note: "Read it" });
    expect(rowOf({ data: null })).toMatchObject({ by: null, source: null, date: null, evidence: 0, note: null });
  });
  it("says who and when as people do", () => {
    expect(byWho(["A. Writer", "Merck & Co., Inc."])).toBe("A. Writer and Merck & Co., Inc.");
    expect(day("2020-03-12")).toBe("Mar\u00a012,\u00a02020");
    expect(day("2024")).toBe("2024");
    expect(day(null)).toBe("");
  });
});
