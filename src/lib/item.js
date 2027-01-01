// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Turns what the person chose to save into changes to the library (item.add, folder.create, …), within
// the limits in types.js.

import { VIA } from "./edition.js";
import { LIMITS, isKind } from "./types.js";
import { INTERNAL_IDS, idRef, isSafeRef, isoDate, linkRef, quoteRef } from "./detect.js";
import { looksLikeName, nameKey, orcidIn, personRef, tidyName } from "./people.js";
import { firstLines, skillData } from "./skills.js";

/** A note is a line, not a page. */
export const NOTE_MAX = 100;

/** @typedef {import("./detect.js").Ids} Ids */

/** A new id for an item or a folder (UUID v4). */
export const uuid = () => crypto.randomUUID();

/**
 * Each change carries its own key, so a change sent twice to a server would still count once.
 * @param {string} installId
 */
export const opKey = (installId) => `tb.${installId.slice(0, 8)}.${uuid()}`;

/** Counts characters as people do (code points), and cuts on a code point. */
export function clip(s, max) {
  const chars = Array.from(String(s ?? ""));
  return chars.length > max ? `${chars.slice(0, max - 1).join("")}…` : chars.join("");
}

const oneLine = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const text = (s) =>
  String(s ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .trim();

/** Only https links are kept (no user name or password in them). */
export function httpsOrNull(href) {
  try {
    const u = new URL(href);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    const s = u.href;
    return s.length <= LIMITS.URL_MAX && !/\s/.test(s) ? s : null;
  } catch {
    return null;
  }
}

/**
 * How much room details take: bytes, not characters, of the JSON as a database writes it, with a space after
 * each comma and colon.
 * @param {unknown} v @returns {number}
 */
export function dataBytes(v) {
  let spaces = 0;
  const count = (/** @type {unknown} */ x) => {
    if (!x || typeof x !== "object") return;
    const inside = Object.values(x).filter((y) => y !== undefined);
    spaces += Math.max(0, inside.length - 1) + (Array.isArray(x) ? 0 : inside.length);
    inside.forEach(count);
  };
  count(v);
  return new TextEncoder().encode(JSON.stringify(v) ?? "").length + spaces;
}

/**
 * The small copy of the thing that's kept with the item (at most 16 KB as JSON). Longer parts are cut until it fits.
 * @param {Record<string, unknown>} data
 */
export function fitData(data) {
  const d = { ...data };
  const size = () => dataBytes(d);
  if (size() <= LIMITS.DATA_MAX) return d;
  // A skill's instructions keep their first lines, and say that there's more at the source.
  const skill = /** @type {{ text?: string } | undefined} */ (d.skill);
  for (let room = 11_000; skill?.text && size() > LIMITS.DATA_MAX && room > 0; room -= 1000) {
    const text = firstLines(skill.text, room);
    d.skill = { ...skill, text, ...(text.length < skill.text.length ? { cut: true } : {}) };
  }
  if (typeof d.quote === "string") d.quote = clip(d.quote, 4000);
  if (size() > LIMITS.DATA_MAX && Array.isArray(d.authors)) d.authors = d.authors.slice(0, 5);
  if (size() > LIMITS.DATA_MAX && typeof d.quote === "string") d.quote = clip(d.quote, 1000);
  if (size() > LIMITS.DATA_MAX && d.ids && typeof d.ids === "object") {
    const ids = /** @type {Record<string, string>} */ (d.ids);
    d.ids = Object.fromEntries(Object.entries(ids).slice(0, 10).map(([k, v]) => [k, clip(v, 200)]));
  }
  // An expert's oldest evidence goes before its words do.
  while (size() > LIMITS.DATA_MAX && Array.isArray(d.evidence) && d.evidence.length > 1) d.evidence = d.evidence.slice(1);
  for (const k of Object.keys(d)) if (size() > LIMITS.DATA_MAX && typeof d[k] === "string") d[k] = clip(/** @type {string} */ (d[k]), 300);
  return d;
}

/**
 * @typedef {object} Capture What the person is saving.
 * @property {"page" | "selection" | "link"} mode
 * @property {string} url             the page, or the link's target in "link" mode
 * @property {string} [pageUrl]       the page the link or the quote was on
 * @property {string} kind
 * @property {string} title
 * @property {string | null} [summary]
 * @property {string | null} [note]
 * @property {string | null} [quote]  the highlighted text (selection mode)
 * @property {Ids} [ids]
 * @property {string[]} [authors]
 * @property {string | null} [journal]
 * @property {string | null} [published]
 * @property {string} [site]
 * @property {string} [linkText]
 * @property {string | null} [media]
 * @property {string | null} [cover]
 * @property {string | null} [producer]
 * @property {Record<string, number>} [stats]
 * @property {Record<string, string>} [facts]
 * @property {number | null} [seconds]
 * @property {import("./people.js").Person[]} [people]
 * @property {string} [pageTitle]     the page's title, when what's saved is a person on it
 * @property {string} [pageKind]      what the page itself is, when it's saved as something else
 * @property {boolean} [apart]        an expert who only shares a name with one already saved
 * @property {boolean} [auto]         the Clipper chose the folder
 * @property {import("./skills.js").Skill | null} [skill]  the skill for AI agents being saved
 */

/**
 * The ref for what's being saved: an identifier when the thing has one, else the page's link, or
 * the passage for a quote.
 * @param {Capture} c
 */
export async function refFor(c) {
  if (c.kind === "expert") {
    const own = profileOf(c);
    const byId = own ? idRef("expert", c.ids ?? {}) : null;
    return byId ?? personRef({ name: c.title, orcid: personIn(c)?.orcid }, c.apart ? c.url : null);
  }
  if (c.mode === "selection" && c.quote) return quoteRef(c.pageUrl || c.url, c.quote);
  const byId = idRef(c.kind, c.ids ?? {});
  if (byId) return byId;
  return linkRef(c.url);
}

/** The person on the page with the name being saved. @param {Capture} c */
export const personIn = (c) => (c.people ?? []).find((p) => nameKey(p.name) === nameKey(c.title)) ?? null;

/** Whether the page is the expert's own profile, not something they made or are in. @param {Capture} c */
export const profileOf = (c) => (c.pageKind ?? c.kind) === "expert";

/**
 * The page an expert was found on, to keep with them; null on their own profile.
 * @param {Capture} c @returns {Promise<import("./people.js").Evidence | null>}
 */
export async function evidenceFor(c) {
  if (c.kind !== "expert" || profileOf(c)) return null;
  const kind = c.pageKind && c.pageKind !== "expert" ? c.pageKind : "webpage";
  const ref = await refFor({ ...c, kind, mode: c.mode === "link" ? "link" : "page", quote: null });
  const date = isoDate(c.published ?? null);
  // The words that were highlighted about them, unless that was the name itself.
  const quote = oneLine(c.quote);
  return {
    title: clip(oneLine(c.pageTitle) || c.site || safeHost(c.url), 300),
    url: httpsOrNull(c.url),
    ref,
    kind,
    ...(quote && nameKey(quote) !== nameKey(c.title) ? { quote: clip(quote, 300) } : {}),
    ...(date ? { date } : {}),
    ...(c.producer || c.site ? { site: clip(oneLine(c.producer || c.site), 120) } : {}),
  };
}

/**
 * An item.add op for a capture, checked against the rules in types.js.
 * @param {Capture} c
 * @param {{ folder: string | null, installId: string, ref?: string }} where
 * @returns {Promise<import("./queue.js").ItemAddOp>}
 */
export async function itemAddOp(c, where) {
  if (!isKind(c.kind)) throw new Error(`Unknown type: ${c.kind}`);
  const expert = c.kind === "expert";
  if (expert && !looksLikeName(c.title)) {
    // Anything a person typed as a name may stand; a page's headline may not.
    if (!oneLine(c.title) || oneLine(c.title) === oneLine(c.pageTitle)) throw new Error("An expert is saved by name. Write who it is.");
  }
  const evidence = await evidenceFor(c);
  const person = expert ? personIn(c) : null;
  const ref = where.ref ?? (await refFor(c));
  if (!isSafeRef(ref, c.url)) throw new Error(`That can't be named: ${ref}`);
  const title = expert ? clip(tidyName(c.title), LIMITS.TITLE_MAX) : clip(oneLine(c.title) || oneLine(c.linkText) || c.site || safeHost(c.url) || "Untitled", LIMITS.TITLE_MAX);
  // What stands under an expert's name is who they are, not what the paper says.
  const summary = expert ? text(evidence ? person?.role : c.summary) : c.mode === "selection" && c.quote ? text(c.quote) : text(c.summary);
  const note = oneLine(text(c.note));
  const cover = c.cover && httpsOrNull(c.cover);
  // Where to find them: their ORCID record, their profile, or the page they were found on.
  const orcid = expert ? orcidIn(person?.orcid ?? c.ids?.orcid) : null;
  const url = expert && evidence && orcid ? `https://orcid.org/${orcid}` : httpsOrNull(c.url);
  const page = c.pageUrl && c.pageUrl !== c.url ? c.pageUrl : null;
  const ids = expert && evidence ? /** @type {Ids} */ (orcid ? { orcid } : {}) : Object.fromEntries(Object.entries(c.ids ?? {}).filter(([k, v]) => v && !INTERNAL_IDS.has(k)));
  const data = fitData({
    via: VIA,
    v: 1,
    mode: c.mode,
    site: c.site ?? safeHost(c.url),
    ...(c.url && !httpsOrNull(c.url) ? { page_url: clip(c.url, 2000) } : {}),
    ...(page ? { page_url: clip(page, 2000) } : {}),
    ...(Object.keys(ids).length ? { ids } : {}),
    ...(expert
      ? { ...(person?.role ? { role: clip(person.role, 300) } : {}), ...(evidence ? { evidence: [evidence] } : {}) }
      : {
          // The three identifiers most asked for, at the top of an item's data as well.
          ...(ids.doi && !["dataset", "skill", "tool"].includes(c.kind) ? { doi: ids.doi } : {}),
          ...(ids.pmid ? { pmid: ids.pmid } : {}),
          ...(ids.nct && c.kind === "trial" ? { nct: ids.nct } : {}),
          ...(c.authors?.length ? { authors: c.authors.slice(0, 20).map((a) => clip(a, 120)) } : {}),
          ...(c.journal ? { journal: clip(c.journal, 300) } : {}),
          ...(c.producer ? { producer: clip(c.producer, 200) } : {}),
          ...(c.published ? { published: clip(c.published, 40) } : {}),
          ...(isoDate(c.published ?? null) ? { date_iso: isoDate(c.published ?? null) } : {}),
          ...(c.media ? { media: c.media } : {}),
          ...(Object.keys(c.stats ?? {}).length ? { stats: c.stats } : {}),
          ...(Object.keys(c.facts ?? {}).length ? { facts: c.facts } : {}),
          ...(c.seconds ? { seconds: c.seconds } : {}),
        }),
    ...(cover && !(expert && evidence) ? { image: cover } : {}),
    // The skill itself: an agent can follow it from here. A passage from its page is only that.
    ...(c.kind === "skill" && c.skill && !ref.startsWith("quote:") ? { skill: skillData(c.skill) } : {}),
    // Whether the Clipper chose the folder, or the person did.
    ...(c.auto === undefined ? {} : { filed: c.auto ? "auto" : "person" }),
    ...(c.mode === "selection" && c.quote && !expert ? { quote: clip(text(c.quote), 8000) } : {}),
    ...(c.mode === "link" && c.linkText ? { link_text: clip(oneLine(c.linkText), 300) } : {}),
    captured_at: new Date().toISOString(),
  });
  return {
    op: "item.add",
    key: opKey(where.installId),
    id: uuid(),
    folder: where.folder,
    ref,
    kind: c.kind,
    title,
    ...(summary ? { summary: clip(summary, LIMITS.TEXT_MAX) } : {}),
    ...(url ? { url } : {}),
    data,
    ...(note ? { note: clip(note, NOTE_MAX) } : {}),
  };
}

/**
 * A skill saved from a list or a command has a name and a link; its own page, clipped later, adds its
 * instructions to it. Null when there's nothing to add.
 * @param {import("./library.js").ItemLite} had @param {{ kind: string, summary?: string, url?: string, data?: any }} now @param {string} installId
 * @returns {import("./queue.js").ItemUpdateOp | null}
 */
export function fuller(had, now, installId) {
  const skill = now.kind === "skill" ? now.data?.skill : null;
  if (!skill?.text || had.skill?.lines !== 0 || !had.data) return null;
  const facts = { ...(had.data.facts ?? {}), ...(now.data.facts ?? {}) };
  return {
    op: "item.update",
    key: opKey(installId),
    id: had.id,
    ...(now.summary && !had.summary ? { summary: now.summary } : {}),
    ...(now.url ? { url: now.url } : {}),
    data: fitData({ ...had.data, ...(Object.keys(facts).length ? { facts } : {}), skill: { ...had.data.skill, ...skill } }),
  };
}

/**
 * @param {string} name
 * @param {{ parent: string | null, installId: string }} where
 * @returns {import("./queue.js").FolderCreateOp}
 */
export function folderCreateOp(name, where) {
  const n = clip(oneLine(name), LIMITS.NAME_MAX);
  if (!n) throw new Error("A collection needs a name.");
  return { op: "folder.create", key: opKey(where.installId), id: uuid(), name: n, parent: where.parent };
}

function safeHost(href) {
  try {
    return new URL(href).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
