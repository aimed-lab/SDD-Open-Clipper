// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { evidenceOf, looksLikeName, nameKey, peopleOf, personRef, tidyName, withEvidence, EVIDENCE_MAX } from "../src/lib/people.js";
import { evidenceFor, itemAddOp, refFor } from "../src/lib/item.js";

describe("names", () => {
  it("are written as people say them", () => {
    for (const [raw, name] of [["LOVELACE, Ada K., PhD", "Ada K. Lovelace"], ["Prof. Dr. Ada Lovelace", "Ada Lovelace"], ["Zhou, Peng", "Peng Zhou"], ["Jane Doe, MD, PhD, FACS", "Jane Doe"], ["O'BRIEN-SMITH, Mary", "Mary O'Brien-Smith"], ["José García", "José García"], ["Ada Lovelace 1,2*", "Ada Lovelace"]]) expect(tidyName(raw)).toBe(name);
  });
  it("are told from titles, places and sentences", () => {
    for (const s of ["Ada Lovelace", "Ludwig van Beethoven", "Ben Hu", "Van Tran", "Maria de la Cruz", "J. Y. Chen", "王小明", "Zheng-Li Shi"]) expect(looksLikeName(s), s).toBe(true);
    for (const s of ["Kinase", "University of Alabama", "AI for Cancer Research", "Drug Discovery", "Targeting KRAS: a grant", "contact@example.org", "A pneumonia outbreak associated with a new coronavirus", ""]) expect(looksLikeName(s), s).toBe(false);
  });
  it("match however they're accented, cased or ordered", () => {
    expect(nameKey("GARCÍA, José")).toBe(nameKey("Jose Garcia"));
    expect(nameKey("Zheng-Li Shi")).toBe(nameKey("SHI, Zheng-Li"));
  });
});

describe("the people on a page", () => {
  const d = (o) => ({ kind: "paper", authors: [], ...o });
  it("a paper offers its authors, with where they work", () => {
    const people = peopleOf({ people: [{ name: "Zhou, Peng", role: "Wuhan Institute of Virology" }, { name: "Shi, Zheng-Li", orcid: "https://orcid.org/0000-0001-8089-163X" }] }, d({ authors: ["Zhou, Peng", "Hu, Ben"] }));
    expect(people).toEqual([
      { name: "Peng Zhou", role: "Wuhan Institute of Virology", orcid: null },
      { name: "Zheng-Li Shi", role: null, orcid: "0000-0001-8089-163X" },
      { name: "Ben Hu", role: null, orcid: null },
    ]);
  });
  it("a highlighted name comes first, and a profile is one person's", () => {
    expect(peopleOf({}, d({ authors: ["Ada Lovelace"], quote: "Grace Hopper" }))[0].name).toBe("Grace Hopper");
    expect(peopleOf({ title: "Ada Lovelace, PhD | Example University" }, d({ kind: "expert" })).map((p) => p.name)).toEqual(["Ada Lovelace"]);
    expect(peopleOf({ title: "Ada Lovelace - Professor - Example University | LinkedIn", people: [{ name: "Someone Else" }] }, d({ kind: "expert" })).map((p) => p.name)).toEqual(["Ada Lovelace"]);
  });
});

describe("evidence", () => {
  const e = (n) => ({ title: `T${n}`, url: `https://example.org/${n}`, ref: `link:${n}`, kind: "paper" });
  it("is each page once, the newest kept", () => {
    expect(withEvidence([e(1)], e(1))).toBeNull();
    expect(withEvidence([e(1)], { ...e(2), url: e(1).url })).toBeNull();
    let all = [];
    for (let n = 0; n < EVIDENCE_MAX + 3; n++) all = withEvidence(all, e(n)) ?? all;
    expect(all).toHaveLength(EVIDENCE_MAX);
    expect(all[all.length - 1].title).toBe(`T${EVIDENCE_MAX + 2}`);
    expect(evidenceOf({ evidence: [null, "x", { title: "ok" }] })).toHaveLength(1);
    expect(evidenceOf(null)).toEqual([]);
  });

  const paper = { mode: "page", url: "https://example.org/p", kind: "expert", title: "Zheng-Li Shi", ids: { doi: "10.1000/xyz" }, pageKind: "paper", pageTitle: "A paper", published: "2020/03/12", people: [{ name: "Zheng-Li Shi", role: "Virologist", orcid: null }] };
  it("is the page the expert was found on, by the page's own name", async () => {
    expect(await evidenceFor(paper)).toMatchObject({ title: "A paper", kind: "paper", ref: "doi:10.1000/xyz", url: "https://example.org/p", date: "2020-03-12" });
    const op = await itemAddOp(paper, { folder: null, installId: "12345678-x" });
    expect(op).toMatchObject({ kind: "expert", title: "Zheng-Li Shi", summary: "Virologist", data: { role: "Virologist", evidence: [{ title: "A paper" }] } });
    // The person isn't the paper: neither its DOI nor its address names them.
    expect(op.ref).toBe(await personRef({ name: "SHI, Zheng-Li" }));
    expect(op.data.ids).toBeUndefined();
  });
  it("a profile is the person's own page, not evidence", async () => {
    const own = { ...paper, pageKind: "expert", ids: { orcid: "0000-0002-1825-0097" }, url: "https://orcid.org/0000-0002-1825-0097" };
    expect(await evidenceFor(own)).toBeNull();
    expect(await refFor(own)).toBe("orcid:0000-0002-1825-0097");
  });
});
