// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { filedAlready, homeOf, makePlace, pathOf, placeFor, sameThing } from "../src/lib/filing.js";
import { folderTree, libraryOf } from "../src/lib/library.js";
import { HOMES, TYPES } from "../src/lib/types.js";

const folder = (id, name, o = {}) => ({ id, name, parent: null, position: 0, created_at: "2026-12-14T00:00:00Z", ...o });
const lib = (folders = [], items = []) => ({
  folders: Object.fromEntries(folders.map((f) => [f.id, f])),
  items: Object.fromEntries(items.map((i) => [i.id, { url: null, title: i.id, created_at: "", ...i }])),
});

describe("placeFor", () => {
  it("has a place for every type", () => {
    for (const t of TYPES) {
      const p = placeFor(lib(), t.kind);
      expect(p.make.map((m) => m.name)).toEqual([HOMES[t.home].folder, ...(t.collection ? [t.collection] : [])]);
      expect(p.make.length).toBeLessThanOrEqual(2); // folders and collections: never deeper
    }
    expect(placeFor(lib(), "news").path).toBe("Research › News");
    expect(placeFor(lib(), "vendor").path).toBe("Suppliers › Vendors");
    expect(placeFor(lib(), "project").path).toBe("Projects");
  });

  it("uses the folder that's there, by its name, and makes only what's missing", () => {
    const m = lib([folder("c", "research"), folder("n", "news", { parent: "c" })]);
    expect(placeFor(m, "news")).toEqual({ folder: "n", make: [], path: "research › news" });
    expect(placeFor(m, "grant")).toEqual({ folder: null, make: [{ name: "Grants", parent: "c" }], path: "research › Grants" });
  });

  it("looks for it among the folders, not the collections in them", () => {
    expect(homeOf(lib([folder("p", "Mine"), folder("m", "Suppliers", { parent: "p" })]), "suppliers")).toBeNull();
    // Two of that name: the first one made.
    expect(homeOf(lib([folder("b", "People", { created_at: "2026-12-20T00:00:00Z" }), folder("a", "People")]), "people")?.id).toBe("a");
  });

  it("follows a collection the person moved, and forgets one that's gone", () => {
    const m = lib([folder("c", "Research"), folder("k", "KRAS"), folder("n", "Headlines", { parent: "k" })]);
    expect(placeFor(m, "news", { news: "n" })).toEqual({ folder: "n", make: [], path: "KRAS › Headlines" });
    expect(placeFor(m, "news", { news: "gone" }).path).toBe("Research › News");
  });
});

describe("makePlace", () => {
  it("makes the folder, then the collection inside it, and once", () => {
    const { ops, folder: id } = makePlace(placeFor(lib(), "trial"), "a".repeat(16));
    expect(ops.map((o) => [o.op, o.name])).toEqual([["folder.create", "Research"], ["folder.create", "Clinical trials"]]);
    expect(ops[0].parent).toBeNull();
    expect(ops[1].parent).toBe(ops[0].id);
    expect(id).toBe(ops[1].id);
    const m = libraryOf(ops.map((op) => ({ key: op.key, op, label: {}, created_at: "2026-12-22T00:00:00Z" })));
    expect(placeFor(m, "trial")).toEqual({ folder: id, make: [], path: "Research › Clinical trials" });
    expect(placeFor(m, "paper").make).toEqual([{ name: "Papers", parent: ops[0].id }]);
    expect(folderTree(m).map((f) => [f.path, f.depth])).toEqual([["Research", 0], ["Research › Clinical trials", 1]]);
  });
});

describe("sameThing and filedAlready", () => {
  const folders = [folder("c", "Research"), folder("p", "Papers", { parent: "c" }), folder("k", "KRAS")];
  const clip = { kind: "paper", ref: "doi:10.1038/s41586-020-2012-7", url: "https://www.nature.com/articles/s41586-020-2012-7", ids: { doi: "10.1038/s41586-020-2012-7" } };
  const other = { id: "o", folder: "c", ref: "openalex:W3001118548", kind: "paper", url: "https://doi.org/10.1038/s41586-020-2012-7" };

  it("finds a paper that was saved under another name, wherever the person has it", () => {
    for (const at of ["c", "k"]) {
      const m = lib(folders, [{ ...other, folder: at }]);
      const same = sameThing(Object.values(m.items), clip);
      expect(same.map((i) => i.id)).toEqual(["o"]);
      expect(filedAlready(m, same, "paper", "p")?.id).toBe("o");
    }
    expect(pathOf(lib(folders), "p")).toBe("Research › Papers");
  });

  it("lets a page clipped as one type be clipped again as a better one", () => {
    const url = "https://example.org/a-story";
    const m = lib(folders, [{ id: "w", folder: "p", ref: "link:x", kind: "webpage", url }]);
    const same = sameThing(Object.values(m.items), { kind: "news", ref: "link:x", url });
    expect(same).toHaveLength(1);
    expect(filedAlready(m, same, "news", null)).toBeNull();
    expect(filedAlready(m, same, "webpage", null)?.id).toBe("w");
  });
});
