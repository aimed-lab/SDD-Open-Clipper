// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// An event: when it is, in words, and how it is shared: as text, or with a form that it fills in. A time is shown as the page gives it, which is the
// time where the event is: turning it into the reader's own would be wrong whenever the page doesn't name the zone.

const DATE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i;
const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** @param {unknown} raw */
function parts(raw) {
  const m = DATE.exec(String(raw ?? "").trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1, 6).map((n) => Number(n ?? 0));
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
  // Midnight is how many calendars write "all day".
  const time = m[4] !== undefined && (h || mi) ? `${h % 12 || 12}:${String(mi).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}` : "";
  const off = (m[6] ?? "").toUpperCase();
  const [, sign = "", oh = "", om = ""] = /^([+-])(\d{2}):?(\d{2})$/.exec(off) ?? [];
  const zone = !off ? "" : off === "Z" || (oh === "00" && om === "00") ? "UTC" : `UTC${sign === "-" ? "\u2212" : "+"}${Number(oh)}${om === "00" ? "" : `:${om}`}`;
  return { y, mo, d, time, zone };
}

/**
 * "Oct 20 to 21, 2026", "Oct 20, 2026, 9:00 AM to 5:00 PM (UTC−5)"; "" when the page gives no date this can read.
 * @param {unknown} start @param {unknown} [end]
 */
export function whenOf(start, end) {
  const a = parts(start);
  if (!a) return "";
  const b = parts(end);
  const on = (/** @type {NonNullable<ReturnType<typeof parts>>} */ p, year = true) => `${MONTHS[p.mo - 1]} ${p.d}${year ? `, ${p.y}` : ""}`;
  const zone = a.time && a.zone ? ` (${a.zone})` : "";
  const order = (/** @type {NonNullable<ReturnType<typeof parts>>} */ p) => p.y * 10_000 + p.mo * 100 + p.d;
  if (!b || order(b) < order(a)) return `${on(a)}${a.time && `, ${a.time}`}${zone}`;
  if (order(a) === order(b)) return `${on(a)}${a.time && `, ${a.time}`}${a.time && b.time && b.time !== a.time ? ` to ${b.time}` : ""}${zone}`;
  // Over several days the days are what matters; each day's hours are on the event's page.
  if (a.y !== b.y) return `${on(a)} to ${on(b)}`;
  return `${on(a, false)} to ${a.mo === b.mo ? b.d : on(b, false)}, ${a.y}`;
}

/**
 * What to paste where an event is shared: its name, when, where, its page, and what it's about. Never the person's note.
 * @param {{ title: string, url?: string | null, summary?: string | null, facts?: Record<string, unknown> | null }} e
 */
export function eventText(e) {
  const when = whenOf(e.facts?.start, e.facts?.end);
  const where = String(e.facts?.where ?? "").trim();
  return [e.title, when && `When: ${when}`, where && `Where: ${where}`, e.url, e.summary && `\n${e.summary}`].filter(Boolean).join("\n");
}

/**
 * When and where an event is, in the page's own words: the form reads them.
 * @typedef {object} EventParts
 * @property {string} [type] @property {string} [starts] @property {string} [ends] @property {string} [venue] @property {string} [address] @property {string} [city] @property {string} [region] @property {string} [country]
 * @property {string} [mode]  "online", "offline" or "mixed"
 */
const PARTS = /** @type {const} */ (["type", "starts", "ends", "venue", "address", "city", "region", "country", "mode"]);

/**
 * The page's own event: the only one it names, or the one it is called after. A page that lists several has none,
 * since the first of them is nobody's choice.
 * @param {import("./detect.js").JsonLd[] | undefined} nodes @param {string} [title]
 */
export function eventOn(nodes, title) {
  const plain = (/** @type {string | undefined} */ s) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const all = (nodes ?? []).filter((n) => n.start);
  return all.find((n) => n.name && plain(n.name) === plain(title)) ?? (new Set(all.map((n) => plain(n.name))).size === 1 ? all[0] : null);
}

/** The parts of a place that was kept in words: "Example Hotel, Rockville, MD and Online". @param {unknown} where @returns {EventParts} */
function partsOf(where) {
  const all = String(where ?? "").trim();
  const place = all.replace(/^online( and |$)|( and |^)online$/i, "");
  const mode = place === all ? undefined : place ? "mixed" : "online";
  const [, venue, city, region] = /^(?:(.+), )?([^,]+), ([A-Z]{2})$/.exec(place) ?? [];
  return city ? { venue, city, region, mode } : { address: place || undefined, mode };
}

/** What says who opened an address, or from which mailing. The rest stays: the address must still open. */
const TRACKING = /^(utm_[a-z_]+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|_hsenc|_hsmi|mkt_tok|vero_id|oly_enc_id|oly_anon_id)$/i;

/** An address for a public page. @param {string} href */
export function cleanLink(href) {
  try {
    const u = new URL(href);
    // Only when there is something to take out: writing the rest again can change how it is spelled.
    for (const k of new Set(u.searchParams.keys())) if (TRACKING.test(k)) u.searchParams.delete(k);
    u.username = u.password = "";
    return u.href;
  } catch {
    return href;
  }
}

/** The form takes no longer address than this, and one cut short would open something else. */
const LINK_MAX = 500;

/**
 * The address of a community's form for an event, filled in. An ordinary link: nothing is sent until the person opens it,
 * and the community gets nothing until they send the form there. Never the person's note.
 * The names in it are the form's own (SDD Public, /share/event): they change together.
 * @param {{ url: string, title: string, summary?: string | null, facts?: Record<string, unknown> | null, event?: EventParts | null }} e
 * @param {{ form: string, on: string }} to  the form, and the community chosen in it at first
 */
export function shareLink(e, to) {
  const q = new URLSearchParams();
  const put = (/** @type {string} */ k, /** @type {unknown} */ v, max = 120) => {
    const s = typeof v === "string" ? Array.from(v.replace(/\s+/g, " ").trim()).slice(0, max).join("") : "";
    if (s) q.set(k, s);
  };
  put("on", to.on);
  const link = cleanLink(e.url);
  if (link.length <= LINK_MAX) put("link", link, LINK_MAX);
  put("via", "clipper");
  put("title", e.title, 200);
  put("about", e.summary, 400);
  // In the library, what was kept of when and where.
  const parts = e.event ?? { ...partsOf(e.facts?.where), starts: String(e.facts?.start ?? ""), ends: String(e.facts?.end ?? "") };
  for (const k of PARTS) put(k, parts[k], k === "address" ? 300 : 120);
  return `${to.form}?${q}`;
}
