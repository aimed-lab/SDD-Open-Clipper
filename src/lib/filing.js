// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Which folder a clip goes in when the person doesn't choose one: the folder for that kind of thing, and the
// collection for the kind inside it ("Research › Clinical trials", "Suppliers › Vendors", "Projects"; types.js says
// which). A folder that isn't there yet is made. There are two levels: folders, and collections in them.

import { BY_KIND, HOMES, NO_FOLDER, canonicalKind } from "./types.js";
import { folderCreateOp } from "./item.js";
import { thingKeys } from "./detect.js";
import { nameKey, orcidIn } from "./people.js";

/** @typedef {import("./library.js").Library} Library */
/** @typedef {import("./library.js").FolderLite} FolderLite */
/** @typedef {import("./library.js").ItemLite} ItemLite */

const same = (a, b) => a.replace(/\s+/g, " ").trim().toLowerCase() === b.toLowerCase();

/** A folder's path, for people: "Research › Papers". @param {Library} m @param {string | null} id */
export function pathOf(m, id) {
  const f = id ? m.folders[id] : null;
  if (!f) return NO_FOLDER;
  const p = f.parent ? m.folders[f.parent] : null;
  return p ? `${p.name} › ${f.name}` : f.name;
}

/** The folder clips of a home go in: the oldest top-level one with its name. @param {Library} m @param {string} slug @returns {FolderLite | null} */
export function homeOf(m, slug) {
  const h = HOMES[slug];
  if (!h) return null;
  const made = (a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.id.localeCompare(b.id);
  return Object.values(m.folders).filter((f) => !f.parent && same(f.name, h.folder)).sort(made)[0] ?? null;
}

/**
 * Where a clip of this kind goes, from the folders there are now.
 * @param {Library} m
 * @param {string} kind
 * @param {Record<string, string>} [places]  kind → the collection this browser filed it in before: it
 *                                           stays the place when the person renames or moves it
 * @returns {{ folder: string | null, make: { name: string, parent: string | null }[], path: string }}
 *   `make`: what isn't there yet, the outer one first (the inner one's parent is the outer when both are made)
 */
export function placeFor(m, kind, places = {}) {
  const t = BY_KIND.get(canonicalKind(kind)) ?? /** @type {import("./types.js").ItemType} */ (BY_KIND.get("webpage"));
  const known = places[t.kind];
  if (known && m.folders[known]) return { folder: known, make: [], path: pathOf(m, known) };
  const home = homeOf(m, t.home);
  const name = HOMES[t.home].folder;
  if (!home) {
    const make = [{ name, parent: null }, ...(t.collection ? [{ name: t.collection, parent: null }] : [])];
    return { folder: null, make, path: make.map((x) => x.name).join(" › ") };
  }
  if (!t.collection) return { folder: home.id, make: [], path: pathOf(m, home.id) };
  const wanted = t.collection;
  const inside = Object.values(m.folders)
    .filter((f) => f.parent === home.id && same(f.name, wanted))
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))[0];
  if (inside) return { folder: inside.id, make: [], path: pathOf(m, inside.id) };
  return { folder: null, make: [{ name: wanted, parent: home.id }], path: `${home.name} › ${wanted}` };
}

/**
 * The changes that make the place (none when it's there), and the folder's id either way.
 * @param {ReturnType<typeof placeFor>} place
 * @param {string} installId
 */
export function makePlace(place, installId) {
  let folder = place.folder;
  const ops = [];
  for (const f of place.make) {
    const op = folderCreateOp(f.name, { parent: f.parent ?? folder, installId });
    ops.push(op);
    folder = op.id;
  }
  return { ops, folder, path: place.path };
}

/**
 * The same thing among what the person has, by any of its names (the DOI, the PubMed number, the page).
 * @param {ItemLite[]} items
 * @param {{ kind: string, ref: string, url?: string | null, ids?: Record<string, string> }} thing
 * @returns {ItemLite[]}
 */
export function sameThing(items, thing) {
  const keys = thingKeys(thing);
  return items.filter((i) => {
    if (i.ref === thing.ref) return true;
    for (const k of thingKeys({ kind: canonicalKind(i.kind), ref: i.ref, url: i.url })) if (keys.has(k)) return true;
    return false;
  });
}

/**
 * The expert the person has already: by any identifier they share, else by name. Two people with
 * different ORCID iDs are two people, whatever they're called.
 * @param {ItemLite[]} items
 * @param {{ ref: string, name: string, url?: string | null, ids?: import("./detect.js").Ids, orcid?: string | null, apart?: boolean }} who
 *   apart: the person says it's someone else with the same name
 */
export function samePerson(items, who) {
  const experts = items.filter((i) => canonicalKind(i.kind) === "expert");
  const known = sameThing(experts, { kind: "expert", ref: who.ref, url: who.ref.startsWith("person:") ? null : who.url, ids: who.ids })[0];
  if (known || who.apart) return known ?? null;
  const key = nameKey(who.name);
  const orcid = who.orcid ?? orcidIn(who.ref);
  return experts.find((i) => key && nameKey(i.title) === key && !(orcid && orcidIn(i.ref) && orcidIn(i.ref) !== orcid)) ?? null;
}

/**
 * Whether a clip that's filed by itself is there already: anywhere in the folder for its type, or as this type
 * wherever the person has moved it. The same page clipped before as another type is not: the person has picked
 * a better type, and gets it there.
 * @param {Library} m
 * @param {ItemLite[]} same    what sameThing found
 * @param {string} kind
 * @param {string | null} folder  where the clip would go (null when it isn't there yet)
 */
export function filedAlready(m, same, kind, folder) {
  const alike = (/** @type {ItemLite} */ i) => canonicalKind(i.kind) === canonicalKind(kind);
  return same.find((i) => i.folder && i.folder === folder) ?? same.find((i) => i.folder && alike(i)) ?? null;
}
