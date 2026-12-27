// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { test } from "vitest";
import assert from "node:assert/strict";
import { formatTime, dayOf, isoOf, isTimeZone, pageTimeZone } from "../src/lib/time.js";

const NOW = Date.parse("2026-12-20T03:40:00Z");
const CASES = [["2026-12-20T03:39:30Z","relative","America/Chicago","just now"],
  ["2026-12-20T03:35:00Z","relative","America/Chicago","5 min ago"],
  ["2026-12-20T00:10:00Z","relative","America/Chicago","3 hr ago"],
  ["2026-12-19T03:40:00Z","relative","America/Chicago","yesterday"],
  ["2026-12-18T05:00:00Z","relative","America/Chicago","2 days ago"],
  ["2026-12-13T03:40:00Z","relative","America/Chicago","Dec 12, 2026"],
  ["2026-12-21T06:00:00Z","relative","America/Chicago","in 2 days"],
  ["2026-12-19T03:40:00Z","relative","Asia/Tokyo","yesterday"],
  ["2026-12-20T03:36:00Z","datetime","America/Chicago","Dec 19, 2026, 9:36 PM CST"],
  ["2026-12-20T03:36:00Z","datetime","Asia/Kolkata","Dec 20, 2026, 9:06 AM GMT+5:30"],
  ["2026-12-20T03:36:00Z","datetime","UTC","Dec 20, 2026, 3:36 AM UTC"],
  ["2026-07-04T15:00:00Z","datetime","America/Chicago","Jul 4, 2026, 10:00 AM CDT"],
  ["2026-12-20T03:36:00Z","date","America/Chicago","Dec 19, 2026"],
  ["2026-12-20T03:36:00Z","date","Asia/Tokyo","Dec 20, 2026"],
  ["2026-12-20T03:36:00Z","time","Europe/London","3:36 AM GMT"],
  ["2026-12-20T03:36:00Z","month","Pacific/Honolulu","Dec 2026"],
  ["2026-12-14","date","Asia/Tokyo","Dec 14, 2026"],
  ["2026-12-14","relative","America/Chicago","Dec 14, 2026"],
  ["2026-12-14","month","Pacific/Honolulu","Dec 2026"],
  ["2026-12-14 08:32:05+00","datetime","America/Chicago","Dec 14, 2026, 2:32 AM CST"],
  ["2026-12-14T08:32:05.123+05:30","datetime","UTC","Dec 14, 2026, 3:02 AM UTC"],
  ["2026-02-30","date","UTC",""],
  ["nonsense","date","UTC",""],
  ["","datetime","UTC",""]];

test("says every time in the same words", () => {
  for (const [value, format, zone, words] of CASES) {
    assert.equal(formatTime(value, format, zone, NOW), words, `${value} ${format} ${zone}`);
  }
});

test("the browser's own zone when none is given; IANA names only", () => {
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  assert.equal(pageTimeZone(), here);
  assert.equal(formatTime("2026-12-20T03:36:00Z"), formatTime("2026-12-20T03:36:00Z", "datetime", here));
  assert.ok(isTimeZone("Asia/Kolkata"));
  for (const bad of ["IST", "CST", "+05:30", "EST5EDT", "Mars/Olympus", "", null]) assert.equal(isTimeZone(bad), false, String(bad));
});

test("a calendar date is the same date everywhere; days group in the person's zone", () => {
  assert.equal(isoOf("2026-12-14"), "2026-12-14");
  assert.equal(isoOf("2026-12-20T03:36:00Z"), "2026-12-20T03:36:00.000Z");
  assert.equal(dayOf("2026-12-20T03:36:00Z", "America/Chicago"), "2026-12-19");
  assert.equal(dayOf("2026-12-20T03:36:00Z", "Asia/Tokyo"), "2026-12-20");
  assert.equal(dayOf("2026-12-14", "Pacific/Honolulu"), "2026-12-14");
});

test("the day daylight saving time ends has 25 hours: still hours ago on that day, not yesterday", () => {
  const now = Date.parse("2026-11-02T05:50:00Z"); // Nov 1, 2026, 11:50 PM CST
  assert.equal(formatTime("2026-11-01T05:10:00Z", "relative", "America/Chicago", now), "24 hr ago"); // 12:10 AM CDT that day
  assert.equal(formatTime("2026-11-01T04:50:00Z", "relative", "America/Chicago", now), "yesterday"); // Oct 31, 11:50 PM CDT
});
