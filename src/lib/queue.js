// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The library, as the list of changes that made it: a folder made, an item added. It's all in this browser
// (chrome.storage.local), and library.js reads folders and items from it. A change to an item, or taking one
// out, changes the entry that added it. Each change has its own key and every folder or item its own id, so
// the list can be sent to a server, in order and more than once, without making anything twice: that is the
// place to begin for whoever wants to sync it (docs/HOW_IT_WORKS.md).

import { exclusive, getLocal, setLocal } from "./store.js";

/**
 * @typedef {{ op: "item.add", key: string, id: string, folder: string | null, ref: string, kind: string, title: string,
 *             summary?: string, url?: string, data?: Record<string, unknown>, note?: string }} ItemAddOp
 * @typedef {{ op: "folder.create", key: string, id: string, name: string, parent: string | null }} FolderCreateOp
 * @typedef {{ op: "item.update", key: string, id: string, folder?: string | null, title?: string, summary?: string,
 *             url?: string, note?: string | null, data?: Record<string, unknown> }} ItemUpdateOp
 * @typedef {{ op: "item.remove", key: string, id: string }} ItemRemoveOp
 * @typedef {ItemAddOp | FolderCreateOp} KeptOp  what the list holds
 * @typedef {KeptOp | ItemUpdateOp | ItemRemoveOp} Op
 *
 * @typedef {object} Entry
 * @property {string} key            the op's key
 * @property {KeptOp} op
 * @property {{ auto?: boolean, made?: string[] }} label  auto: the Clipper chose the folder; made: the changes that made the folders it needs
 * @property {string} created_at
 */

const KEY = "outbox";

/** @returns {Promise<Entry[]>} */
export const all = () => getLocal(KEY, /** @type {Entry[]} */ ([]));

/**
 * Change the list under its lock.
 * @template T
 * @param {(entries: Entry[]) => T | Promise<T>} fn  may change the array in place
 * @returns {Promise<T>}
 */
export function edit(fn) {
  return exclusive("outbox", async () => {
    const entries = await all();
    const out = await fn(entries);
    await setLocal(KEY, entries);
    return out;
  });
}

/** @param {KeptOp} op @param {Entry["label"]} [label] @returns {Entry} */
export const entryOf = (op, label = {}) => ({ key: op.key, op, label, created_at: new Date().toISOString() });

/** @param {KeptOp[]} ops @param {(op: KeptOp) => Entry["label"]} [labelOf] */
export const enqueue = (ops, labelOf = () => ({})) => edit((entries) => void entries.push(...ops.map((op) => entryOf(op, labelOf(op)))));
