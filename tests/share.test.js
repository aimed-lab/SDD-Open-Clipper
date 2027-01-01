// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// Sharing an event: which one a page is about, and the address that fills in the community's form.
import { describe, expect, it } from "vitest";
import { lean } from "../src/lib/capture.js";
import { cardOf } from "../src/lib/card.js";
import { cleanLink, eventOn, shareLink } from "../src/lib/event.js";

const to = { form: "https://forms.example.org/share", on: "cfde" };
const fields = (/** @type {any} */ e) => Object.fromEntries(new URL(shareLink(e, to)).searchParams);
const node = (o = {}) => ({ types: ["Event"], name: "Data Reuse Workshop", start: "2027-04-14", ...o });

describe("the event on a page", () => {
  it("is the one it names, or the one it's called after, and none of several", () => {
    expect(eventOn([{ types: ["WebPage"] }, node()])).toEqual(node());
    expect(eventOn([node(), node()])).toEqual(node()); // the same one, said twice
    expect(eventOn([node({ name: "Another" }), node()])).toBeNull();
    expect(eventOn([node({ name: "Another" }), node()], "data reuse  workshop")).toEqual(node());
    expect(eventOn([node({ start: undefined })])).toBeNull();
    expect(eventOn(undefined)).toBeNull();
  });

  it("gives no dates to a page that lists several", () => {
    const d = /** @type {any} */ ({ kind: "event", title: "Events", site: "example.org" });
    const page = /** @type {any} */ ({ jsonld: [node(), node({ name: "Another", start: "2027-05-01" })] });
    expect(cardOf(page, "https://example.org/events", d).facts).toEqual({});
    expect(cardOf(page, "https://example.org/events/x", { ...d, title: "Another" }).facts).toEqual({ start: "2027-05-01" });
  });

  it("isn't kept in parts when it's saved", () => {
    expect(lean(/** @type {any} */ ({ title: "A", event: { venue: "B" } }))).toEqual({ title: "A" });
  });
});

describe("the form it's shared with", () => {
  // These names are the form's: a change here goes with one there.
  const event = { type: "EducationEvent", starts: "2027-04-14T09:00:00-04:00", ends: "2027-04-15T16:30:00-04:00", venue: "Natcher Center", address: "45 Center Dr", city: "Bethesda", region: "MD", country: "US", mode: "mixed" };

  it("gets what the page says, and not the person's note", () => {
    const e = { url: "https://e.example.org/reuse?id=7&mc_eid=ab12&utm_source=mail#program", title: "  Data Reuse\n Workshop ", summary: "x".repeat(900), event, note: "private" };
    expect(fields(e)).toEqual({ on: "cfde", link: "https://e.example.org/reuse?id=7#program", via: "clipper", title: "Data Reuse Workshop", about: "x".repeat(400), ...event });
  });

  it("gets what was kept of it, from the library", () => {
    const from = (/** @type {string} */ where) => {
      const { on: _o, link: _l, via: _v, title: _t, ...rest } = fields({ url: "https://a.example/b", title: "A talk", facts: { start: "2027-03-02", where } });
      return rest;
    };
    expect(from("Example Hotel, Rockville, MD and Online")).toEqual({ starts: "2027-03-02", venue: "Example Hotel", city: "Rockville", region: "MD", mode: "mixed" });
    expect(from("Online and Example Hotel, Rockville, MD")).toEqual({ starts: "2027-03-02", venue: "Example Hotel", city: "Rockville", region: "MD", mode: "mixed" });
    expect(from("Rockville, MD")).toEqual({ starts: "2027-03-02", city: "Rockville", region: "MD" });
    expect(from("Online")).toEqual({ starts: "2027-03-02", mode: "online" });
    expect(from("Guildhall, London")).toEqual({ starts: "2027-03-02", address: "Guildhall, London" });
  });

  it("opens with only a link and a title, when that's all there is", () => {
    expect(fields({ url: "https://a.example/b", title: "A talk", summary: null })).toEqual({ on: "cfde", link: "https://a.example/b", via: "clipper", title: "A talk" });
  });

  it("gets no address rather than one cut short", () => {
    expect(fields({ url: `https://a.example/${"b".repeat(600)}`, title: "A talk" })).not.toHaveProperty("link");
  });
});

it("an address loses what says who opened it, and keeps what the page needs", () => {
  expect(cleanLink("https://a.example/e?cid=9&source=list&_hsenc=p2&mkt_tok=abc")).toBe("https://a.example/e?cid=9&source=list");
  expect(cleanLink("https://a.example/e?utm_source=1&utm_source=2")).toBe("https://a.example/e");
  expect(cleanLink(Object.assign(new URL("https://a.example/e"), { username: "me", password: "x" }).href)).toBe("https://a.example/e");
});
