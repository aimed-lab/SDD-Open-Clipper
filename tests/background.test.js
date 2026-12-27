// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// The background's own work: filing a clip by its type, changing what's kept, and giving it back as a file.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { installChrome } from "./chrome-mock.js";

const on = () => ({ addListener() {} });

let ask;
let fromPage;
let clicked;
let pressed;
let typed;

/** The library as the popup sees it: "Folder › Collection › Title". */
async function paths() {
  const st = await ask("state");
  return st.items.map((i) => [st.folders.find((f) => f.id === i.folder)?.path, i.title].filter(Boolean).join(" › "));
}
const folders = async () => (await ask("state")).folders.map((f) => f.path);

const page = (kind, title, o = {}) => ({ mode: "page", url: `https://example.org/${title.toLowerCase().replace(/\s+/g, "-")}`, kind, title, ids: {}, ...o });

/** @param {{ agreed?: boolean }} [o] */
async function start({ agreed = true } = {}) {
  vi.resetModules();
  const chrome = /** @type {any} */ (installChrome());
  Object.assign(chrome, {
    contextMenus: { removeAll: async () => {}, create() {}, update: async () => {}, onClicked: { addListener: (fn) => (clicked = fn) } },
    alarms: { create: async () => {}, clear: async () => {}, onAlarm: on() },
    commands: { onCommand: { addListener: (fn) => (pressed = fn) } },
    omnibox: { setDefaultSuggestion() {}, onInputEntered: { addListener: (fn) => (typed = fn) } },
    action: { setBadgeBackgroundColor: async () => {}, setBadgeText: async () => {}, setTitle: async () => {}, openPopup: vi.fn(async () => {}) },
    windows: {},
    scripting: {},
  });
  Object.assign(chrome.runtime, {
    getURL: (path) => `chrome-extension://test/${path}`,
    onInstalled: on(),
    onStartup: on(),
    onMessage: {
      addListener(fn) {
        const send = (sender) => (type, extra = {}) => new Promise((r) => fn({ type, ...extra }, { id: chrome.runtime.id, ...sender }, r) || r("refused"));
        ask = send({});
        fromPage = send({ tab: { id: 1 }, url: "https://example.org/" });
      },
    },
  });
  if (agreed) await chrome.storage.local.set({ agreed: { v: 99 } });
  globalThis.fetch = vi.fn();
  await import("../src/background.js");
}

beforeEach(() => start());

describe("saving with the folder left to the Clipper", () => {
  it("files each type in its folder, made once, and sends nothing anywhere", async () => {
    expect(await ask("save", { capture: page("news", "Story one"), auto: true })).toMatchObject({ ok: true, already: false, where: "Research › News" });
    await ask("save", { capture: page("news", "Story two"), auto: true });
    await ask("save", { capture: page("trial", "Trial one", { ids: { nct: "NCT04280705" } }), auto: true });
    await ask("save", { capture: page("expert", "Ada Lovelace"), auto: true });
    await ask("save", { capture: page("vendor", "Acme Bio"), auto: true });
    expect(await paths()).toEqual(["Research › News › Story one", "Research › News › Story two", "Research › Clinical trials › Trial one", "People › Ada Lovelace", "Suppliers › Vendors › Acme Bio"]);
    expect(await folders()).toEqual(["People", "Research", "Research › Clinical trials", "Research › News", "Suppliers", "Suppliers › Vendors"]);
    expect(await ask("save", { capture: page("news", "Story one"), auto: true })).toMatchObject({ already: true });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("makes one folder when two clips are saved at the same moment", async () => {
    await Promise.all([ask("save", { capture: page("paper", "One"), auto: true }), ask("save", { capture: page("paper", "Two"), auto: true })]);
    expect(await folders()).toEqual(["Research", "Research › Papers"]);
    expect(await paths()).toHaveLength(2);
  });
});

describe("saving where the person says", () => {
  it("goes to the chosen folder, a new collection, or no folder", async () => {
    const a = await ask("save", { capture: page("paper", "One"), newFolder: { name: "KRAS", parent: null } });
    expect(a).toMatchObject({ ok: true, where: "KRAS" });
    expect((await ask("save", { capture: page("news", "Two"), folder: a.folder })).where).toBe("KRAS");
    expect((await ask("save", { capture: page("news", "Three"), folder: null })).where).toBe("Your library");
    expect((await ask("save", { capture: page("news", "Four"), newFolder: { name: "Papers", parent: a.folder } })).where).toBe("KRAS › Papers");
    expect(await paths()).toEqual(["KRAS › One", "KRAS › Two", "Three", "KRAS › Papers › Four"]);
  });

  it("keeps the collection it's told to keep, and forgets it when told to", async () => {
    const a = await ask("save", { capture: page("paper", "One"), newFolder: { name: "KRAS", parent: null } });
    expect((await ask("state")).pinned).toBeNull();
    await ask("pin", { folder: a.folder });
    expect((await ask("state")).pinned).toBe(a.folder);
    await ask("pin", { folder: null });
    expect((await ask("state")).pinned).toBeNull();
  });

  it("tells the popup where each type would go", async () => {
    await ask("save", { capture: page("news", "Story one"), auto: true });
    const { places } = await ask("state");
    expect(places.news).toMatchObject({ make: [], path: "Research › News" });
    expect(places.patent.path).toBe("Research › Patents");
    expect(places.tool.path).toBe("Tools");
  });
});

/** A page about something, saved as one of the people on it. */
const found = (name, title, o = {}) => page("expert", name, { url: `https://example.org/${title.toLowerCase().replace(/\s+/g, "-")}`, pageKind: "paper", pageTitle: title, people: [{ name, role: null, orcid: null }], ...o });

describe("experts", () => {
  const evidence = async (id) => (await ask("item", { id })).item.evidence.map((e) => [e.title, e.kind]);

  it("are saved by name, with the page as evidence, and gather more of it", async () => {
    const a = await ask("save", { capture: found("Zheng-Li Shi", "Paper one"), auto: true });
    expect(a).toMatchObject({ ok: true, where: "People" });
    const b = await ask("save", { capture: found("SHI, Zheng-Li", "Paper two", { people: [] }), auto: true });
    expect(b).toMatchObject({ ok: true, itemId: a.itemId });
    expect(b.evidence).toBeTruthy();
    expect(await paths()).toEqual(["People › Zheng-Li Shi"]);
    expect(await evidence(a.itemId)).toEqual([["Paper one", "paper"], ["Paper two", "paper"]]);
    // The same page again adds nothing.
    expect(await ask("save", { capture: found("Zheng-Li Shi", "Paper two"), auto: true })).toMatchObject({ ok: true, already: true });
    // Undo takes back the evidence, not the person.
    expect(await ask("undo", { id: b.itemId, evidence: b.evidence })).toMatchObject({ ok: true });
    expect(await evidence(a.itemId)).toEqual([["Paper one", "paper"]]);
  });

  it("never under a headline", async () => {
    expect(await ask("save", { capture: found("", "Paper one"), auto: true })).toMatchObject({ ok: false, message: expect.stringMatching(/by name/) });
    expect(await ask("save", { capture: found("Paper one", "Paper one"), auto: true })).toMatchObject({ ok: false });
    expect(await paths()).toEqual([]);
  });

  it("who share a name can be kept apart, and two ORCID iDs are two people", async () => {
    await ask("save", { capture: found("Wei Wang", "Paper one"), auto: true });
    await ask("save", { capture: found("Wei Wang", "Paper two", { apart: true }), auto: true });
    expect(await paths()).toEqual(["People › Wei Wang", "People › Wei Wang"]);
    const orcid = (n) => ({ people: [{ name: "Li Chen", role: null, orcid: `0000-0002-1825-009${n}` }] });
    await ask("save", { capture: found("Li Chen", "Paper three", orcid(7)), auto: true });
    await ask("save", { capture: found("Li Chen", "Paper four", orcid(8)), auto: true });
    expect((await paths()).filter((x) => /Li Chen/.test(x))).toHaveLength(2);
  });
});

describe("an item in the library", () => {
  it("tells its story in the list and in full when opened, and its note is a line", async () => {
    const r = await ask("save", { capture: page("news", "Story one", { summary: "What happened.", producer: "The Paper", published: "2026-12-20", cover: "https://example.org/a.jpg", stats: { views: 1200 }, authors: ["A. Writer"] }), auto: true });
    const [row] = (await ask("state")).items;
    expect(row).toMatchObject({ title: "Story one", source: "The Paper", date: "2026-12-20", by: "A. Writer" });
    expect(row).not.toHaveProperty("summary");
    expect((await ask("item", { id: r.itemId })).item).toMatchObject({ summary: "What happened.", stats: { views: 1200 }, cover: "https://example.org/a.jpg", path: "Research › News" });
    await ask("setNote", { id: r.itemId, note: `  Read\nthis ${"x".repeat(200)}` });
    expect((await ask("state")).items[0].note).toHaveLength(100);
    await ask("moveItem", { id: r.itemId, make: { name: "To discuss", parent: null } });
    expect(await paths()).toEqual(["To discuss › Story one"]);
    // The person placed it: clipping the page again adds no second one.
    expect(await ask("save", { capture: page("news", "Story one"), auto: true })).toMatchObject({ already: true, where: "To discuss" });
  });

  it("can be removed and brought back, folder and all, and an undo leaves no empty folder", async () => {
    const r = await ask("save", { capture: page("news", "Story one", { note: "Look again" }), auto: true });
    await ask("removeItem", { id: r.itemId });
    expect(await ask("state")).toMatchObject({ items: [], folders: [] });
    await ask("restoreItem", { id: r.itemId });
    expect(await paths()).toEqual(["Research › News › Story one"]);
    expect((await ask("state")).items[0].note).toBe("Look again");
    await ask("undo", { id: r.itemId });
    expect(await ask("state")).toMatchObject({ items: [], folders: [] });
  });

  it("is all in the exported file", async () => {
    await ask("save", { capture: page("paper", "One", { ids: { doi: "10.1000/1" } }), auto: true });
    const r = await ask("export", { format: "json" });
    expect(r).toMatchObject({ ok: true, count: 1 });
    expect(JSON.parse(r.text).items[0]).toMatchObject({ title: "One", ref: "doi:10.1000/1", folder_path: "Research › Papers" });
  });
});

describe("a file read back in", () => {
  it("fills an empty browser, and can be taken back out, folders and all", async () => {
    await ask("save", { capture: page("news", "Story one"), auto: true });
    const { text } = await ask("export", { format: "json" });
    await start();
    const r = await ask("import", { text });
    expect(r).toMatchObject({ ok: true, added: 1, there: 0, unread: 0 });
    expect(await paths()).toEqual(["Research › News › Story one"]);
    // The next clip of its kind joins it.
    expect(await ask("save", { capture: page("news", "Story two"), auto: true })).toMatchObject({ where: "Research › News" });
    expect(await folders()).toEqual(["Research", "Research › News"]);
    expect(await ask("import", { text })).toMatchObject({ added: 0, there: 1 });
    await ask("undo", { ids: [(await ask("state")).items.find((i) => i.title === "Story two").id] });
    await ask("undo", { ids: r.itemIds });
    expect(await folders()).toEqual([]);
  });

  it("isn't, for a web page or before the person has agreed", async () => {
    expect(await fromPage("import", { text: "{}" })).toBe("refused");
    await start({ agreed: false });
    expect(await ask("import", { text: "{}" })).toMatchObject({ ok: false, code: "agree" });
  });
});

describe("AI skills", () => {
  /** @param {string} name @param {string} [text] */
  const skill = (name, text) => ({
    ...page("skill", name, { url: `https://github.com/acme/tool/tree/main/skills/${name}`, ids: { agent_skill: `acme/tool@${name}`, github: "acme/tool" } }),
    skill: { id: `acme/tool@${name}`, name, description: "", url: "", repo: "acme/tool", path: `skills/${name}`, ref: "main", ...(text ? { text, text_from: "file", lines: text.split("\n").length } : {}) },
  });

  it("picked on a page are saved together, and what's there already is left alone", async () => {
    await ask("save", { capture: skill("dock"), auto: true });
    const r = await ask("saveMany", { captures: [skill("dock"), skill("rank"), skill("fold"), skill("fold")], auto: true });
    expect(r).toMatchObject({ ok: true, already: false, had: 1, where: "Tools" });
    expect(r.itemIds).toHaveLength(2);
    expect(await paths()).toEqual(["Tools › dock", "Tools › rank", "Tools › fold"]);
    expect(await ask("saveMany", { captures: [skill("dock"), skill("rank")], auto: true })).toMatchObject({ ok: true, already: true, had: 2, itemIds: [] });
    // One press takes all of them back.
    await ask("undo", { ids: r.itemIds });
    expect(await paths()).toEqual(["Tools › dock"]);
  });

  it("saved as a name and a link gain their instructions from their own page", async () => {
    const a = await ask("save", { capture: skill("dock"), auto: true });
    expect((await ask("state")).items[0].skill).toEqual({ lines: 0 });
    const full = { ...skill("dock", "---\nname: dock\n---\nDock it."), summary: "Docks." };
    expect(await ask("save", { capture: full, auto: true })).toMatchObject({ ok: true, already: false, completed: true, itemId: a.itemId, where: "Tools" });
    expect((await ask("item", { id: a.itemId })).item).toMatchObject({ skill: { lines: 4 }, summary: "Docks." });
    expect(JSON.parse((await ask("export", { format: "json" })).text).items[0].data.skill.text).toBe("---\nname: dock\n---\nDock it.");
    expect(await ask("save", { capture: full, auto: true })).toMatchObject({ already: true });
  });

  it("quick saved as skills: the only one on the page at once, several for the person to pick", async () => {
    const opened = /** @type {any} */ (chrome.action).openPopup;
    const reads = (commands) => (/** @type {any} */ (chrome.scripting).executeScript = async ({ func }) => [{ result: func.name === "extractPage" ? { title: "Acme Tool", h1: "", heading: "", meta: {}, jsonld: [], canonical: "", selection: "", skills: { commands } } : null }]);
    const tab = { id: 1, url: "https://github.com/acme/tool", title: "Acme Tool" };
    reads(["npx skills add acme/tool --skill dock"]);
    await clicked({ menuItemId: "quick:skill" }, tab);
    expect(await paths()).toEqual(["Tools › dock"]);
    expect(opened).not.toHaveBeenCalled();
    reads(["npx skills add acme/tool --skill rank fold"]);
    await clicked({ menuItemId: "quick:skill" }, tab);
    expect(opened).toHaveBeenCalledOnce();
    expect(await ask("pending")).toMatchObject({ as: "skill", kind: "tool", skills: [{ name: "rank" }, { name: "fold" }] });
    // As the suggested type, the page is the tool.
    await clicked({ menuItemId: "quick:" }, tab);
    expect((await ask("state")).items[1]).toMatchObject({ kind: "tool", ref: "github:acme/tool" });
  });
});

describe("before the person has agreed", () => {
  beforeEach(() => start({ agreed: false }));

  it("saves nothing; after it, what was right-clicked goes on", async () => {
    expect((await ask("state")).agreed).toBe(false);
    expect(await ask("save", { capture: page("news", "Story one"), auto: true })).toMatchObject({ ok: false, code: "agree" });
    expect(await ask("saveMany", { captures: [page("skill", "One")], auto: true })).toMatchObject({ ok: false, code: "agree" });
    expect(await paths()).toEqual([]);
    // Right-clicking a link asks first (in the Clipper), and reads nothing of the page meanwhile.
    const read = (/** @type {any} */ (chrome.scripting).executeScript = vi.fn());
    await clicked({ menuItemId: "save-link", linkUrl: "https://example.org/two" }, { id: 1, url: "https://example.org/" });
    expect(/** @type {any} */ (chrome.action).openPopup).toHaveBeenCalledOnce();
    expect(read).not.toHaveBeenCalled();
    expect(await ask("agree")).toMatchObject({ ok: true, hint: { mode: "link", linkUrl: "https://example.org/two" } });
    expect(await ask("agree")).toMatchObject({ hint: null });
    expect(await ask("save", { capture: page("news", "Story one"), auto: true })).toMatchObject({ ok: true });
  });

  it("reads no highlighted words", async () => {
    const read = (/** @type {any} */ (chrome.scripting).executeScript = vi.fn());
    await pressed("look-up", { id: 1 });
    expect(read).not.toHaveBeenCalled();
  });
});

describe("what a web page may ask", () => {
  it("is what the note in it offers: undo, and the library opened", async () => {
    const r = await ask("save", { capture: page("news", "Story one"), auto: true });
    for (const type of ["state", "export", "save", "removeItem", "item"]) expect(await fromPage(type, { id: r.itemId }), type).toBe("refused");
    expect(await fromPage("openLibrary")).toEqual({ ok: true });
    expect(await ask("wanted")).toMatchObject({ tab: "library" });
    expect(await fromPage("undo", { id: r.itemId })).toEqual({ ok: true });
    expect(await paths()).toEqual([]);
  });
});

describe("looking something up", () => {
  it("starts from the right-click menu, the address bar or the shortcut, once", async () => {
    const read = (/** @type {any} */ (chrome.scripting).executeScript = vi.fn(async () => [{ result: "  APOE4\n carriers " }]));
    await clicked({ menuItemId: "look-up", selectionText: "PD-L1" }, { id: 1 });
    expect(read).not.toHaveBeenCalled(); // the browser hands over the words: the page isn't read
    expect(await ask("wanted")).toEqual({ q: "PD-L1" });
    expect(await ask("wanted")).toBeNull();
    await typed("imatinib");
    await vi.waitFor(async () => expect(await ask("wanted")).toEqual({ q: "imatinib" }));
    await pressed("look-up", { id: 1 });
    expect(await ask("wanted")).toEqual({ q: "APOE4 carriers" });
    await pressed("look-up", undefined);
    expect(await ask("wanted")).toEqual({ q: "" });
  });

  it("runs nothing in LinkedIn's pages, saving there or looking up", async () => {
    const read = (/** @type {any} */ (chrome.scripting).executeScript = vi.fn(async () => [{ result: "Words of a profile" }]));
    const tab = { id: 1, url: "https://www.linkedin.com/in/ada-example/", title: "Ada Example | LinkedIn" };
    await pressed("look-up", tab);
    expect(await ask("wanted")).toEqual({ q: "" });
    await clicked({ menuItemId: "quick:", selectionText: "Words of a profile" }, tab);
    expect(await paths()).toEqual(["People › Ada Example"]);
    expect((await ask("export", { format: "json" })).text).not.toContain("Words of a profile");
    expect(read).not.toHaveBeenCalled();
  });

  it("remembers the organism and the last eight, here only", async () => {
    expect((await ask("state")).look).toEqual({ species: "human", recent: [] });
    await ask("lookSettings", { species: "mouse", recent: [..."abcdefghij"] });
    expect((await ask("state")).look).toEqual({ species: "mouse", recent: [..."abcdefgh"] });
    await ask("lookSettings", { recent: [] });
    expect((await ask("state")).look).toEqual({ species: "mouse", recent: [] });
    await ask("lookSettings", { species: "constructor" });
    expect((await ask("state")).look.species).toBe("human");
    expect(fetch).not.toHaveBeenCalled();
  });
});
