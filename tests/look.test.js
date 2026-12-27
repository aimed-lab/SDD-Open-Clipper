// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// The looks are checked, not eyeballed: every colour that carries words meets WCAG AA (4.5:1), and
// every type has an icon and a colour of its own.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { HOMES, TYPES } from "../src/lib/types.js";
import { ICONS } from "../src/ui/icons.js";
import { HUES, folderLook, lookOf } from "../src/ui/look.js";

const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
/** One colour over another. */
const over = (top, alpha, under) => `#${[1, 3, 5].map((i) => Math.round(parseInt(top.slice(i, i + 2), 16) * alpha + parseInt(under.slice(i, i + 2), 16) * (1 - alpha)).toString(16).padStart(2, "0")).join("")}`;

describe("colours", () => {
  for (const [name, h] of Object.entries(HUES))
    it(`${name} is readable in light and in dark`, () => {
      expect(contrast("#ffffff", h.solid), "white on the band").toBeGreaterThanOrEqual(4.5);
      expect(contrast(h.ink, h.soft), "ink on its tint").toBeGreaterThanOrEqual(4.5);
      expect(contrast(h.ink, "#ffffff"), "ink on the card").toBeGreaterThanOrEqual(4.5);
      expect(contrast(h.darkInk, h.darkSoft), "the same in dark").toBeGreaterThanOrEqual(4.5);
      expect(contrast(h.darkInk, "#1e2221"), "on the dark card").toBeGreaterThanOrEqual(4.5);
    });
  it("the band's words stay readable where its light is strongest behind them", () => {
    // The gradient reaches 13% white at the far right; the words end by three quarters of the way.
    for (const [name, h] of Object.entries(HUES)) expect(contrast("#ffffff", over("#ffffff", 0.07, h.solid)), name).toBeGreaterThanOrEqual(4);
  });
  it("the page's own words are readable on its paper, in light and in dark", () => {
    const css = readFileSync(new URL("../src/ui/base.css", import.meta.url), "utf8");
    const [light, dark] = [css.slice(0, css.indexOf("@media (prefers-color-scheme: dark)")), css.slice(css.indexOf("@media (prefers-color-scheme: dark)"))].map((t) => Object.fromEntries([...t.matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1], m[2]])));
    for (const t of [light, dark]) {
      for (const under of ["paper", "surface", "hover"]) for (const ink of ["ink", "muted", "danger"]) expect(contrast(t[ink], t[under]), `${ink} on ${under}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.warn, t["warn-soft"])).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.danger, t["danger-soft"])).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("types", () => {
  it("each has its own icon and a colour", () => {
    for (const t of TYPES) expect(lookOf(t.kind).icon, t.kind).toBe(t.kind);
    expect(new Set(TYPES.map((t) => ICONS[t.kind].join())).size).toBe(TYPES.length);
    expect(lookOf("something_new")).toMatchObject({ icon: "bookmark", solid: HUES.stone.solid });
    expect(lookOf("clinical_trial").icon).toBe("trial");
  });
  it("a folder clips go in has its own colour, and others a quiet one", () => {
    expect(folderLook({ name: "People" })).toBe(HUES.plum);
    expect(folderLook({ name: "KRAS" })).toBe(HUES.stone);
    for (const h of Object.values(HOMES)) expect(folderLook({ name: h.folder }), h.folder).not.toBe(HUES.stone);
  });
});
