// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The Clipper's own storage. chrome.storage.local keeps what must survive a restart (the library and the
// settings); chrome.storage.session keeps what goes when the browser closes. Neither is readable by web pages.

/** @template T @param {string} key @param {T} fallback @returns {Promise<T>} */
export async function getLocal(key, fallback) {
  const r = await chrome.storage.local.get(key);
  return r[key] === undefined ? fallback : /** @type {T} */ (r[key]);
}

/** @param {string} key @param {unknown} value */
export async function setLocal(key, value) {
  await chrome.storage.local.set({ [key]: value });
}

/** @template T @param {string} key @param {T} fallback @returns {Promise<T>} */
export async function getSession(key, fallback) {
  const r = await chrome.storage.session.get(key);
  return r[key] === undefined ? fallback : /** @type {T} */ (r[key]);
}

/** @param {string} key @param {unknown} value */
export async function setSession(key, value) {
  await chrome.storage.session.set({ [key]: value });
}

/** @param {string | string[]} keys */
export async function removeSession(keys) {
  await chrome.storage.session.remove(keys);
}

/** This install's own id: part of every change's key, never sent anywhere else. */
export async function installId() {
  let id = await getLocal("install_id", "");
  if (!id) {
    id = crypto.randomUUID();
    await setLocal("install_id", id);
  }
  return id;
}

/**
 * One at a time: the library is changed by one task at a time, across the popup and the background (Web Locks), or within one context when locks aren't there (tests).
 * @template T
 * @param {string} name
 * @param {() => Promise<T>} fn
 * @returns {Promise<T>}
 */
export function exclusive(name, fn) {
  const locks = /** @type {any} */ (globalThis.navigator)?.locks;
  if (locks?.request) return locks.request(`clipper:${name}`, fn);
  const prev = chains.get(name) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  chains.set(
    name,
    next.catch(() => undefined),
  );
  return next;
}
const chains = new Map();
