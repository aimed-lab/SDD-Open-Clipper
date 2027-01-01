// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// The guides say what the extension does: their links lead somewhere, and what they say about it is still so.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FORMATS } from "../src/lib/export.js";
import { FILE_MAX } from "../src/lib/import.js";
import { NOTE_MAX } from "../src/lib/item.js";
import { SOURCES, SPECIES, understand } from "../src/lib/lookup.js";
import { HOMES, TYPES } from "../src/lib/types.js";

const root = new URL("../", import.meta.url);
const read = (/** @type {string} */ f) => readFileSync(new URL(f, root), "utf8");
const pages = [...readdirSync(root).filter((f) => f.endsWith(".md")), ...readdirSync(new URL("docs/", root)).filter((f) => f.endsWith(".md")).map((f) => `docs/${f}`)];
/** A heading's address, as GitHub makes it. */
const slug = (/** @type {string} */ h) => h.toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, "").trim().replace(/ /g, "-");
const headings = (/** @type {string} */ f) => [...read(f).matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1]));
const guide = read("docs/USER_GUIDE.md");
const faq = read("docs/FAQ.md");

describe("the guides", () => {
  it("link only to files and headings that are there", () => {
    const broken = [];
    for (const page of pages) {
      for (const [, to] of read(page).matchAll(/(?:\]\(|src=")([^)"\s]+)/g)) {
        if (/^[a-z]+:/i.test(to)) continue;
        const [path, hash] = to.split("#");
        const file = path ? new URL(path, new URL(page, root)) : new URL(page, root);
        const name = file.href.slice(root.href.length);
        if (!existsSync(file) || (hash && !headings(name).includes(hash))) broken.push(`${page}: ${to}`);
      }
    }
    expect(broken).toEqual([]);
  });

  it("put each type in the folder it goes in", () => {
    for (const [home, { folder }] of Object.entries(HOMES)) {
      const row = guide.split("\n").find((l) => l.startsWith(`| ${folder} |`))?.split("|").map((c) => c.trim());
      expect(row?.[2], folder).toBe(TYPES.filter((t) => t.home === home && t.collection).map((t) => t.collection).join(", "));
    }
  });

  it("name the databases, organisms, files, keys and limits there are", () => {
    for (const s of Object.values(SOURCES)) expect(faq).toContain(s.name);
    for (const [name] of Object.values(SPECIES)) expect(guide.toLowerCase()).toContain(name.toLowerCase().replace("’", "'"));
    for (const f of Object.values(FORMATS)) expect(guide).toContain(f.label);
    const { commands, omnibox, version, minimum_chrome_version } = JSON.parse(read("src/manifest.json"));
    for (const c of Object.values(commands)) if (c.suggested_key) expect(guide).toContain(c.suggested_key.default.split("+").map((/** @type {string} */ k) => `<kbd>${k}</kbd>`).join("+"));
    expect(guide).toContain(`\`${omnibox.keyword}\``);
    for (const page of [guide, faq]) {
      expect(page).toContain(version);
      expect(page).toContain(`version ${minimum_chrome_version} or later`);
      expect(page).toContain(`${NOTE_MAX} characters`);
    }
    expect(faq).toContain(`${FILE_MAX / 1e6} MB`);
  });

  it("say rightly that a variant is known by its rs number alone", () => {
    expect(understand("rs75932628")?.kind).toBe("rsid");
    expect(understand("BRAF V600E")?.kind).toBe("words");
  });
});
