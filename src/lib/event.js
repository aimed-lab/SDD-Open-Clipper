// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// An event: when it is, in words, and the text to share it with. A time is shown as the page gives it, which is the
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
