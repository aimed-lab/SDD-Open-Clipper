// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The Clipper's service worker: the right-click menu, the keyboard shortcut and the library, which is kept in
// this browser. The popup asks it to do every change, so the library has one writer.

import { TYPE_GROUPS, TYPES } from "./lib/types.js";
import { bookmarkOnly } from "./lib/bookmark.js";
import { captureTab, lean, subjectOf } from "./lib/capture.js";
import { showToast } from "./lib/extract.js";
import { NOTE_MAX, evidenceFor, fitData, folderCreateOp, fuller, itemAddOp, opKey, refFor } from "./lib/item.js";
import { filedAlready, makePlace, pathOf, placeFor, samePerson, sameThing } from "./lib/filing.js";
import { evidenceOf, looksLikeName, tidyName, withEvidence } from "./lib/people.js";
import { asSkill } from "./lib/skills.js";
import { agree, agreed, agreedBefore } from "./lib/consent.js";
import { ACCOUNT } from "./lib/about.js";
import { accountState, send as sendToAccount, signIn, signOut } from "./lib/account.js";
import { all, edit, enqueue, entryOf } from "./lib/queue.js";
import { exportAs } from "./lib/export.js";
import { importFrom } from "./lib/import.js";
import { folderTree, libraryOf } from "./lib/library.js";
import { exclusive, getLocal, getSession, installId, removeSession, setLocal, setSession } from "./lib/store.js";
import { QUERY_MAX, speciesOf } from "./lib/lookup.js";
import { HUES, lookOf } from "./ui/look.js";
import { ICONS } from "./ui/icons.js";

/** The last things looked up that are kept, in this browser. */
const RECENT_MAX = 8;

// ---------------------------------------------------------------------------
// Menus
// ---------------------------------------------------------------------------

async function buildMenus() {
  await chrome.contextMenus.removeAll();
  // Plain strings: the browser's enum values (ContextType) are these words.
  const ctx = (/** @type {string[]} */ ...c) => /** @type {any} */ (c);
  const contexts = ctx("page", "selection", "link");
  chrome.contextMenus.create({ id: "look-up", title: "Look up “%s”", contexts: ctx("selection") });
  chrome.contextMenus.create({ id: "save-page", title: "Save page to your library…", contexts: ctx("page") });
  chrome.contextMenus.create({ id: "save-selection", title: "Save “%s” to your library…", contexts: ctx("selection") });
  chrome.contextMenus.create({ id: "save-link", title: "Save link to your library…", contexts: ctx("link") });
  chrome.contextMenus.create({ id: "quick", title: await quickTitle(), contexts });
  chrome.contextMenus.create({ id: "quick:", parentId: "quick", title: "The suggested type", contexts });
  // The types, by the folder they go in.
  for (const g of TYPE_GROUPS) {
    chrome.contextMenus.create({ id: `group:${g.slug}`, parentId: "quick", type: "separator", contexts });
    for (const t of g.types) chrome.contextMenus.create({ id: `quick:${t.kind}`, parentId: "quick", title: t.label, contexts });
  }
}

/**
 * The person's own settings: `pinned`, a collection every clip goes in; `places`, where each type's clips
 * went; `look`, the organism they look things up in and their last words.
 * @typedef {{ pinned?: string | null, places?: Record<string, string>, look?: { species?: string, recent?: string[] } }} Prefs
 */
const prefs = () => getLocal("prefs", /** @type {Prefs} */ ({}));

/** @param {Prefs} change */
const setPrefs = async (change) => setLocal("prefs", { ...(await prefs()), ...change });

/** The person's folders and items. */
const view = async () => libraryOf(await all());

/** "Quick save as", or to the collection the person keeps saving to. */
async function quickTitle() {
  const { pinned } = await prefs();
  const name = pinned ? (await view()).folders[pinned]?.name : null;
  return name ? `Quick save to “${name.length > 28 ? `${name.slice(0, 27)}…` : name}” as` : "Quick save as";
}

async function refreshQuickTitle() {
  try {
    await chrome.contextMenus.update("quick", { title: await quickTitle() });
  } catch {
    /* menus not built yet */
  }
}

chrome.runtime.onInstalled.addListener(async (d) => {
  // Once, on the day it's added: how to pin it and save. Never after an update.
  if (d?.reason === "install") await openWelcome();
  await buildMenus();
});

chrome.runtime.onStartup.addListener(buildMenus);

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab?.id) return;
  const id = String(info.menuItemId);
  if (id === "look-up") return openLookup(info.selectionText);
  const hint = {
    mode: /** @type {"page" | "selection" | "link"} */ (info.linkUrl ? "link" : info.selectionText ? "selection" : "page"),
    selectionText: info.selectionText,
    linkUrl: info.linkUrl,
    linkText: info.selectionText,
  };
  if (id === "save-page") hint.mode = "page";
  if (!(await agreed())) return askFirst(hint);
  if (id.startsWith("quick:")) return quickSave(tab, hint, id.slice("quick:".length) || null);
  // "Save … to your library…": the popup opens with this page, link or passage ready to save.
  const s = await captureTab(tab, hint);
  if (!s) return note(tab, { title: "This page can't be saved", text: "Open a web page, then try again.", ok: false });
  await setSession("pending", s);
  await openSaveDialog();
});

// "clip PD-L1" in the address bar.
chrome.omnibox?.setDefaultSuggestion({ description: "Look up “%s” in the CFDE Workbench, NCBI, UniProt, ChEMBL and ClinicalTrials.gov" });
chrome.omnibox?.onInputEntered.addListener((text) => void openLookup(text));

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command === "look-up") return openLookup((await agreed()) && tab?.id && !bookmarkOnly(tab.url) ? await highlighted(tab.id) : "");
  if (command !== "quick-save" || !tab?.id) return;
  if (!(await agreed())) return askFirst(null);
  return quickSave(tab, { mode: "page" }, null);
});

const openWelcome = () => chrome.tabs.create({ url: chrome.runtime.getURL("welcome/welcome.html") }).catch(() => null);

/** Opens the popup (Chrome 127+ / Edge), or the same page in a small window. */
async function openSaveDialog() {
  try {
    await chrome.action.openPopup();
    return;
  } catch {
    /* no focused window, or an older browser */
  }
  await chrome.windows.create({ url: chrome.runtime.getURL("popup/popup.html?window=1"), type: "popup", width: 420, height: 640 });
}

/** The words highlighted on a page, and nothing else of it. @param {number} tabId */
const highlighted = (tabId) =>
  chrome.scripting
    .executeScript({ target: { tabId }, func: () => String(getSelection() ?? "") })
    .then(([r]) => String(r?.result ?? ""))
    .catch(() => "");

/** The Clipper opens on Look up, with these words looked up already. @param {string | undefined} words */
async function openLookup(words) {
  await setSession("wanted", { q: String(words ?? "").replace(/\s+/g, " ").trim().slice(0, QUERY_MAX), at: Date.now() });
  await openSaveDialog();
}

/** Nothing is read before the person has agreed to it: the Clipper opens and asks, then goes on. @param {object | null} hint what was right-clicked */
async function askFirst(hint) {
  await setSession("asked", hint);
  await openSaveDialog();
}

/**
 * Save at once, with the chosen type (or the one detected), into the folder for that type or the
 * collection the person keeps saving to.
 * @param {chrome.tabs.Tab} tab
 * @param {Parameters<typeof captureTab>[1]} hint
 * @param {string | null} kind
 */
async function quickSave(tab, hint, kind) {
  const s = await captureTab(tab, hint);
  if (!s) return note(tab, { title: "This page can't be saved", text: "Open a web page, then try again.", ok: false });
  const pinned = (await prefs()).pinned ?? null;
  const known = pinned && (await view()).folders[pinned] ? pinned : null;
  const as = kind ?? s.kind;
  /** @type {any} */
  let capture = { ...lean(subjectOf(s, as)), kind: as, note: null };
  if (as === "skill" && !capture.skill && !capture.quote && s.skills.length) {
    // The page has skills of its own: the one there is, or the ones the person picks.
    if (s.skills.length > 1) {
      await setSession("pending", { ...s, as });
      return openSaveDialog();
    }
    capture = { ...lean(asSkill(s, s.skills[0])), note: null };
  }
  if (as === "expert") {
    // An expert is saved by name. When the page doesn't say whose, the Clipper opens and asks.
    const name = clearName(s);
    if (!name) {
      await setSession("pending", { ...s, as });
      return openSaveDialog();
    }
    capture = asExpert(s, name);
  }
  const r = await save({ capture, folder: known, auto: !known });
  if (!r.ok) return note(tab, { title: "That didn't save", text: r.message ?? "Try again.", ok: false });
  const title = r.already ? `Already in ${r.where}` : r.completed ? "Instructions added" : r.evidence ? `Added to ${capture.title}` : `Saved to ${r.where}`;
  return note(tab, {
    title,
    text: r.evidence ? `Evidence: ${s.title}` : as !== "expert" && s.mode === "selection" && s.quote ? `“${s.quote}”` : capture.title,
    ok: true,
    kind: as,
    hint: "Kept in this browser.",
    undo: r.already || r.completed ? null : { id: r.itemId, evidence: r.evidence ?? null },
    open: true,
  });
}

/** What's saved when a person on a page is saved as an expert. @param {import("./lib/capture.js").Suggestion} s @param {string} name */
const asExpert = (s, name) => ({ ...lean(s), kind: "expert", pageKind: s.kind, pageTitle: s.title, title: name, note: null });

/** The one person a page can mean: whose profile it is, the name highlighted, or its only author. @param {import("./lib/capture.js").Suggestion} s */
function clearName(s) {
  const people = s.people ?? [];
  if (looksLikeName(s.quote) || s.kind === "expert" || people.length === 1) return people[0]?.name ?? (s.kind === "expert" && looksLikeName(s.title) ? tidyName(s.title) : null);
  return null;
}

/**
 * A short note in the page, or on the toolbar button where the page can't show one.
 * @param {chrome.tabs.Tab} tab
 * @param {{ title: string, text: string, ok: boolean, kind?: string, hint?: string, undo?: { id: string, evidence: string | null } | null, open?: boolean }} n
 *   undo: the item (or the evidence) to take back; open: whether to offer the library
 */
async function note(tab, n) {
  const look = n.kind ? lookOf(n.kind) : null;
  const card = {
    title: n.title,
    text: n.text,
    ok: n.ok,
    hint: n.hint ?? "",
    solid: n.ok ? look?.solid ?? HUES.green.solid : "#a4262c",
    paths: [...(n.ok ? ICONS[look?.icon ?? "bookmark"] : ICONS.alert)],
    undo: n.undo ?? null,
    open: !!n.open,
  };
  try {
    if (!tab.id || bookmarkOnly(tab.url)) throw new Error("no tab");
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: showToast, args: [card] });
  } catch {
    await chrome.action.setBadgeBackgroundColor({ color: n.ok ? "#1a5632" : "#a4262c" });
    await chrome.action.setBadgeText({ text: n.ok ? "✓" : "!" });
    setTimeout(() => void chrome.action.setBadgeText({ text: "" }), 2500);
  }
}

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

/** @typedef {{ folder?: string | null, auto?: boolean, newFolder?: { name: string, parent: string | null } | null }} Where
 *   auto: the Clipper chooses the folder, by type; else `folder` (null: the top level), or `newFolder` */

/**
 * Where a save goes, with the changes that make a folder that isn't there yet.
 * @param {Where} req @param {string} kind @param {string} iid
 */
async function destination(req, kind, iid) {
  const m = await view();
  if (req.auto) {
    const made = makePlace(placeFor(m, kind, (await prefs()).places ?? {}), iid);
    return { m, ops: made.ops, folder: made.folder, where: made.path };
  }
  if (req.newFolder?.name) {
    const f = folderCreateOp(req.newFolder.name, { parent: req.newFolder.parent ?? null, installId: iid });
    return { m, ops: [f], folder: f.id, where: req.newFolder.parent ? `${pathOf(m, req.newFolder.parent)} › ${f.name}` : f.name };
  }
  const folder = req.folder ?? null;
  return { m, ops: [], folder, where: pathOf(m, folder) };
}

/**
 * What the person has of it already, where it would go.
 * @param {import("./lib/library.js").Library} m @param {import("./lib/queue.js").ItemAddOp} item @param {any} capture @param {string | null} folder @param {boolean} auto
 */
function alreadyThere(m, item, capture, folder, auto) {
  if (item.ref.startsWith("quote:") || item.kind === "expert") return null;
  const same = sameThing(Object.values(m.items), { kind: item.kind, ref: item.ref, url: item.url ?? capture.url, ids: capture.ids });
  return (auto ? filedAlready(m, same, item.kind, folder) : same.find((i) => (i.folder ?? null) === folder)) ?? null;
}

/**
 * Keep new items, after the folders they need, and remember the place.
 * @param {{ ops: import("./lib/queue.js").FolderCreateOp[], folder: string | null }} to
 * @param {import("./lib/queue.js").ItemAddOp[]} items @param {boolean} auto
 */
async function keep({ ops, folder }, items, auto) {
  // `made`: the folders these clips needed, so undoing them takes those back too.
  const made = ops.map((o) => o.key);
  await enqueue([...ops, ...items], (op) => (op.op === "folder.create" ? {} : { auto, made }));
  // In a minute, so that a clip taken back at once never leaves.
  if (ACCOUNT) await chrome.alarms.create("account", { delayInMinutes: 1 });
  if (auto && folder) await setPrefs({ places: { ...((await prefs()).places ?? {}), [items[0].kind]: folder } });
}

/** @param {unknown} e */
const failed = (e) => ({ ok: false, message: e instanceof Error ? e.message : "That can't be saved." });

/**
 * Save one thing, and the folders it needs first.
 * @param {{ capture: any } & Where} req
 */
async function save(req) {
  const iid = await installId();
  const capture = { ...req.capture, auto: !!req.auto };
  // One save at a time plans and keeps, so two in a row can't both make the same folder.
  return exclusive("file", async () => {
    if (capture.kind === "expert") {
      const known = await moreAbout(await view(), capture, iid);
      if (known) return known;
    }
    const to = await destination(req, capture.kind, iid);
    const item = await itemAddOp(capture, { folder: to.folder, installId: iid });
    const there = alreadyThere(to.m, item, capture, to.folder, !!req.auto);
    if (!there) {
      await keep(to, [item], !!req.auto);
      return { ok: true, already: false, where: to.where, folder: to.folder, itemId: item.id };
    }
    const more = fuller(there, item, iid);
    if (more) await put([more]);
    return { ok: true, already: !more, completed: !!more, where: pathOf(to.m, there.folder), folder: there.folder, itemId: there.id };
  }).catch(failed);
}

/**
 * Save several things of one type at once: the skills picked on a page. They go to one folder, and
 * the ones the person has there already are left as they are.
 * @param {{ captures: any[] } & Where} req
 */
async function saveMany(req) {
  const iid = await installId();
  const auto = !!req.auto;
  return exclusive("file", async () => {
    const captures = req.captures.map((c) => ({ ...c, auto }));
    if (!captures.length) throw new Error("Pick at least one.");
    const to = await destination(req, captures[0].kind, iid);
    /** @type {import("./lib/queue.js").ItemAddOp[]} */
    const items = [];
    const had = [];
    for (const c of captures) {
      const item = await itemAddOp(c, { folder: to.folder, installId: iid });
      if (items.some((i) => i.ref === item.ref)) continue;
      const there = alreadyThere(to.m, item, c, to.folder, auto);
      if (!there) items.push(item);
      else {
        had.push(there);
        const more = fuller(there, item, iid);
        if (more) await put([more]);
      }
    }
    if (items.length) await keep(to, items, auto);
    const folder = items.length ? to.folder : had[0]?.folder ?? null;
    return { ok: true, already: !items.length, where: items.length ? to.where : pathOf(to.m, folder), folder, itemIds: items.map((i) => i.id), had: had.length };
  }).catch(failed);
}

/**
 * An expert the person has already: the page they were found on this time joins their evidence,
 * instead of a second copy of them. Null when they're new.
 * @param {import("./lib/library.js").Library} m @param {any} capture @param {string} iid
 */
async function moreAbout(m, capture, iid) {
  const page = await evidenceFor(capture);
  const orcid = (capture.people ?? []).find((/** @type {any} */ p) => p.name === capture.title)?.orcid;
  const had = samePerson(Object.values(m.items), { ref: await refFor(capture), name: capture.title, url: page ? null : capture.url, ids: page ? {} : capture.ids, orcid, apart: capture.apart });
  if (!had) return null;
  const where = pathOf(m, had.folder);
  const evidence = page && withEvidence(evidenceOf(had.data), page);
  if (!evidence || !page) return { ok: true, already: true, where, folder: had.folder, itemId: had.id };
  const note = String(capture.note ?? "").trim();
  await put([{ op: "item.update", key: opKey(iid), id: had.id, data: fitData({ ...(had.data ?? {}), evidence }), ...(note && !had.note ? { note } : {}) }]);
  return { ok: true, already: false, where, folder: had.folder, itemId: had.id, evidence: page.ref };
}

/**
 * Changes to things already there: a new folder joins the list; a change to an item, or taking it out, is made
 * to the entry that added it.
 * @param {import("./lib/queue.js").Op[]} ops
 */
async function put(ops) {
  await edit((entries) => {
    for (const op of ops) {
      if (op.op === "folder.create" || op.op === "item.add") {
        entries.push(entryOf(op));
        continue;
      }
      const at = entries.findIndex((e) => e.op.op === "item.add" && e.op.id === op.id);
      if (at < 0) continue;
      if (op.op === "item.remove") {
        takeOut(entries, at);
        continue;
      }
      const { op: _o, key: _k, id: _i, ...change } = op;
      Object.assign(entries[at].op, change);
      if (op.folder === undefined) continue;
      // The person chose the folder now.
      entries[at].label.auto = false;
      Object.assign(/** @type {any} */ (entries[at].op).data ?? {}, { filed: "person" });
    }
  });
  await refreshQuickTitle();
  return { ok: true };
}

/** Take an item out of the list, with the folders made for it that nothing else needs. @param {import("./lib/queue.js").Entry[]} entries @param {number} i */
function takeOut(entries, i) {
  const [gone] = entries.splice(i, 1);
  for (const key of [...(gone.label.made ?? [])].reverse()) {
    const at = entries.findIndex((e) => e.key === key);
    const id = at < 0 ? null : entries[at].op.op === "folder.create" ? entries[at].op.id : null;
    if (id && !entries.some((e) => ("folder" in e.op && e.op.folder === id) || ("parent" in e.op && e.op.parent === id))) entries.splice(at, 1);
  }
  return gone;
}

chrome.alarms.onAlarm.addListener(async (a) => {
  // The last answer of Look up is kept for half an hour, and then it's gone (popup/lookup.js sets the time).
  if (a.name === "looked") await removeSession("looked");
});

// ---------------------------------------------------------------------------
// What the popup asks
// ---------------------------------------------------------------------------

async function state() {
  const m = await view();
  const { pinned = null, places = {}, look = {} } = await prefs();
  return {
    folders: folderTree(m),
    // Rows only: what an item says about itself is asked for when it's opened (item, below).
    items: Object.values(m.items).map(({ data: _d, summary: _s, stats: _t, facts: _f, ...row }) => row),
    // The collection the person keeps saving to, and where each type goes otherwise.
    pinned: pinned && m.folders[pinned] ? pinned : null,
    places: Object.fromEntries(TYPES.map((t) => [t.kind, placeFor(m, t.kind, places)])),
    look: { species: speciesOf(look.species), recent: look.recent ?? [] },
    agreed: await agreed(),
    agreedBefore: await agreedBefore(),
  };
}

const NOT_YET = { ok: false, code: "agree", message: "Open the Clipper and agree to what it reads first." };

/** @type {Record<string, (msg: any) => Promise<any>>} */
const handlers = {
  state,
  /** The person has read what the Clipper reads, keeps and sends. What they right-clicked is next. */
  async agree() {
    await agree();
    const hint = await getSession("asked", null);
    await removeSession("asked");
    return { ok: true, hint };
  },
  async pending() {
    const p = await getSession("pending", null);
    await removeSession("pending");
    return p && Date.now() - p.at < 120_000 ? p : null;
  },
  /** What the right-click menu, the shortcut or the address bar wants looked up: once. */
  async wanted() {
    const w = await getSession("wanted", null);
    await removeSession("wanted");
    return w && Date.now() - w.at < 120_000 ? { q: w.q, tab: w.tab } : null;
  },
  /** The organism to look things up in, and the last things looked up. They stay in this browser. */
  async lookSettings(msg) {
    const { look = {} } = await prefs();
    const recent = Array.isArray(msg.recent) ? msg.recent.map((/** @type {unknown} */ q) => String(q).slice(0, QUERY_MAX)).slice(0, RECENT_MAX) : look.recent;
    await setPrefs({ look: { species: msg.species === undefined ? look.species : speciesOf(msg.species), recent } });
    return { ok: true };
  },
  save: async (msg) => ((await agreed()) ? save(msg) : NOT_YET),
  saveMany: async (msg) => ((await agreed()) ? saveMany(msg) : NOT_YET),
  /** The account the library is copied to, in a build that has one (lib/account.js). */
  account: accountState,
  async accountIn() {
    if (!(await agreed())) return NOT_YET;
    await signIn();
    await sendToAccount();
    return { ok: true };
  },
  async accountSend() {
    await sendToAccount();
    return accountState();
  },
  async accountOut() {
    await signOut();
    return { ok: true };
  },
  /** Everything kept here about one item, for its sheet. */
  async item(msg) {
    const m = await view();
    const i = m.items[msg.id];
    return i ? { ok: true, item: { ...i, path: i.folder ? pathOf(m, i.folder) : null, evidence: evidenceOf(i.data), data: undefined } } : { ok: false };
  },
  /** Move an item to a folder, or to a new one (`make`). */
  async moveItem(msg) {
    const iid = await installId();
    /** @type {import("./lib/queue.js").Op[]} */
    const ops = [];
    let folder = msg.folder ?? null;
    if (msg.make?.name) {
      const f = folderCreateOp(msg.make.name, { parent: msg.make.parent ?? null, installId: iid });
      ops.push(f);
      folder = f.id;
    }
    ops.push({ op: "item.update", key: opKey(iid), id: msg.id, folder });
    return { ...(await put(ops)), folder };
  },
  async setNote(msg) {
    const note = Array.from(String(msg.note ?? "").replace(/\s+/g, " ").trim()).slice(0, NOTE_MAX).join("");
    return put([{ op: "item.update", key: opKey(await installId()), id: msg.id, note: note || null }]);
  },
  async dropEvidence(msg) {
    const had = (await view()).items[msg.id];
    if (!had?.data) return { ok: false };
    const evidence = evidenceOf(had.data).filter((e) => e.ref !== msg.evidence);
    return put([{ op: "item.update", key: opKey(await installId()), id: msg.id, data: { ...had.data, evidence } }]);
  },
  /** It's kept for "Undo" while the browser is open. */
  async removeItem(msg) {
    const gone = (await all()).find((e) => e.op.op === "item.add" && e.op.id === msg.id);
    if (gone) await setSession("removed", gone);
    return put([{ op: "item.remove", key: opKey(await installId()), id: msg.id }]);
  },
  /** Take back a clip (or several: `ids`) just saved. */
  async undo(msg) {
    if (msg.evidence) return handlers.dropEvidence(msg);
    const iid = await installId();
    return put(/** @type {string[]} */ (msg.ids ?? [msg.id]).map((id) => ({ op: "item.remove", key: opKey(iid), id })));
  },
  /** Put back an item just removed. */
  async restoreItem(msg) {
    const gone = await getSession("removed", /** @type {any} */ (null));
    if (gone?.op?.id !== msg.id) return { ok: false };
    const m = await view();
    const back = { ...gone, op: { ...gone.op, folder: m.folders[gone.op.folder] ? gone.op.folder : null } };
    // Its folder went with it: file it again.
    if (!back.op.folder && gone.op.folder) {
      const made = makePlace(placeFor(m, gone.op.kind), await installId());
      await enqueue(made.ops);
      back.op.folder = made.folder;
      back.label = { ...gone.label, made: made.ops.map((o) => o.key) };
    }
    await edit((entries) => void entries.push(back));
    return { ok: true };
  },
  /** The whole library as a file: for a reference manager, a spreadsheet, or to keep. */
  export: async (msg) => exportAs(msg.format, await all()),
  /** An exported JSON file, read back in. What the library has already is left as it is. */
  async import(msg) {
    if (!(await agreed())) return NOT_YET;
    const iid = await installId();
    return exclusive("file", () =>
      edit((entries) => {
        const r = importFrom(String(msg.text ?? ""), entries, iid);
        if (!r.ok) return r;
        for (const e of r.entries) entries.push(e);
        return { ok: true, added: r.added, there: r.there, unread: r.unread, itemIds: r.entries.flatMap((e) => (e.op.op === "item.add" ? [e.op.id] : [])) };
      }),
    );
  },
  /** The Clipper, open on the library (from the note in the page). */
  async openLibrary() {
    await setSession("wanted", { tab: "library", at: Date.now() });
    await openSaveDialog();
    return { ok: true };
  },
  async welcome() {
    await openWelcome();
    return { ok: true };
  },
  /** Keep saving to one collection, whatever the type (null: each type to its own folder again). */
  async pin(msg) {
    await setPrefs({ pinned: msg.folder ?? null });
    await refreshQuickTitle();
    return { ok: true };
  },
};

/** All that the note in a page may ask: its two buttons. Everything else is for the Clipper's own pages. */
const FROM_A_PAGE = new Set(["undo", "openLibrary"]);

if (ACCOUNT) chrome.alarms.onAlarm.addListener((a) => a.name === "account" && void sendToAccount());

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.type !== "string" || !Object.hasOwn(handlers, msg.type)) return false;
  if (sender.tab && !sender.url?.startsWith(chrome.runtime.getURL("")) && !FROM_A_PAGE.has(msg.type)) return false;
  handlers[msg.type](msg)
    .then(reply)
    .catch((e) => reply({ ok: false, message: e instanceof Error ? e.message : String(e) }));
  return true;
});
