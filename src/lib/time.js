// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// Dates and times in the person's own time zone (the browser's), in the same words everywhere:
//
//   "datetime"  Dec 19, 2026, 9:36 PM CST   (the default)
//   "date"      Dec 19, 2026
//   "time"      9:36 PM CST
//   "month"     Dec 2026
//   "relative"  just now · 5 min ago · 3 hr ago · yesterday · 4 days ago, then the date after a week;
//               "in 10 min" · "tomorrow" ahead.
//
// A calendar date alone ("2026-12-14": a paper's publication date, a trial's start) is that date in every zone.
const FORMATS = {
  date: { year: "numeric", month: "short", day: "numeric" },
  time: { hour: "numeric", minute: "2-digit", timeZoneName: "short" },
  datetime: { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" },
  month: { year: "numeric", month: "short" },
};
const NAMES = new Set([...Object.keys(FORMATS), "relative"]);
const formats = new Map();
function formatter(tz, format) {
  const key = `${tz} ${format}`;
  let f = formats.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", format === "day" ? { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" } : { ...FORMATS[format], timeZone: tz });
    if (formats.size > 200)
      formats.clear();
    formats.set(key, f);
  }
  return f;
}
// "UTC", or a region and a city ("America/Chicago"): never an offset, a POSIX string or an abbreviation.
const ZONE = /^(?:UTC|[A-Za-z][A-Za-z_]*(?:\/[A-Za-z0-9_+-]+){1,2})$/;
const zones = new Map();
/** An IANA zone name this runtime knows ("America/Chicago", "UTC"). */
export function isTimeZone(v) {
  if (typeof v !== "string" || v.length > 64 || !ZONE.test(v))
    return false;
  let ok = zones.get(v);
  if (ok === undefined) {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: v });
      ok = true;
    }
    catch {
      ok = false;
    }
    if (zones.size > 500)
      zones.clear();
    zones.set(v, ok);
  }
  return ok;
}
/** The browser's own zone, or UTC when it doesn't say. */
export function pageTimeZone() {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isTimeZone(tz) ? tz : "UTC";
}
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
// 2026-12-14T08:32, :05, .123, then Z, +05:30, +0530 or +05 (Postgres writes "+00"); none is UTC.
const DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})[Tt ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:([Zz])|([+-])(\d{2})(?::?(\d{2}))?)?$/;
function utc(y, mo, d, h = 0, mi = 0, s = 0, ms = 0) {
  const t = new Date(Date.UTC(2000, mo - 1, d, h, mi, s, ms));
  t.setUTCFullYear(y);
  return t.getUTCFullYear() === y && t.getUTCMonth() === mo - 1 && t.getUTCDate() === d ? t.getTime() : NaN;
}
function isoTime(v) {
  const m = DATE_TIME.exec(v);
  if (!m)
    return NaN;
  const [h, mi, s] = [+m[4], +m[5], m[6] === undefined ? 0 : +m[6]];
  if (h > 23 || mi > 59 || s > 59)
    return NaN;
  const ms = m[7] === undefined ? 0 : +m[7].slice(0, 3).padEnd(3, "0");
  const at = utc(+m[1], +m[2], +m[3], h, mi, s, ms);
  if (!m[9])
    return at;
  const [oh, om] = [+m[10], m[11] === undefined ? 0 : +m[11]];
  if (oh > 23 || om > 59)
    return NaN;
  return at - (m[9] === "-" ? -1 : 1) * (oh * 60 + om) * 60_000;
}
/** { date, day }: day is "YYYY-MM-DD" for a calendar date with no time. null when it isn't a time. */
function toTime(value) {
  if (value === null || value === undefined || value === "")
    return null;
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? null : { date: new Date(value.getTime()), day: "" };
  if (typeof value === "number") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : { date: d, day: "" };
  }
  if (typeof value !== "string")
    return null;
  const v = value.trim();
  const only = DATE_ONLY.exec(v);
  if (only) {
    const at = utc(+only[1], +only[2], +only[3], 12);
    return Number.isNaN(at) ? null : { date: new Date(at), day: v };
  }
  const d = new Date(/^-?\d{11,16}$/.test(v) ? Number(v) : isoTime(v));
  return Number.isNaN(d.getTime()) ? null : { date: d, day: "" };
}
/** A time as ISO text for <time dateTime>: the calendar date alone for a date. "" when it isn't a time. */
export function isoOf(value) {
  const t = toTime(value);
  return !t ? "" : t.day || t.date.toISOString();
}
function dayCount(ms, tz) {
  const parts = formatter(tz, "day").formatToParts(new Date(ms));
  const part = (type) => Number(parts.find((p) => p.type === type)?.value);
  return Math.round(utc(part("year"), part("month"), part("day")) / 86_400_000);
}
function ago(ms, now, tz) {
  const s = Math.round((now - ms) / 1000);
  const a = Math.abs(s);
  if (a < 60)
    return "just now";
  if (a < 3600)
    return s > 0 ? `${Math.floor(a / 60)} min ago` : `in ${Math.floor(a / 60)} min`;
  if (a < 86400)
    return s > 0 ? `${Math.floor(a / 3600)} hr ago` : `in ${Math.floor(a / 3600)} hr`;
  const days = Math.abs(dayCount(now, tz) - dayCount(ms, tz));
  if (!Number.isFinite(days) || days >= 7)
    return "";
  if (days === 0)
    return s > 0 ? `${Math.floor(a / 3600)} hr ago` : `in ${Math.floor(a / 3600)} hr`;
  if (days <= 1)
    return s > 0 ? "yesterday" : "tomorrow";
  return s > 0 ? `${days} days ago` : `in ${days} days`;
}
/**
 * A time as the person would say it in their zone (see the top of this file). `timeZone`: the browser's
 * by default. "" when `value` isn't a time.
 */
export function formatTime(value, format = "datetime", timeZone, now) {
  const t = toTime(value);
  if (!t)
    return "";
  const f = NAMES.has(format) ? format : "datetime";
  if (t.day)
    return formatter("UTC", f === "month" ? "month" : "date").format(t.date);
  const tz = isTimeZone(timeZone) ? timeZone : pageTimeZone();
  if (f === "relative") {
    const from = now instanceof Date ? now.getTime() : typeof now === "number" && Number.isFinite(now) ? now : Date.now();
    return ago(t.date.getTime(), from, tz) || formatter(tz, "date").format(t.date);
  }
  return formatter(tz, f).format(t.date);
}
/** The person's calendar day of a time, "YYYY-MM-DD", in their zone (or the one given): to group by day. */
export function dayOf(value, timeZone) {
  const t = toTime(value);
  if (!t)
    return "";
  if (t.day)
    return t.day;
  const parts = formatter(isTimeZone(timeZone) ? timeZone : pageTimeZone(), "day").formatToParts(t.date);
  const part = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year").padStart(4, "0")}-${part("month")}-${part("day")}`;
}
