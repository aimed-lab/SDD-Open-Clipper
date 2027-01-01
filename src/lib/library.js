// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The person's folders and items, read from the list of changes that made them (queue.js).

import { canonicalKind } from "./types.js";
import { rowOf } from "./card.js";
import { evidenceOf } from "./people.js";

/**
 * @typedef {{ id: string, parent: string | null, name: string, position: number, created_at?: string }} FolderLite
 * @typedef {{ id: string, folder: string | null, ref: string, kind: string, title: string, url: string | null, created_at: string,
 *             by?: string | null, source?: string | null, date?: string | null, media?: string | null, cover?: string | null,
 *             evidence?: number, note?: string | null, role?: string, summary?: string | null, stats?: Record<string, unknown>,
 *             facts?: Record<string, unknown>, seconds?: number, skill?: { lines: number, cut?: boolean }, data?: any }} ItemLite
 *             data: whole, only for what may still grow: an expert (evidence) and a skill without its instructions;
 *             skill: how many lines of instructions are kept with it (0: none)
 * @typedef {{ folders: Record<string, FolderLite>, items: Record<string, ItemLite> }} Library
 */

/**
 * Of an item's details, what's needed to add to them later. A skill's instructions stay in the list: the popup
 * asks for every row at once, and a few hundred of them would be a lot to hand over.
 * @param {string} kind @param {any} data @returns {Pick<ItemLite, "data" | "skill">}
 */
function grows(kind, data) {
  if (!data || typeof data !== "object") return {};
  if (canonicalKind(kind) === "expert") return { data };
  const s = canonicalKind(kind) === "skill" && data.skill && typeof data.skill === "object" ? data.skill : null;
  if (!s) return {};
  if (typeof s.text !== "string" || !s.text) return { skill: { lines: 0 }, data };
  return { skill: { lines: Number(s.lines) || s.text.split("\n").length, ...(s.cut ? { cut: true } : {}) } };
}

/** @param {any} i @returns {ItemLite} */
const itemLite = (i) => ({
  id: i.id,
  folder: i.folder ?? null,
  ref: i.ref,
  kind: i.kind,
  title: i.title,
  url: i.url ?? null,
  created_at: i.created_at ?? "",
  ...rowOf(i),
  ...(typeof i.data?.role === "string" ? { role: i.data.role.slice(0, 200) } : {}),
  summary: typeof i.summary === "string" ? i.summary.slice(0, 700) : null,
  ...(i.data?.stats && typeof i.data.stats === "object" ? { stats: i.data.stats } : {}),
  ...(i.data?.facts && typeof i.data.facts === "object" ? { facts: i.data.facts } : {}),
  ...(typeof i.data?.seconds === "number" ? { seconds: i.data.seconds } : {}),
  ...grows(i.kind, i.data),
});

/** One thing kept, as a file is made from it and read back into it (export.js, import.js). @typedef {import("./queue.js").Entry} Kept */

/** @param {Kept[]} entries @returns {Library} */
export function libraryOf(entries) {
  /** @type {Library} */
  const out = { folders: {}, items: {} };
  for (const { op, created_at } of entries) {
    if (op.op === "folder.create") out.folders[op.id] = { id: op.id, parent: op.parent, name: op.name, position: 0, created_at };
    else out.items[op.id] = itemLite({ ...op, created_at });
  }
  return out;
}

/**
 * Folders as a tree, in order, with the depth of each and its path, for menus.
 * @param {Library} m
 * @returns {{ id: string, parent: string | null, name: string, depth: number, path: string, count: number }[]}
 */
export function folderTree(m) {
  const kids = new Map();
  const count = new Map();
  for (const i of Object.values(m.items)) count.set(i.folder, (count.get(i.folder) ?? 0) + 1);
  for (const f of Object.values(m.folders)) {
    const p = f.parent && m.folders[f.parent] ? f.parent : null;
    if (!kids.has(p)) kids.set(p, []);
    kids.get(p).push(f);
  }
  const out = [];
  const walk = (parent, depth, prefix) => {
    const list = (kids.get(parent) ?? []).sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
    for (const f of list) {
      const path = prefix ? `${prefix} › ${f.name}` : f.name;
      out.push({ id: f.id, parent, name: f.name, depth, path, count: count.get(f.id) ?? 0 });
      if (depth < 8) walk(f.id, depth + 1, path);
    }
  };
  walk(null, 0, "");
  return out;
}
