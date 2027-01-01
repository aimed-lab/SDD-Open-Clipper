// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// An exported JSON file (export.js), read back in: for someone who changes browsers, or puts a copy back. A file
// can come from anyone and say anything, so nothing in it is taken as it is. Every value is checked and cut as if
// it were being saved now, only https addresses are kept, and what has a shape the Clipper doesn't know is left out.

import { FOLDER_NAMES, VIA } from "./edition.js";
import { INTERNAL_IDS, isSafeRef, isoDate, thingKeys } from "./detect.js";
import { NOTE_MAX, clip, fitData, folderCreateOp, httpsOrNull, opKey, uuid } from "./item.js";
import { EVIDENCE_MAX, evidenceOf } from "./people.js";
import { skillData } from "./skills.js";
import { LIMITS, canonicalKind, isKind } from "./types.js";
import { libraryOf } from "./library.js";

/** @typedef {import("./library.js").Kept} Entry @typedef {import("./queue.js").ItemAddOp} ItemAddOp */

/** The version of the file that export.js writes. */
export const FILE_VERSION = 1;

/** The largest file that's read, in bytes: the browser carries at most 64 MB from the popup to the background. */
export const FILE_MAX = 30_000_000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isRecord = (/** @type {unknown} */ v) => !!v && typeof v === "object" && !Array.isArray(v);
const words = (/** @type {unknown} */ v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const nameOf = (/** @type {unknown} */ v) => clip(words(v), LIMITS.NAME_MAX);

/** Only the pairs whose value is what it should be. @param {unknown} v @param {(x: any, key: string) => unknown} as undefined leaves one out */
const pairs = (v, as) =>
  Object.fromEntries(
    Object.entries(isRecord(v) ? /** @type {object} */ (v) : {})
      .slice(0, 100)
      .filter(([k]) => /^[a-z][a-z0-9_]{0,40}$/i.test(k))
      .flatMap(([k, x]) => {
        const y = as(x, k);
        return y === undefined ? [] : [[k, y]];
      }),
  );

const some = (/** @type {Record<string, unknown>} */ o) => (Object.keys(o).length ? o : undefined);
const short = (/** @type {unknown} */ x) => (typeof x === "string" && x.trim() ? clip(words(x), 300) : undefined);

/** One item's details, by the shape each is known to have. @param {string} kind @param {unknown} raw */
function detailsOf(kind, raw) {
  const data = pairs(raw, (x, k) => {
    if (k === "ids") return some(pairs(x, (id, name) => (INTERNAL_IDS.has(name) ? undefined : short(id))));
    if (k === "stats") return some(pairs(x, (n) => (Number.isFinite(n) && n >= 0 ? n : undefined)));
    if (k === "facts") return some(pairs(x, short));
    if (k === "authors") return Array.isArray(x) ? x.map(short).filter(Boolean).slice(0, 20) : undefined;
    if (k === "image") return httpsOrNull(x) ?? undefined;
    if (k === "skill") return kind === "skill" && isRecord(x) && words(x.name) ? skillOf(x) : undefined;
    if (k === "evidence") {
      if (kind !== "expert") return undefined;
      return evidenceOf({ evidence: x }).filter((e) => typeof e.ref === "string" && isSafeRef(e.ref)).slice(-EVIDENCE_MAX).map((e) => {
        const date = isoDate(words(e.date) || null);
        return {
          title: clip(words(e.title), 300),
          url: httpsOrNull(e.url),
          ref: e.ref,
          kind: isKind(canonicalKind(e.kind)) ? canonicalKind(e.kind) : "webpage",
          ...(short(e.quote) ? { quote: short(e.quote) } : {}),
          ...(date ? { date } : {}),
          ...(short(e.site) ? { site: short(e.site) } : {}),
        };
      });
    }
    if (typeof x === "string") return x.trim() ? clip(x, 8000) : undefined;
    return typeof x === "boolean" || Number.isFinite(x) ? x : undefined;
  });
  return fitData({ ...data, via: VIA });
}

/** @param {any} s */
function skillOf(s) {
  const text = typeof s.text === "string" ? s.text : "";
  const said = pairs(s, (x) => (typeof x === "string" ? x : undefined));
  return skillData(/** @type {any} */ ({ ...said, name: words(s.name), text, pack: s.pack === true, cut: s.cut === true, ...(Number.isInteger(s.lines) && s.lines > 0 ? { lines: s.lines } : {}) }));
}

/** @param {any} i @param {string | null} folder @param {string} id @param {string} installId @returns {ItemAddOp | null} */
function itemOf(i, folder, id, installId) {
  if (!isRecord(i) || typeof i.kind !== "string" || typeof i.ref !== "string" || !isSafeRef(i.ref, i.url)) return null;
  const kind = canonicalKind(i.kind);
  const title = clip(words(i.title), LIMITS.TITLE_MAX);
  if (!isKind(kind) || !title) return null;
  const summary = typeof i.summary === "string" ? clip(i.summary.trim(), LIMITS.TEXT_MAX) : "";
  const url = httpsOrNull(i.url);
  const note = clip(words(i.note), NOTE_MAX);
  return { op: "item.add", key: opKey(installId), id, folder, ref: i.ref, kind, title, ...(summary ? { summary } : {}), ...(url ? { url } : {}), data: detailsOf(kind, i.data), ...(note ? { note } : {}) };
}

/** When it was saved, if the file says so and that can be. @param {unknown} raw @param {string} now */
const whenOf = (raw, now) => {
  const t = typeof raw === "string" ? Date.parse(raw) : NaN;
  return t > 0 && t <= Date.parse(now) ? new Date(t).toISOString() : now;
};

const refused = (/** @type {string} */ message) => ({ ok: /** @type {const} */ (false), message });

/**
 * What the file adds to the library. A folder with the same name in the same place is the same folder. A thing that is
 * in the library already, under any of its names, is left as it is there, so reading a file twice adds nothing.
 * @param {string} text  the file
 * @param {Entry[]} had  the library now
 * @param {string} installId
 * @returns {{ ok: false, message: string } | { ok: true, entries: Entry[], added: number, there: number, unread: number }}
 *   there: how many were in the library already; unread: how many the Clipper couldn't make sense of
 */
export function importFrom(text, had, installId) {
  /** @type {any} */
  let file;
  try {
    file = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    return refused("That isn't a file from the Clipper. Choose the JSON file you exported.");
  }
  if (!isRecord(file) || !Number.isInteger(file.version) || !Array.isArray(file.items) || !Array.isArray(file.folders)) return refused("That isn't a file from the Clipper. Choose the JSON file you exported.");
  if (file.version > FILE_VERSION) return refused("A newer version of the Clipper made that file. Update this one, then try again.");

  const now = new Date().toISOString();
  const m = libraryOf(had);
  /** @type {Entry[]} */
  const folders = [];
  const at = (/** @type {string | null} */ parent, /** @type {string} */ name) => `${parent ?? ""}\n${name.toLowerCase()}`;
  /** What had to be made for a folder, so that taking the items back takes it back too. @type {Map<string, string[]>} */
  const made = new Map();
  const known = new Map(Object.values(m.folders).map((f) => [at(f.parent, f.name), f.id]));
  const folder = (/** @type {string} */ name, /** @type {string | null} */ parent) => {
    const there = known.get(at(parent, name));
    if (there) return there;
    const op = folderCreateOp(name, { parent, installId });
    folders.push({ key: op.key, op, label: {}, created_at: now });
    known.set(at(parent, name), op.id);
    made.set(op.id, [...(made.get(parent ?? "") ?? []), op.key]);
    return op.id;
  };

  // The file's own ids are only used to find a folder in the file.
  const said = new Map(file.folders.filter((/** @type {any} */ f) => isRecord(f) && typeof f.id === "string" && nameOf(f.name)).map((/** @type {any} */ f) => [f.id, f]));
  /** @type {Map<string, string>} */
  const placed = new Map();
  for (const [id, f] of said) {
    // Two levels: what a changed file puts deeper goes in the outermost folder.
    let top = f;
    for (const seen = new Set([f]); said.has(top.parent) && !seen.has(said.get(top.parent)); seen.add(top)) top = said.get(top.parent);
    const name = nameOf(top.name);
    const outer = folder(FOLDER_NAMES[name.toLowerCase()] ?? name, null);
    placed.set(id, top === f ? outer : folder(nameOf(f.name), outer));
  }

  const ids = new Set(Object.keys(m.items));
  const names = (/** @type {{ kind: string, ref: string, url?: string | null, data?: any }} */ i) =>
    [...thingKeys({ kind: canonicalKind(i.kind), ref: i.ref, url: i.url, ids: i.data?.ids ?? {} }), i.ref].map((k) => `${canonicalKind(i.kind)} ${k}`);
  const things = new Set(had.flatMap((e) => (e.op.op === "item.add" ? names(e.op) : [])));
  /** @type {Entry[]} */
  const items = [];
  let there = 0;
  let unread = 0;
  for (const i of file.items) {
    const own = isRecord(i) && typeof i.id === "string" && UUID.test(i.id) ? i.id.toLowerCase() : null;
    const op = itemOf(i, placed.get(i?.folder) ?? null, own ?? uuid(), installId);
    if (!op) unread++;
    else if (ids.has(op.id) || names(op).some((n) => things.has(n))) there++;
    else {
      ids.add(op.id);
      items.push({ key: op.key, op, label: { made: made.get(op.folder ?? "") ?? [] }, created_at: whenOf(i.saved_at, now) });
    }
  }
  return { ok: true, entries: [...folders, ...items], added: items.length, there, unread };
}
