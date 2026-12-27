// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// Skills for AI agents: what's one, from an address, a file, an install command or a list, and what's
// kept of it. Reading real pages is in the end-to-end run (it needs a browser).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { asSkill, commandSkills, firstLines, fits, frontMatter, skillAt, skillData, skillIn, skillsOn } from "../src/lib/skills.js";
import { captureTab, lean, subjectOf } from "../src/lib/capture.js";
import { dataBytes, fuller, itemAddOp } from "../src/lib/item.js";
import { libraryOf } from "../src/lib/library.js";
import { installChrome } from "./chrome-mock.js";

const FILE = `---
name: chembl-search
description: Search ChEMBL for bioactive molecules. Use when someone asks about IC50 values.
license: MIT
metadata:
  version: "1.2"
  author: Ada Example
---

# ChEMBL search

1. Ask which target it is about.
2. Look it up and give the ten strongest compounds, each with its source.
`;

const id = (/** @type {string} */ href) => skillAt(href)?.id ?? null;

describe("the address of a skill", () => {
  it("is known on code hosts, in every form the hosts give it", () => {
    for (const href of [
      "https://github.com/acme/skills/blob/main/skills/pdf/SKILL.md",
      "https://github.com/acme/skills/blob/main/skills/pdf/SKILL.md?plain=1#L3",
      "https://github.com/acme/skills/tree/main/skills/pdf",
      "https://github.com/Acme/skills/raw/refs/heads/main/skills/pdf/SKILL.md",
      "https://raw.githubusercontent.com/acme/skills/main/skills/pdf/SKILL.md",
      "https://www.skills.sh/acme/skills/pdf",
    ])
      expect(id(href), href).toBe("acme/skills@pdf");
    expect(skillAt("https://github.com/acme/skills/blob/main/skills/pdf/SKILL.md")).toMatchObject({ name: "pdf", repo: "acme/skills", path: "skills/pdf", ref: "main" });
    expect(id("https://github.com/acme/tool/tree/main/.claude/skills/triage")).toBe("acme/tool@triage");
    expect(id("https://github.com/acme/tool/blob/main/SKILL.md")).toBe("acme/tool@tool");
    expect(id("https://gitlab.com/lab/group/tool/-/blob/main/skills/dock/SKILL.md")).toBe("gitlab.com/lab/group/tool@dock");
    expect(id("https://huggingface.co/acme/model/blob/main/skills/dock/SKILL.md")).toBe("huggingface.co/acme/model@dock");
    expect(id("https://docs.example.org/.well-known/agent-skills/setup/SKILL.md")).toBe("docs.example.org@setup");
    expect(id("https://docs.example.org/skill.md")).toBe("docs.example.org/skill.md");
  });

  it("tells two skills of one name in one repository apart", () => {
    expect(id("https://github.com/acme/all/tree/main/plugins/a/skills/start")).toBe("acme/all/plugins/a@start");
    expect(id("https://github.com/acme/all/tree/main/plugins/b/skills/start")).toBe("acme/all/plugins/b@start");
  });

  it("isn't any other page's", () => {
    for (const href of [
      "https://github.com/acme/skills",
      "https://github.com/acme/skills/tree/main/skills",
      "https://github.com/acme/skills/tree/main/skills/pdf/scripts",
      "https://github.com/acme/skills/tree/main/skills/references",
      "https://github.com/acme/skills/blob/main/skills/README.md",
      "https://github.com/acme/skills/issues/12",
      "https://www.skills.sh/docs/cli/install",
      "https://www.skills.sh/acme/skills",
      "https://example.org/careers/skills/python",
      "not an address",
    ])
      expect(id(href), href).toBeNull();
  });
});

describe("what a skill says about itself", () => {
  it("is read from the lines at its top, however they're written", () => {
    expect(frontMatter(FILE)).toMatchObject({ name: "chembl-search", description: "Search ChEMBL for bioactive molecules. Use when someone asks about IC50 values.", license: "MIT", version: "1.2", author: "Ada Example" });
    expect(frontMatter(FILE)?.body.startsWith("# ChEMBL search")).toBe(true);
    const folded = frontMatter("---\r\nname: 'a-b'\r\ndescription: >-\r\n  One line\r\n  and another.\r\nallowed-tools:\r\n  - Read\r\n  - Bash(git:*)\r\n---\r\nDo it.");
    expect(folded).toMatchObject({ name: "a-b", description: "One line and another.", allowed_tools: "Read, Bash(git:*)", body: "Do it." });
    expect(frontMatter('---\nname: x\ndescription: "Says \\"hi\\": always" # why\n---\nBody')?.description).toBe('Says "hi": always');
  });

  it("is nothing without them", () => {
    expect(frontMatter("# A README\n\n---\nname: x\n---")).toBeNull();
    expect(frontMatter("---\nname: never closed\n")).toBeNull();
    expect(frontMatter("")).toBeNull();
  });
});

describe("a line that installs skills", () => {
  const ids = (/** @type {string} */ line) => commandSkills(line).map((s) => s.id);
  it("names them, or the whole repository", () => {
    expect(ids("$ npx skills add acme/skills --skill pdf docx -g -y")).toEqual(["acme/skills@pdf", "acme/skills@docx"]);
    expect(ids("npx skills@latest add https://github.com/acme/skills --skill=pdf")).toEqual(["acme/skills@pdf"]);
    expect(ids("npx skills add acme/skills@pdf")).toEqual(["acme/skills@pdf"]);
    expect(ids("gh skill install acme/skills pdf@v1.2")).toEqual(["acme/skills@pdf"]);
    expect(ids("npx add-skill acme/skills")).toEqual(["acme/skills"]);
    expect(commandSkills("npx skills add acme/skills")).toMatchObject([{ pack: true, name: "All skills in acme/skills", url: "https://github.com/acme/skills" }]);
  });

  it("isn't one when it's about something else, or an example of how to write one", () => {
    for (const line of ["npm install skills", "npx skills list", "npx skills add owner/repo", "npx skills add <owner>/<repo> --skill <name>", "pip install acme", "npx skills add acme/skills --skill my-skill"]) expect(ids(line), line).toEqual([]);
  });
});

describe("the skills on a page", () => {
  const TOOL = "https://github.com/acme/tool";
  it("are the page itself on a skill's file, with its instructions", () => {
    const on = skillsOn({ file: { text: FILE, from: "file", path: "skills/chembl-search/SKILL.md", ref: "main", commit: "abc" } }, "https://github.com/acme/tool/blob/main/skills/chembl-search/SKILL.md");
    expect(on.self).toMatchObject({ id: "acme/tool@chembl-search", name: "chembl-search", license: "MIT", version: "1.2", text_from: "file", path: "skills/chembl-search", commit: "abc", text: FILE });
    expect(on.list).toEqual([]);
  });

  it("are the ones a tool's page links to, shows, or says how to install, each once", () => {
    const on = skillsOn(
      {
        links: [
          { href: "https://github.com/acme/tool/tree/main/skills/dock", words: "dock: runs docking and ranks the poses it finds" },
          { href: "https://github.com/acme/tool/blob/main/skills/dock/SKILL.md", words: "SKILL.md" },
          { href: "https://github.com/acme/tool/tree/main/docs", words: "docs" },
        ],
        blocks: [FILE, "---\nname: my-skill\ndescription: What it does\n---\nInstructions go here, as many as it takes."],
        commands: ["npx skills add acme/tool --skill dock", "npx skills add other/pack"],
      },
      TOOL,
      { key: "github.com/acme/tool" },
    );
    expect(on.self).toBeNull();
    expect(on.listing).toBe(false);
    expect(on.list.map((s) => s.id)).toEqual(["acme/tool@dock", "github.com/acme/tool@chembl-search", "other/pack"]);
    expect(on.list[0].description).toBe("runs docking and ranks the poses it finds");
    expect(on.list[1].text).toBe(FILE);
  });

  it("are each folder of a repository's skills, and not what sits beside them", () => {
    const folder = { repo: "acme/skills", path: "skills", ref: "main", has: false, dirs: ["pdf", "docx", "_shared", "scripts"] };
    const on = skillsOn({ folder }, "https://github.com/acme/skills/tree/main/skills");
    expect(on).toMatchObject({ self: null, listing: true });
    expect(on.list.map((s) => s.url)).toEqual(["https://github.com/acme/skills/tree/main/skills/pdf", "https://github.com/acme/skills/tree/main/skills/docx"]);
    // A folder whose address looks like a skill's and has no SKILL.md in it is no skill.
    expect(skillsOn({ folder: { ...folder, path: "skills/group", dirs: [] } }, "https://github.com/acme/skills/tree/main/skills/group")).toMatchObject({ self: null, not: true });
  });

  it("highlighted whole, one is the skill; part of it is a passage", () => {
    expect(skillIn(FILE, "https://example.org/a", "example.org/a")).toMatchObject({ id: "example.org/a@chembl-search", text_from: "selection" });
    expect(skillIn("1. Ask which target it is about.", "https://example.org/a", "example.org/a")).toBeNull();
  });
});

describe("what's kept of a skill", () => {
  const page = /** @type {any} */ ({ url: "https://github.com/acme/tool/blob/main/skills/chembl-search/SKILL.md", pageUrl: "https://github.com/acme/tool/blob/main/skills/chembl-search/SKILL.md", site: "github.com", title: "tool/skills/chembl-search at main", stats: { stars: 5 }, facts: {}, cover: "https://example.org/a.png", people: [], quote: "", authors: [] });
  const skill = /** @type {any} */ (skillsOn({ file: { text: FILE, from: "file" } }, page.url).self);
  const op = (/** @type {any} */ s, /** @type {any} */ o = {}) => itemAddOp({ ...lean(asSkill(page, s)), note: null, ...o }, { folder: null, installId: "test-install" });

  it("is the skill, by its own name, with its instructions and where they're from", async () => {
    const o = await op(skill);
    expect(o).toMatchObject({ kind: "skill", ref: "agent_skill:acme/tool@chembl-search", title: "chembl-search", summary: "Search ChEMBL for bioactive molecules. Use when someone asks about IC50 values.", url: page.url });
    expect(o.data).toMatchObject({ authors: ["Ada Example"], facts: { version: "1.2", license: "MIT" }, skill: { name: "chembl-search", repo: "acme/tool", path: "skills/chembl-search", ref: "main", text: FILE, text_from: "file" } });
    // Not the repository's picture or its stars.
    expect(o.data).not.toHaveProperty("image");
    expect(o.data).not.toHaveProperty("stats");
  });

  it("is the first part of long instructions, whole lines of it, within what the console takes in any script", async () => {
    for (const word of ["Follow the protocol. ", "プロトコルに従ってください。", "Say \"yes\"\\no\t"]) {
      const text = `${FILE}${`${word.repeat(8)}\n`.repeat(900)}`;
      const o = await op({ ...skill, text, lines: text.split("\n").length });
      const kept = /** @type {any} */ (o.data).skill;
      expect(dataBytes(o.data)).toBeLessThanOrEqual(16_384);
      expect(kept.cut).toBe(true);
      expect(kept.lines).toBe(text.split("\n").length);
      expect(text.startsWith(`${kept.text}\n`)).toBe(true);
      expect(kept.text.length).toBeGreaterThan(2000);
      expect(fits({ ...skill, text })).toBe(false);
    }
    expect(firstLines("one\ntwo\nthree", 10)).toBe("one\ntwo");
    expect(skillData(skill)).not.toHaveProperty("cut");
  });

  it("is only a passage when that's what was highlighted", async () => {
    const o = await op(skill, { mode: "selection", quote: "Ask which target it is about." });
    expect(o.ref).toMatch(/^quote:/);
    expect(o.data).not.toHaveProperty("skill");
  });

  it("gains its instructions when it was saved from a list, and keeps what else is in it", async () => {
    const thin = await op({ ...skill, text: undefined, text_from: undefined, lines: undefined, license: "", version: "", description: "" });
    const kept = (/** @type {any} */ change) => libraryOf([{ key: "k", op: { ...thin, ...change }, label: {}, created_at: "2026-12-24T00:00:00Z" }]).items[thin.id];
    const had = kept({ data: { ...thin.data, mine: "a note", filed: "person" } });
    expect(had.skill).toEqual({ lines: 0 });
    const full = await op(skill);
    const more = fuller(had, full, "test-install");
    expect(more).toMatchObject({ op: "item.update", id: thin.id, summary: full.summary, data: { mine: "a note", filed: "person", facts: { license: "MIT" }, skill: { text: FILE } } });
    // Once it has them there's nothing to add, and the row doesn't carry them.
    const after = kept({ data: more?.data });
    expect(after.skill?.lines).toBeGreaterThan(10);
    expect(after.data).toBeUndefined();
    expect(fuller(after, full, "test-install")).toBeNull();
  });
});

describe("clipping a page with skills", () => {
  const run = vi.fn();
  const read = (/** @type {any} */ skills, /** @type {any} */ o = {}) => run.mockImplementation(async () => [{ result: { title: "", h1: "", heading: "", meta: {}, jsonld: [], canonical: "", selection: "", skills, ...o } }]);
  beforeEach(() => void (/** @type {any} */ (installChrome()).scripting = { executeScript: run }));

  it("on a skill's page the skill is saved; as any other type, the page", async () => {
    read({ file: { text: FILE, from: "file" } }, { title: "tool/skills/chembl-search/SKILL.md at main · acme/tool" });
    const s = /** @type {any} */ (await captureTab(/** @type {any} */ ({ id: 1, url: "https://github.com/acme/tool/blob/main/skills/chembl-search/SKILL.md", title: "SKILL.md" })));
    expect(s).toMatchObject({ kind: "skill", reason: "Skill for AI agents", mode: "page" });
    expect(subjectOf(s, "skill")).toMatchObject({ title: "chembl-search", ids: { agent_skill: "acme/tool@chembl-search" }, skill: { text: FILE } });
    expect(subjectOf(s, "tool").title).toMatch(/acme\/tool/);
    expect(lean(s)).not.toHaveProperty("own");
  });

  it("words highlighted on it are a passage, until the person says otherwise", async () => {
    read({ file: { text: FILE, from: "file" } }, { selection: "Ask which target it is about." });
    const s = /** @type {any} */ (await captureTab(/** @type {any} */ ({ id: 1, url: "https://github.com/acme/tool/blob/main/skills/chembl-search/SKILL.md", title: "SKILL.md" })));
    expect(s).toMatchObject({ kind: "skill", mode: "selection", quote: "Ask which target it is about." });
    expect(subjectOf(s, "skill")).toBe(s);
    expect(subjectOf(s, "skill", false).title).toBe("chembl-search");
  });

  it("a tool's page stays the tool, with its skills to pick from", async () => {
    read({ commands: ["npx skills add acme/tool --skill dock rank"] }, { title: "Acme Tool" });
    const s = /** @type {any} */ (await captureTab(/** @type {any} */ ({ id: 1, url: "https://github.com/acme/tool", title: "Acme Tool" })));
    expect(s.kind).toBe("tool");
    expect(s.skills.map((/** @type {any} */ x) => x.name)).toEqual(["dock", "rank"]);
    expect(subjectOf(s, "skill")).toBe(s);
  });

  it("a link to a skill is the skill, whatever the link says", async () => {
    run.mockImplementation(async () => [{ result: "View source" }]);
    const s = await captureTab(/** @type {any} */ ({ id: 1, url: "https://example.org/", title: "Example" }), { mode: "link", linkUrl: "https://github.com/acme/tool/tree/main/skills/dock" });
    expect(s).toMatchObject({ mode: "link", kind: "skill", title: "dock", linkText: "View source", ids: { agent_skill: "acme/tool@dock" } });
  });
});
