// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { exportAs } from "../src/lib/export.js";
import { FILE_VERSION, importFrom } from "../src/lib/import.js";
import { libraryOf } from "../src/lib/library.js";
import { pathOf } from "../src/lib/filing.js";
import { LIMITS } from "../src/lib/types.js";
import { dataBytes, folderCreateOp, itemAddOp } from "../src/lib/item.js";

const IID = "11111111-2222-4333-8444-555555555555";
const entry = (op, created_at = "2026-12-20T10:00:00.000Z") => ({ key: op.key, op, label: {}, created_at });
const capture = (kind, title, o = {}) => ({ mode: "page", url: `https://example.org/${title.toLowerCase().replace(/\s+/g, "-")}`, kind, title, ids: {}, ...o });

/** A library with what an export has to carry: two levels of folders, an expert, a skill, a quote. */
async function library() {
  const outer = folderCreateOp("Research", { parent: null, installId: IID });
  const inner = folderCreateOp("Papers", { parent: outer.id, installId: IID });
  const add = (c, folder) => itemAddOp(c, { folder, installId: IID });
  return [
    entry(outer),
    entry(inner),
    entry(await add(capture("paper", "Microglia in plaques", { ids: { doi: "10.1000/1", pmid: "9" }, authors: ["Lovelace, Ada"], journal: "Example J", published: "2026-12-01", note: "Read it", summary: "What they do.", stats: { citations: 4 }, cover: "https://example.org/a.png" }), inner.id)),
    entry(await add(capture("expert", "Ada Lovelace", { pageKind: "paper", pageTitle: "Notes on the engine", url: "https://example.org/notes" }), outer.id), "2026-12-21T10:00:00.000Z"),
    entry(await add(capture("skill", "deseq2", { ids: { agent_skill: "lab/tools@deseq2" }, facts: { license: "MIT" }, skill: { name: "deseq2", text: "---\nname: deseq2\n---\n\n# Steps\n\n1. Count.", text_from: "file", repo: "lab/tools", license: "MIT" } }), null)),
    entry(await add(capture("webpage", "A page", { mode: "selection", quote: "Two lines\nof it" }), null)),
  ];
}
const file = (entries) => /** @type {any} */ (exportAs("json", entries)).text;
const read = (text, had = []) => /** @type {any} */ (importFrom(text, had, IID));
const one = (item, more = {}) => JSON.stringify({ version: 1, folders: [], items: [{ ref: "doi:10.1000/2", kind: "paper", title: "T", ...item }], ...more });
/** Without what is new each time. */
const gist = (entries) => {
  const m = libraryOf(entries);
  return entries.filter((e) => e.op.op === "item.add").map(({ op: { key: _k, folder, ...op }, created_at }) => ({ ...op, path: pathOf(m, folder), created_at }));
};

describe("an exported file, read back in", () => {
  it("is the same library in an empty browser, details, folders and dates included", async () => {
    const had = await library();
    const r = read(file(had));
    expect(r).toMatchObject({ ok: true, added: 4, there: 0, unread: 0 });
    expect(gist(r.entries)).toEqual(gist(had));
    expect(Object.values(libraryOf(r.entries).folders).map((f) => pathOf(libraryOf(r.entries), f.id))).toEqual(["Research", "Research › Papers"]);
  });

  it("adds nothing the second time, nor what is there under another of its names", async () => {
    const had = await library();
    expect(read(file(had), had)).toMatchObject({ added: 0, there: 4, entries: [] });
    for (const other of [{ ref: "pubmed:9" }, { ref: "link:x", data: { ids: { doi: "10.1000/1" } } }, { ref: "link:y", url: "https://doi.org/10.1000/1" }]) expect(read(one(other), had), other.ref).toMatchObject({ added: 0, there: 1 });
    expect(read(one({ ref: "pubmed:10" }), had)).toMatchObject({ added: 1, there: 0 });
  });

  it("joins folders of the same name, and makes the rest once", async () => {
    const had = [entry(folderCreateOp("research", { parent: null, installId: IID }))];
    const r = read(file(await library()), had);
    expect(r.entries.filter((e) => e.op.op === "folder.create").map((e) => [e.op.name, e.op.parent])).toEqual([["Papers", had[0].op.id]]);
  });

  it("has at most two levels of folders, whatever the file says", () => {
    const folders = [["a", null], ["b", "a"], ["c", "b"], ["x", "y"], ["y", "x"], ["z", "gone"]].map(([id, parent]) => ({ id, name: `F ${id}`, parent }));
    const m = libraryOf(read(one({ folder: "c" }, { folders })).entries);
    for (const f of Object.values(m.folders)) if (f.parent) expect(m.folders[f.parent].parent).toBeNull();
    expect(pathOf(m, Object.values(m.items)[0].folder)).toBe("F a › F c");
  });
});

describe("a file someone changed", () => {
  it("is refused when it isn't one, or is newer", () => {
    for (const t of ["", "x", "null", "[]", "{}", '{"version":1,"items":[]}', '{"items":[],"folders":[]}']) expect(read(t).ok, t).toBe(false);
    expect(read(JSON.stringify({ version: FILE_VERSION + 1, folders: [], items: [] })).message).toMatch(/newer version/);
  });

  it("brings in no address but https, in any field", () => {
    const bad = "javascript:alert(1)";
    const { entries } = read(JSON.stringify({ version: 1, folders: [], items: [
      { ref: "link:x", kind: "webpage", title: "T", url: bad, data: { image: "http://example.org/a.png", cover: bad } },
      { ref: "person:x", kind: "expert", title: "Ada Lovelace", data: { evidence: [{ title: "E", ref: "link:e", kind: "nonsense", url: bad, date: "2026-99-99" }, { title: 1 }, null] } },
    ] }));
    const [page, expert] = entries.map((e) => e.op);
    expect(page).not.toHaveProperty("url");
    expect(page.data).not.toHaveProperty("image");
    expect(expert.data.evidence).toEqual([{ title: "E", ref: "link:e", kind: "webpage", url: null, date: "2026" }]);
  });

  it("is cut to size, and loses what has the wrong shape", () => {
    const { entries } = read(one({ id: "__proto__", title: "t".repeat(9000), summary: "s".repeat(9000), note: "n".repeat(900), data: { ids: "no", stats: { citations: "many", views: 3 }, authors: [1, "A B", {}], quote: "q".repeat(50_000), mine: { a: { b: 1 } }, skill: { name: "s" } }, saved_at: "2999-01-01" }));
    const { op, created_at } = entries[0];
    expect(op.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(op.title).toHaveLength(LIMITS.TITLE_MAX);
    expect(op.summary).toHaveLength(LIMITS.TEXT_MAX);
    expect(op.note).toHaveLength(100);
    expect(dataBytes(op.data)).toBeLessThanOrEqual(LIMITS.DATA_MAX);
    expect(op.data).toMatchObject({ stats: { views: 3 }, authors: ["A B"] });
    for (const k of ["ids", "mine", "skill"]) expect(op.data).not.toHaveProperty(k);
    expect(Date.parse(created_at)).toBeLessThanOrEqual(Date.now());
  });

  it("says how many it couldn't read, and brings in the others", () => {
    const items = [null, 1, {}, { ref: "no", kind: "paper", title: "T" }, { ref: "doi:1", kind: "spaceship", title: "T" }, { ref: "doi:2", kind: "paper", title: " " }, { ref: "doi:3", kind: "publication", title: "Fine" }];
    const r = read(JSON.stringify({ version: 1, folders: [null, { id: 1 }], items }));
    expect(r).toMatchObject({ added: 1, unread: 6 });
    expect(r.entries[0].op.kind).toBe("paper");
  });
});
