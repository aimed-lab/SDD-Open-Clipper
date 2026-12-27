// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Experts are people, so an expert in the library is always a person's name; the page they were
// found on (their paper, talk, trial or story) is kept with them as evidence. This finds the names a
// page offers, tells a name from a title, and says when two clips are about the same person.

import { sha256Hex } from "./detect.js";

/** @typedef {{ name: string, role: string | null, orcid: string | null }} Person */
/** @typedef {{ title: string, url: string | null, ref: string, kind: string, date?: string, site?: string, quote?: string }} Evidence */

/** How many pages an expert keeps as evidence: the newest. */
export const EVIDENCE_MAX = 25;

const TITLES = /^(?:(?:prof(?:essor)?|dr|mr|mrs|ms|mx|sir|dame|assoc|asst)\.?\s+)+/i;
const DEGREES = /[,\s]+(?:ph\.?\s?d|m\.?\s?d|d\.?\s?phil|m\.?\s?sc|b\.?\s?sc|m\.?\s?p\.?\s?h|m\.?\s?b\.?\s?a|pharm\.?\s?d|d\.?\s?v\.?\s?m|m\.?\s?b\.?\s?b\.?\s?s|r\.?\s?n|sc\.?\s?d|dr\.?\s?p\.?\s?h|f\.?a\.?c\.?[ps]|frs|jr|sr|ii|iii|iv)\.?(?=$|[,\s])/i;
/** The small words inside a name. Written with a capital they're names of their own: "Ben Hu", "Van Tran". */
export const PARTICLE = /^(?:de|del|della|der|den|di|da|dos|das|do|du|van|von|ter|ten|la|le|el|al|bin|ibn|ben|bint|af|av|zu|zur|y|e|st\.?)$/;

/** "LOVELACE, Ada K., PhD" → "Ada K. Lovelace". @param {string | null | undefined} raw */
export function tidyName(raw) {
  let s = String(raw ?? "").replace(/\s+/g, " ").trim().replace(TITLES, "");
  for (let n = 0; n < 6 && DEGREES.test(s); n++) s = s.replace(DEGREES, " ").replace(/\s+/g, " ").trim();
  s = s.replace(/[\s,;*†‡§\d]+$/u, "").trim();
  const parts = s.split(/\s*,\s*/).filter(Boolean);
  if (parts.length === 2 && parts.every((p) => p.split(" ").length <= 4)) s = `${parts[1]} ${parts[0]}`;
  // All in capitals (some journals, ResearchGate's surnames): as people write it.
  return s
    .split(" ")
    .map((w) => (/^\p{Lu}[\p{Lu}'’-]{2,}$/u.test(w) ? w.toLowerCase().replace(/(^|[-'’])(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase()) : w))
    .join(" ");
}

/** Whether words read as one person's name (and not a title, a place or a sentence). @param {string | null | undefined} raw */
export function looksLikeName(raw) {
  const s = tidyName(raw);
  if (!s || s.length > 70 || /[\d@:/?!()[\]{}|“”"]/.test(s)) return false;
  // Names in Chinese, Japanese and Korean have no spaces.
  if (/^[\p{Script=Han}\p{Script=Hangul}\p{Script=Katakana}\p{Script=Hiragana}·・\s]{2,12}$/u.test(s)) return true;
  const words = s.split(" ");
  if (words.length < 2 || words.length > 6) return false;
  if (/\b(university|institute|department|school|college|hospital|center|centre|laborator(?:y|ies)|lab|group|team|inc|ltd|llc|foundation|society|journal|profile|publications?|research|news|about|contact|home|faculty|staff|drug|cancer|disease|protein|the|and|for|of|in|with|to)\b/i.test(s)) return false;
  return words.every((w, i) => PARTICLE.test(w) || /^\p{Lu}[\p{L}\p{M}.'’-]*$/u.test(w) || (i > 0 && /^\p{Lu}\.?$/u.test(w))) && words.filter((w) => !PARTICLE.test(w)).length >= 2;
}

/** The ORCID iD in an address or on its own. @param {string | null | undefined} s */
export const orcidIn = (s) => /(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i.exec(String(s ?? ""))?.[1].toUpperCase() ?? null;

/** The same person written the same way: case, accents, full stops and hyphens don't count. @param {string} name */
export const nameKey = (name) =>
  tidyName(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * The people a page offers, best first: whose profile it is, or who wrote it.
 * @param {{ title?: string, h1?: string, meta?: Record<string, string[]>, people?: { name: string, role?: string, orcid?: string }[] }} page
 * @param {{ kind: string, authors: string[], ids?: Record<string, string>, quote?: string }} d
 * @returns {Person[]}
 */
export function peopleOf(page, d) {
  /** @type {Person[]} */
  const out = [];
  const add = (/** @type {string | undefined} */ raw, role = /** @type {string | null | undefined} */ (null), orcid = /** @type {string | null | undefined} */ (null), sure = false) => {
    const name = tidyName(raw);
    if (!name || !(sure ? name.length <= 80 && !/https?:/i.test(name) : looksLikeName(name))) return;
    const had = out.find((p) => nameKey(p.name) === nameKey(name));
    if (had) {
      had.role ??= role || null;
      had.orcid ??= orcidIn(orcid);
    } else out.push({ name, role: role || null, orcid: orcidIn(orcid) });
  };
  // Highlighted a name: that's who.
  if (d.quote && d.quote.length <= 70) add(d.quote);
  const profile = d.kind === "expert";
  if (profile) {
    const m = page.meta ?? {};
    const heads = [page.h1, page.title, m["og:title"]?.[0]].map((s) => String(s ?? "").replace(/^\(\d+\+?\)\s*/, ""));
    const named = (page.people ?? []).find((p) => heads.some((s) => s && nameKey(s).includes(nameKey(p.name))));
    if (named) add(named.name, named.role, named.orcid ?? d.ids?.orcid, true);
    if (m["profile:first_name"]?.[0] && m["profile:last_name"]?.[0]) add(`${m["profile:first_name"][0]} ${m["profile:last_name"][0]}`, null, d.ids?.orcid, true);
    // "Jane Doe - Professor - University | LinkedIn", "Jane Doe (0000-0002-…) - ORCID", "Jane DOE, PhD | Example University"
    for (const s of heads) for (const part of [s, ...s.split(/\s+[|\-–—·•]\s+|\s*[|(:]\s*/)]) if (out.length < 1) add(part, null, d.ids?.orcid);
    if (out.length) return out.slice(0, 1);
  }
  for (const p of page.people ?? []) add(p.name, p.role, p.orcid);
  for (const a of d.authors) add(a);
  return out.slice(0, 40);
}

/**
 * What names an expert in the library: their ORCID iD when it's known, else their name (and, for
 * someone who shares a name with a person already there, the page they were found on).
 * @param {{ name: string, orcid?: string | null }} p @param {string | null} [apart]
 */
export async function personRef(p, apart = null) {
  if (p.orcid) return `orcid:${p.orcid}`;
  return `person:${(await sha256Hex(`${nameKey(p.name)}${apart ? `\n${apart}` : ""}`)).slice(0, 40)}`;
}

/**
 * The evidence with one more page, the newest last; null when that page is there already.
 * @param {Evidence[]} had @param {Evidence} add
 */
export function withEvidence(had, add) {
  if (had.some((e) => e.ref === add.ref || (e.url && e.url === add.url))) return null;
  return [...had, add].slice(-EVIDENCE_MAX);
}

/** The evidence an item holds, whatever is in its data. @param {any} data @returns {Evidence[]} */
export const evidenceOf = (data) => (Array.isArray(data?.evidence) ? data.evidence.filter((e) => e && typeof e === "object" && typeof e.title === "string") : []);
