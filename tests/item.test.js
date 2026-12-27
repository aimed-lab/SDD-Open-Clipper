// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { clip, fitData, folderCreateOp, httpsOrNull, itemAddOp, refFor, NOTE_MAX } from "../src/lib/item.js";
import { LIMITS } from "../src/lib/types.js";

const paper = {
  mode: /** @type {const} */ ("page"),
  url: "https://pubmed.ncbi.nlm.nih.gov/32015507/",
  kind: "paper",
  title: "  A pneumonia outbreak\n associated with a new coronavirus ",
  summary: "Since December 2019…",
  ids: { pmid: "32015507", doi: "10.1038/s41586-020-2012-7" },
  authors: ["Zhou, P."],
  journal: "Nature",
  site: "pubmed.ncbi.nlm.nih.gov",
};

describe("itemAddOp", () => {
  it("makes an item.add the console accepts", async () => {
    const op = await itemAddOp(paper, { folder: "f-1", installId: "0123456789abcdef" });
    expect(op.op).toBe("item.add");
    expect(op.ref).toBe("doi:10.1038/s41586-020-2012-7");
    expect(op.kind).toBe("paper");
    expect(op.title).toBe("A pneumonia outbreak associated with a new coronavirus");
    expect(op.url).toBe(paper.url);
    expect(op.folder).toBe("f-1");
    expect(op.key).toMatch(LIMITS.KEY_RE);
    expect(op.key.startsWith("tb.01234567.")).toBe(true);
    expect(op.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(LIMITS.KIND_RE.test(op.kind)).toBe(true);
    expect(op.data).toMatchObject({ via: "clipper", v: 1, mode: "page", ids: paper.ids, authors: ["Zhou, P."], journal: "Nature" });
    expect(JSON.stringify(op.data).length).toBeLessThanOrEqual(LIMITS.DATA_MAX);
  });

  it("keeps a quote as its own item, with the passage as its summary", async () => {
    const op = await itemAddOp({ ...paper, mode: "selection", pageUrl: paper.url, quote: "Bat  coronavirus\r\nRaTG13" }, { folder: null, installId: "x".repeat(16) });
    expect(op.ref).toMatch(/^quote:[0-9a-f]{40}$/);
    expect(op.summary).toBe("Bat coronavirus\nRaTG13");
    expect(op.data?.quote).toBe("Bat coronavirus\nRaTG13");
    expect(op.folder).toBeNull();
  });

  it("keeps an http page's address in data, not as the item's link", async () => {
    const op = await itemAddOp({ mode: "page", url: "http://lab.example.edu/protocol", kind: "webpage", title: "" }, { folder: null, installId: "a".repeat(16) });
    expect(op.url).toBeUndefined();
    expect(op.data?.page_url).toBe("http://lab.example.edu/protocol");
    expect(op.title).toBe("lab.example.edu");
    expect(op.ref).toMatch(/^link:/);
  });

  it("saves a link's target, naming it by the link's text", async () => {
    const op = await itemAddOp(
      { mode: "link", url: "https://github.com/nf-core/rnaseq", pageUrl: "https://blog.example.org/post", kind: "tool", title: "", linkText: "nf-core/rnaseq", ids: { github: "nf-core/rnaseq" } },
      { folder: null, installId: "a".repeat(16) },
    );
    expect(op.ref).toBe("github:nf-core/rnaseq");
    expect(op.title).toBe("nf-core/rnaseq");
    expect(op.data).toMatchObject({ page_url: "https://blog.example.org/post", link_text: "nf-core/rnaseq", mode: "link" });
  });

  it("cuts long text to the console's limits", async () => {
    const op = await itemAddOp(
      { ...paper, title: "T".repeat(900), note: "n".repeat(3000), mode: "selection", quote: "q".repeat(30_000), authors: Array(50).fill("Author Name") },
      { folder: null, installId: "a".repeat(16) },
    );
    expect(Array.from(op.title).length).toBe(LIMITS.TITLE_MAX);
    expect(Array.from(op.note ?? "").length).toBe(NOTE_MAX);
    expect(Array.from(op.summary ?? "").length).toBe(LIMITS.TEXT_MAX);
    expect(JSON.stringify(op.data).length).toBeLessThanOrEqual(LIMITS.DATA_MAX);
    expect(/** @type {string[]} */ (op.data?.authors).length).toBeLessThanOrEqual(20);
  });

  it("refuses a type there isn't, and a name that isn't one", async () => {
    await expect(itemAddOp({ ...paper, kind: "Paper!" }, { folder: null, installId: "a".repeat(16) })).rejects.toThrow(/Unknown type/);
    await expect(itemAddOp(paper, { folder: null, installId: "a".repeat(16), ref: "not a name" })).rejects.toThrow(/can't be named/);
  });

  it("names a thing by its identifier when it has one, and by its address when not", async () => {
    expect(await refFor({ ...paper, ids: { pmid: "1" } })).toBe("pubmed:1");
    expect(await refFor({ ...paper, ids: {} })).toMatch(/^link:/);
  });
});

describe("the identifiers in an item", () => {
  const where = { folder: null, installId: "a".repeat(16) };

  it("puts the DOI, PubMed number and date where they're found first", async () => {
    const op = await itemAddOp({ ...paper, published: "2020/03/12" }, where);
    expect(op.data).toMatchObject({ doi: "10.1038/s41586-020-2012-7", pmid: "32015507", published: "2020/03/12", date_iso: "2020-03-12" });
  });

  it("puts a trial's number there only for a trial, not for a paper about one", async () => {
    const trial = await itemAddOp({ mode: "page", url: "https://clinicaltrials.gov/study/NCT04280705", kind: "trial", title: "ACTT", ids: { nct: "NCT04280705" } }, where);
    expect(trial.ref).toBe("clinicaltrials:NCT04280705");
    expect(trial.data?.nct).toBe("NCT04280705");
    const about = await itemAddOp({ ...paper, ids: { ...paper.ids, nct: "NCT04280705" } }, where);
    expect(about.data?.nct).toBeUndefined();
    expect(/** @type {any} */ (about.data?.ids).nct).toBe("NCT04280705");
  });
});

describe("helpers", () => {
  it("counts characters as people do", () => {
    expect(clip("🧬🧬🧬", 2)).toBe("🧬…");
    expect(clip("abc", 3)).toBe("abc");
    expect(clip(null, 3)).toBe("");
  });

  it("keeps only https links without a user name", () => {
    expect(httpsOrNull("https://a.example/x")).toBe("https://a.example/x");
    expect(httpsOrNull("http://a.example/x")).toBeNull();
    expect(httpsOrNull("https://u:p@www.example.org/x")).toBeNull();
    expect(httpsOrNull(`https://a.example/${"x".repeat(2100)}`)).toBeNull();
    expect(httpsOrNull("not a url")).toBeNull();
  });

  it("fits any copy within 16 KB", () => {
    const d = fitData({ quote: "q".repeat(40_000), authors: Array(500).fill("A".repeat(100)), ids: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`k${i}`, "v".repeat(300)])), extra: "e".repeat(20_000) });
    expect(JSON.stringify(d).length).toBeLessThanOrEqual(LIMITS.DATA_MAX);
  });

  it("makes folders with a name and an id", () => {
    const op = folderCreateOp("  Kinase   inhibitors ", { parent: null, installId: "a".repeat(16) });
    expect(op).toMatchObject({ op: "folder.create", name: "Kinase inhibitors", parent: null });
    expect(() => folderCreateOp("   ", { parent: null, installId: "a".repeat(16) })).toThrow();
    expect(Array.from(folderCreateOp("n".repeat(500), { parent: "p", installId: "a".repeat(16) }).name).length).toBe(LIMITS.NAME_MAX);
  });
});
