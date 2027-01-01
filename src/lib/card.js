// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The card for a clip: what form it's in (article, video, podcast, PDF), its cover, who made it, when,
// and its numbers (views, citations, stars, a trial's phase). Read from what the page says (extract.js)
// on the way in, and from what's kept on the way out, so every row in the library tells its story the same way.

import { canonicalKind, labelOf } from "./types.js";
import { isoDate, publicUrl } from "./detect.js";
import { formatTime } from "./time.js";
import { whenOf } from "./event.js";
import { evidenceOf, looksLikeName, tidyName } from "./people.js";

const oneLine = (/** @type {unknown} */ s) => String(s ?? "").replace(/\s+/g, " ").trim();

/** The numbers worth keeping, in the order they're shown, with their words. */
const COUNTS = /** @type {const} */ ({
  citations: ["citation", "citations"],
  views: ["view", "views"],
  downloads: ["download", "downloads"],
  stars: ["star", "stars"],
  forks: ["fork", "forks"],
  plays: ["play", "plays"],
  likes: ["like", "likes"],
  comments: ["comment", "comments"],
  shares: ["share", "shares"],
  followers: ["follower", "followers"],
  altmetric: ["Altmetric", "Altmetric"],
});

/** "12k", "1,234", "1.2M", "3.4 million" → a number; null when it isn't one. @param {unknown} raw */
export function toNumber(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) && raw >= 0 ? Math.round(raw) : null;
  const m = /^(\d[\d.,\s]*?)\s*([kmb]|thousand|million|billion)?$/i.exec(oneLine(raw));
  if (!m) return null;
  const by = { k: 1e3, t: 1e3, m: 1e6, b: 1e9 }[(m[2] ?? "").charAt(0).toLowerCase()] ?? 1;
  let d = m[1].replace(/\s/g, "");
  // 1.234.567 and 12.345 are thousands; 1.2M and 3,4 Mio are decimals.
  if (by === 1) d = d.replace(/[.,](?=\d{3}(?:\D|$))/g, "");
  const n = Number(d.replace(/,(?=\d{3}(?:\D|$))/g, "").replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * by) : null;
}

/** 12345 → "12.3K". @param {number} n */
export const short = (n) => new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(n);

/** "PT1H2M3S", "1:02:03" or a number of seconds → seconds. @param {unknown} raw */
export function toSeconds(raw) {
  const s = oneLine(raw);
  const iso = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)(?:\.\d+)?S)?$/i.exec(s);
  if (iso && s.length > 2) return Number(iso[1] ?? 0) * 86400 + Number(iso[2] ?? 0) * 3600 + Number(iso[3] ?? 0) * 60 + Number(iso[4] ?? 0) || null;
  if (/^\d{1,2}(:\d{2}){1,2}$/.test(s)) return s.split(":").reduce((a, b) => a * 60 + Number(b), 0) || null;
  return /^\d{1,6}$/.test(s) ? Number(s) || null : null;
}

/** 754 → "13 min", 4980 → "1 h 23 min". @param {number} s */
export function lasts(s) {
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}

const VIDEO = /(^|\.)(youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|ted\.com|jove\.com|videocast\.nih\.gov|loom\.com|wistia\.com)$/;
const AUDIO = /(^|\.)(podcasts\.apple\.com|open\.spotify\.com|soundcloud\.com|podbean\.com|buzzsprout\.com|simplecast\.com|libsyn\.com|transistor\.fm|music\.amazon\.com)$/;
const SLIDES = /(^|\.)(slideshare\.net|speakerdeck\.com|slides\.com)$/;

/**
 * The form it's in, when the type doesn't say it: "Video", "Podcast", "Slides", "PDF"; else null.
 * @param {URL} u @param {{ meta?: Record<string, string[]>, jsonld?: { types: string[] }[] }} page @param {string} kind
 */
export function mediaOf(u, page, kind) {
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  const og = (page.meta?.["og:type"]?.[0] ?? "").toLowerCase();
  const main = new Set((page.jsonld ?? []).slice(0, 4).flatMap((j) => j.types.map((t) => t.toLowerCase().replace(/^.*[/#:]/, ""))));
  if (/\.pdf$/i.test(u.pathname) || /\/pdf(\/|$)/i.test(u.pathname)) return "PDF";
  if (AUDIO.test(host) || main.has("podcastepisode") || main.has("podcastseries") || main.has("audioobject")) return "Podcast";
  if (VIDEO.test(host) || /^video/.test(og) || (kind === "talk" && main.has("videoobject"))) return "Video";
  if (SLIDES.test(host) || main.has("presentationdigitaldocument")) return "Slides";
  return null;
}

/** "News article", "Paper · PDF", and for a talk the form alone: "Video". @param {string} kind @param {string | null | undefined} media */
export const typeLine = (kind, media) => (!media ? (canonicalKind(kind) === "talk" ? "Talk" : labelOf(kind)) : canonicalKind(kind) === "talk" ? media : `${labelOf(kind)} · ${media}`);

/** A picture that is the site's own on every page (a logo, a blank) says nothing about this one. */
const DULL = /(?:^|[/_.-])(?:logo|logos|favicon|sprite|spacer|blank|placeholder|avatar[-_]default|default[-_](?:image|share|og|social)|og[-_]?default|social[-_]?(?:share|default)|share[-_]?(?:image|default)|(?:\w+-)?meta-image|site-?image|apple-touch-icon|no-?image)(?:[/_.-]|\d|$)/i;

/** The cover: the picture the page gives for itself, as an https address. @param {any} page @param {string} base */
export function coverOf(page, base) {
  const m = page.meta ?? {};
  const first = (page.jsonld ?? []).find((j) => j.image);
  for (const raw of [page.image, m["og:image:secure_url"]?.[0], m["og:image"]?.[0], m["og:image:url"]?.[0], m["twitter:image"]?.[0], m["twitter:image:src"]?.[0], m["parsely-image-url"]?.[0], first?.image]) {
    if (!raw) continue;
    try {
      const u = new URL(publicUrl(new URL(raw, base).href));
      if (u.protocol === "http:") u.protocol = "https:";
      if (u.protocol !== "https:" || u.username || DULL.test(u.pathname) || /\.svg$/i.test(u.pathname) || u.href.length > 1000) continue;
      return u.href;
    } catch {
      /* not an address */
    }
  }
  return null;
}

/**
 * The card of the page being saved.
 * @param {any} page  what extract.js read ({} when the page couldn't be)
 * @param {string} url
 * @param {import("./detect.js").Detection} d
 * @returns {{ media: string | null, cover: string | null, producer: string | null, stats: Record<string, number>, facts: Record<string, string>, seconds: number | null, abstract: string | null, published: string | null }}
 */
export function cardOf(page, url, d) {
  const u = new URL(url);
  const m = page.meta ?? {};
  const main = (page.jsonld ?? [])[0];
  /** @type {Record<string, number>} */
  const stats = {};
  const said = Object.assign({}, page.counts ?? {}, ...(page.jsonld ?? []).slice(0, 3).map((j) => j.stats ?? {}).reverse());
  for (const k of Object.keys(COUNTS)) {
    const n = toNumber(said[k]);
    if (n) stats[k] = n;
  }
  /** @type {Record<string, string>} */
  const facts = {};
  for (const [k, v] of Object.entries(page.facts ?? {})) if (oneLine(v)) facts[k] = oneLine(v).slice(0, 80);
  // An event: when and where, and its first day is its date (not the day the page was put up).
  const event = d.kind === "event" ? (page.jsonld ?? []).find((j) => j.start) : null;
  for (const [k, v] of Object.entries({ start: event?.start, end: event?.end, where: event?.place })) if (oneLine(v)) facts[k] = oneLine(v).slice(0, 80);
  const site = oneLine(m["og:site_name"]?.[0]) || null;
  // Who put it out: the journal for a paper, the channel for a video, the outlet for a story, the sponsor for a trial.
  const producer = oneLine(page.producer) || oneLine(m["dc.contributor.assignee"]?.[0]) || oneLine(d.journal) || oneLine(m.citation_publisher?.[0] ?? m["dc.publisher"]?.[0]) || oneLine((page.jsonld ?? []).find((j) => j.publisher)?.publisher) || site;
  const seconds = toSeconds(page.duration) ?? toSeconds((page.jsonld ?? []).find((j) => j.duration)?.duration) ?? toSeconds(m["video:duration"]?.[0] ?? m["og:video:duration"]?.[0] ?? m["music:duration"]?.[0]);
  const abstract = oneLine(page.abstract);
  return {
    media: mediaOf(u, page, d.kind),
    cover: coverOf(page, url),
    producer: producer && producer.toLowerCase() !== d.site ? producer.slice(0, 200) : null,
    stats,
    facts,
    seconds,
    // The page's own abstract, when the description is that text cut short or missing.
    abstract: abstract && abstract.length > (d.summary?.length ?? 0) ? abstract : null,
    published: oneLine(event?.start) || oneLine(page.published) || d.published || oneLine(main?.datePublished) || null,
  };
}

/** "Proprietary. LICENSE.txt has complete terms" → "Proprietary license"; "MIT" → "MIT license". @param {string} s */
const brief = (s) => {
  const t = s.split(/[.,;(]\s|\s[(–—-]/)[0].replace(/\s+licen[cs]e.*$/i, "").trim();
  return /^see\b|licen[cs]e/i.test(t) || t.length > 24 ? "License at the source" : `${t} license`;
};

const sentence = (/** @type {unknown} */ s) => oneLine(s).charAt(0).toUpperCase() + oneLine(s).slice(1).toLowerCase();

/**
 * The numbers in words, the ones that matter most first: "48 citations", "1.2K views", "Phase 2", "13 min".
 * @param {{ stats?: Record<string, unknown> | null, facts?: Record<string, unknown> | null, seconds?: number | null }} c
 * @returns {{ key: string, value: string, label: string, title: string }[]}
 */
export function figures({ stats, facts, seconds }) {
  const out = [];
  const f = facts ?? {};
  const when = whenOf(f.start, f.end);
  if (when) out.push({ key: "when", value: when, label: "", title: "When, as the event's page says it" });
  if (f.where) out.push({ key: "where", value: oneLine(f.where), label: "", title: "Where" });
  if (f.status) out.push({ key: "status", value: sentence(f.status), label: "", title: "Status" });
  if (f.phase) out.push({ key: "phase", value: oneLine(f.phase).replace(/^phase\s*/i, "Phase "), label: "", title: "Phase" });
  const people = toNumber(oneLine(f.enrollment).replace(/\s*(participants?|patients?|subjects?).*$/i, ""));
  if (people) out.push({ key: "enrollment", value: people.toLocaleString("en-US"), label: people === 1 ? "participant" : "participants", title: "Enrollment" });
  // A skill's: which version was kept, and what may be done with it.
  if (f.version) out.push({ key: "version", value: `Version ${oneLine(f.version).replace(/^v(?=\d)/i, "").slice(0, 20)}`, label: "", title: "Version" });
  if (f.license) out.push({ key: "license", value: brief(oneLine(f.license)), label: "", title: `License: ${oneLine(f.license)}` });
  if (seconds) out.push({ key: "length", value: lasts(seconds), label: "", title: "Length" });
  for (const [k, [one, many]] of Object.entries(COUNTS)) {
    const n = toNumber(stats?.[k]);
    if (n) out.push({ key: k, value: short(n), label: n === 1 ? one : many, title: `${n.toLocaleString("en-US")} ${n === 1 ? one : many}, when it was saved` });
  }
  return out;
}

/** Two authors by name, more as "Ana Silva and 5 others"; "Silva, Ana" as people say it. @param {string[]} who */
export const byWho = (who) => {
  const names = who.slice(0, 2).map((n) => (/^[^,]+,[^,]+$/.test(n) && looksLikeName(n) ? tidyName(n) : n));
  return who.length > 2 ? `${names[0]} and ${who.length - 1} others` : names.join(" and ");
};

const listOf = (/** @type {unknown} */ v) => (Array.isArray(v) ? v : v ? [v] : []).map((a) => oneLine(typeof a === "object" && a ? /** @type {any} */ (a).name : a)).filter(Boolean);
const pick = (/** @type {any} */ d, /** @type {string[]} */ ...keys) => {
  for (const k of keys) if (typeof d?.[k] === "string" && d[k].trim()) return oneLine(d[k]);
  return null;
};

/**
 * What a row in the library shows.
 * @param {any} i  the item, as its item.add op says it
 */
export function rowOf(i) {
  const d = i.data && typeof i.data === "object" ? i.data : {};
  const cover = pick(d, "image", "cover", "thumbnail", "image_url", "thumbnail_url");
  const n = evidenceOf(d).length;
  return {
    by: byWho(listOf(d.authors ?? d.author ?? d.inventors ?? d.speakers).slice(0, 40)).slice(0, 160) || null,
    source: pick(d, "producer", "journal", "source", "publisher", "sponsor", "site"),
    date: isoDate(pick(d, "date_iso", "dateISO", "date", "published", "published_at")),
    media: pick(d, "media"),
    cover: cover && /^https:/.test(cover) ? cover : null,
    evidence: n,
    note: i.note ? oneLine(i.note).slice(0, 200) : null,
  };
}

/** The day it came out (kept on one line), or the month or year when that's all the page says. @param {string | null | undefined} iso */
export const day = (iso) => (!iso ? "" : /^\d{4}$/.test(iso) ? iso : formatTime(/^\d{4}-\d{2}$/.test(iso) ? `${iso}-15` : iso, iso.length === 7 ? "month" : "date").replace(/ /g, "\u00a0"));
