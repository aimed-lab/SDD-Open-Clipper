// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { FORMATS, exportAs } from "../src/lib/export.js";

const folder = { key: "f", op: { op: "folder.create", key: "f", id: "f", name: "Research", parent: null }, label: {}, created_at: "2026-12-20T10:00:00Z" };
const item = (o) => ({ key: o.id, op: { op: "item.add", key: o.id, folder: "f", ref: `link:${o.id}`, kind: "webpage", ...o }, label: {}, created_at: "2026-12-21T10:00:00Z" });
const entries = /** @type {any[]} */ ([
  folder,
  item({ id: "a", kind: "paper", ref: "doi:10.1000/1", title: "Microglia,\nin \"plaques\"", summary: "What they do.", url: "https://example.org/a", note: "Read it", data: { authors: ["Lovelace, Ada", "Hopper, Grace"], journal: "Example J", date_iso: "2026-12-01", doi: "10.1000/1", ids: { doi: "10.1000/1", pmid: "9" } } }),
  item({ id: "b", title: "=HYPERLINK(\"https://example.org\")", folder: null }),
]);

describe("the library as a file", () => {
  it("is RIS for a reference manager", () => {
    const r = exportAs("ris", entries);
    const [a, b] = r.text.split("\r\n\r\n");
    expect(a.split("\r\n")).toEqual(["TY  - JOUR", 'TI  - Microglia, in "plaques"', "AU  - Lovelace, Ada", "AU  - Hopper, Grace", "T2  - Example J", "PY  - 2026", "DA  - 2026/12/01", "DO  - 10.1000/1", "AN  - 9", "AB  - What they do.", "N1  - Read it", "KW  - Paper", "KW  - Research", "UR  - https://example.org/a", "ER  - "]);
    expect(b).toMatch(/^TY {2}- ELEC\r\nTI {2}- =HYPERLINK/);
  });

  it("says who the authors are the way a reference manager needs it, and a patent's number", () => {
    const authors = ["Ana Silva", "Ludwig van Beethoven", "Qin Q", "Rivera, Ana", "The Example Consortium", "UK Biobank Study"];
    const { text } = exportAs("ris", [item({ id: "p", kind: "patent", title: "P", data: { authors, date_iso: "2026-01", ids: { patent: "US5521184A" } } })]);
    expect([...text.matchAll(/^AU {2}- (.*)\r$/gm)].map((m) => m[1])).toEqual(["Silva, Ana", "van Beethoven, Ludwig", "Qin, Q.", "Rivera, Ana", "The Example Consortium", "UK Biobank Study"]);
    expect(text).toContain("SN  - US5521184A\r\n");
    expect(text).toContain("DA  - 2026/01\r\n");
  });

  it("is CSV for a spreadsheet, where a title can't run as a formula", () => {
    const lines = exportAs("csv", entries).text.split("\r\n");
    expect(lines[0]).toBe("\uFEFFType,Title,Authors,Source,Date,Folder,Note,Address,Identifiers,Summary,Evidence,Saved");
    expect(lines[1]).toBe('Paper,"Microglia, in ""plaques""","Lovelace, Ada; Hopper, Grace",Example J,2026-12-01,Research,Read it,https://example.org/a,doi:10.1000/1; pmid:9,What they do.,,2026-12-21');
    expect(lines[2]).toMatch(/^Web page,"'=HYPERLINK\(""https/);
  });

  it("is JSON with everything there is", () => {
    const all = JSON.parse(exportAs("json", entries).text);
    expect(all.folders).toEqual([{ id: "f", name: "Research", parent: null }]);
    expect(all.items[0]).toMatchObject({ id: "a", kind: "paper", data: { journal: "Example J" }, folder_path: "Research", saved_at: "2026-12-21T10:00:00Z" });
    expect(all.items[1].folder_path).toBe("");
  });

  it("has a name for the day, and nothing for a format there isn't", () => {
    for (const f of Object.keys(FORMATS)) expect(exportAs(f, []).name).toMatch(new RegExp(`^clipper-library-\\d{4}-\\d\\d-\\d\\d\\.${f}$`));
    expect(exportAs("toString", entries).ok).toBe(false);
  });
});
