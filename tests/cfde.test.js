// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// For the CFDE community: what the Workbench has on something, its pages, and events. The Workbench's answers here
// have the shapes the real ones had on 2027-01-01, with only what's read.
import { describe, expect, it } from "vitest";
import { cardOf, figures } from "../src/lib/card.js";
import { detect } from "../src/lib/detect.js";
import { eventText, whenOf } from "../src/lib/event.js";
import { itemAddOp } from "../src/lib/item.js";
import { asker, cfdeFinding, lookUp, understand } from "../src/lib/lookup.js";

const GENE = { type: "gene", id: "g", slug: "ENSG00000168610", a_label: "STAT3", a_description: "signal transducer and activator of transcription 3", a_synonyms: '["APRF"]', a_entrez: "6774", a_ensembl: "ENSG00000168610" };
const SOD1 = { type: "gene", id: "s", slug: "ENSG00000142168", a_label: "SOD1", a_synonyms: '["ALS"]', a_entrez: "6647", a_ensembl: "ENSG00000142168" };
const ALS = { type: "disease", id: "d", slug: "d", a_label: "amyotrophic lateral sclerosis", a_synonyms: '["ALS"]', a_id: "DOID:332" };
const IMATINIB = { type: "compound", id: "c", slug: "c", a_label: "imatinib", a_pubchem: "PUBCHEM:5291" };
const NUMBERED = { type: "project", id: "p", slug: "p", a_label: "PR002043", a_description: "BACKGROUND: Frequent injury requires constant restoration of the skin barrier. More follows.", m2o_dcc: { a_label: "Metabolomics" } };
const BARE = { type: "project", id: "q", slug: "q", a_label: "X1" };

/** The Workbench, and databases that find nothing. @param {Record<string, any[]>} has what it has for a search @param {number} [fails] */
async function ask(words, has, fails) {
  const searched = [];
  const fetch = async (/** @type {string} */ url) => {
    const u = new URL(url);
    const json = (/** @type {unknown} */ b, status = 200) => new Response(JSON.stringify(b), { status });
    if (u.host !== "cfde.cloud") {
      if (/_search|es_proxy|get_es_data/.test(url)) return json({ es_response: { hits: { hits: [], total: { value: 0 } } }, hits: { hits: [], total: { value: 0 } } });
      if (/esearch/.test(url)) return json({ esearchresult: { count: "0", idlist: [] } });
      return json({ results: [], studies: [], totalCount: 0, targets: [], mechanisms: [], molecules: [] });
    }
    if (fails) return json({}, fails);
    const q = JSON.parse(u.searchParams.get("input"));
    searched.push(q);
    const items = has[q.search] ?? [];
    if (u.pathname.endsWith("/types")) return items.length ? json({ result: { data: { types: [{ key: "file", doc_count: 315 }, { key: "project", doc_count: 1 }, { key: "gene", doc_count: 9 }], total: 325 } } }) : json({}, 404);
    return json({ result: { data: { items: items.filter((d) => q.facet[0].split(" OR ").includes(`type:${d.type}`)) } } });
  };
  let part;
  await lookUp(understand(words), { on: asker({ fetch: /** @type {any} */ (fetch), gap: 0 }), tell: (p) => p.key === "cfde" && (part = p) });
  return { part, searched };
}

describe("the CFDE Workbench", () => {
  it("gives the thing by that name, what there is on it, and projects that say what they are", async () => {
    const { part } = await ask("aprf", { aprf: [SOD1, GENE, NUMBERED, BARE] });
    expect(part).toMatchObject({ state: "done", total: 325, more: "https://cfde.cloud/data/processed/search/aprf" });
    expect(part.items.map((f) => [f.kind, f.title])).toEqual([["target", "STAT3"], ["dataset", "Frequent injury requires constant restoration of the skin barrier"]]);
    // Genes are only tied to it: they aren't counted as data.
    expect(part.held).toEqual([{ label: "project", n: 1, url: "https://cfde.cloud/data/processed/search/aprf/project" }, { label: "files", n: 315, url: "https://cfde.cloud/data/processed/search/aprf/file" }]);
  });

  it("takes a disease before a gene that only shares its short name", async () => {
    expect((await ask("ALS", { ALS: [SOD1, ALS] })).part.items.map((f) => f.title)).toEqual(["Amyotrophic lateral sclerosis"]);
  });

  it("says nothing was found, and not that it failed, when it has nothing", async () => {
    expect((await ask("zzqqxx", {})).part).toMatchObject({ state: "done", total: 0, items: [], held: [] });
    expect((await ask("zzqqxx", {}, 500)).part.state).toBe("failed");
  });

  it("isn't asked about PubMed's own syntax", async () => {
    expect((await ask("microglia[ti] AND plaque[ti]", {})).searched).toEqual([]);
  });

  it("names a clip by the identifiers it gives", async () => {
    const ref = async (/** @type {any} */ d) => (await itemAddOp(/** @type {any} */ (cfdeFinding(d).capture), { folder: null, installId: "x".repeat(16) })).ref;
    expect(await Promise.all([GENE, ALS, IMATINIB].map(ref))).toEqual(["ensembl:ENSG00000168610", "doid:332", "pubchem:5291"]);
  });

  it("is known by its pages", () => {
    const at = (type, title) => detect({ url: `https://cfde.cloud/data/processed/entity/${type}/x`, page: { title: `CFDE Data Portal | T | ${title}`, h1: `${title} (T)` } });
    expect(at("gene", "STAT3")).toMatchObject({ kind: "target", title: "STAT3" });
    expect([at("disease", "a"), at("gene_set", "b"), at("project", "c"), at("compound", "d")].map((d) => d.kind)).toEqual(["ontology_term", "geneset", "dataset", "compound"]);
    expect(detect({ url: "https://cfde.cloud/info", page: {} }).kind).not.toBe("dataset");
  });
});

describe("an event", () => {
  it("is known on the sites events are signed up for, and on an organization's own", () => {
    const kind = (url, page = {}) => detect({ url, page }).kind;
    for (const url of ["https://web.cvent.com/event/0000-1111/summary", "https://example.zoom.us/webinar/register/WN_abc", "https://nih.zoomgov.com/meeting/register/abc", "https://events.teams.microsoft.com/event/1@2", "https://www.example.org/events/fall-2027-meeting", "https://www.example.org/webinars/cfde-tools-101"]) expect(kind(url), url).toBe("event");
    for (const url of ["https://www.example.org/events", "https://www.example.org/events/past-events", "https://www.example.org/events/category/all-hands"]) expect(kind(url), url).toBe("webpage");
    expect(kind("https://www.example.org/news-events/press-announcements/a-new-drug")).toBe("news");
  });

  it("gets its name from a letter of invitation", () => {
    expect(detect({ url: "https://x.zoom.us/webinar/register/WN_a", page: { title: "Webinar Registration", meta: { "og:title": ["Welcome! You are invited to join a webinar: CFDE tools. After registering, you will receive a confirmation email."] } } }).title).toBe("CFDE tools");
  });

  it("says when it is as the page does, without guessing a time zone", () => {
    for (const [start, end, words] of [
      ["2026-10-20", "2026-10-21", "Oct 20 to 21, 2026"],
      ["2026-10-30", "2026-11-02", "Oct 30 to Nov 2, 2026"],
      ["2026-12-30", "2027-01-02", "Dec 30, 2026 to Jan 2, 2027"],
      ["2026-10-20T09:00:00-05:00", "2026-10-20T17:30:00-05:00", "Oct 20, 2026, 9:00 AM to 5:30 PM (UTC\u22125)"],
      ["2026-10-20T13:00", undefined, "Oct 20, 2026, 1:00 PM"],
      ["2026-10-20T00:00:00Z", undefined, "Oct 20, 2026"],
      ["2026-10-20", "2026-10-01", "Oct 20, 2026"],
      ["next week", undefined, ""],
    ])
      expect(whenOf(start, end), String(start)).toBe(words);
  });

  it("keeps its days and its place, and they're what is shared, without the note", () => {
    const page = { jsonld: [{ types: ["Event"], name: "All hands", start: "2027-03-02", end: "2027-03-03", place: "Example Hotel, Rockville, MD", datePublished: "2026-12-01" }] };
    const url = "https://www.example.org/events/all-hands-2027";
    const d = detect({ url, page });
    const card = cardOf(page, url, d);
    expect(card.published).toBe("2027-03-02");
    expect(figures(card).map((f) => f.value)).toEqual(["Mar 2 to 3, 2027", "Example Hotel, Rockville, MD"]);
    expect(eventText({ ...d, ...card, url, note: "private" })).toBe(`All hands\nWhen: Mar 2 to 3, 2027\nWhere: Example Hotel, Rockville, MD\n${url}`);
  });
});
