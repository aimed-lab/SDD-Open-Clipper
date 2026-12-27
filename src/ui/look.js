// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// How each type and each folder looks. A type has one colour and one shape everywhere: the popup wears it
// while you save, and it marks the item in every list. Each `solid` carries white text at 4.5:1 or better,
// and each `soft` pair the same on its tint, in light and in dark (tests/look.test.js checks them all).

import { HOMES, canonicalKind } from "../lib/types.js";
import { ICONS } from "./icons.js";

/** @typedef {{ solid: string, soft: string, ink: string, darkSoft: string, darkInk: string }} Hue */

/** @type {Readonly<Record<string, Hue>>} */
export const HUES = Object.freeze({
  blue: { solid: "#28579a", soft: "#e6edf7", ink: "#28579a", darkSoft: "#1d2737", darkInk: "#9cbcf0" },
  teal: { solid: "#0b6e69", soft: "#e6f1ef", ink: "#0b6e69", darkSoft: "#15302d", darkInk: "#7fd3cb" },
  amber: { solid: "#9a4c0e", soft: "#f8ecdd", ink: "#9a4c0e", darkSoft: "#3a2a17", darkInk: "#f0b57a" },
  rose: { solid: "#8a3346", soft: "#f5e9ec", ink: "#8a3346", darkSoft: "#3a1f26", darkInk: "#f0a5b5" },
  olive: { solid: "#56661c", soft: "#edf1e1", ink: "#56661c", darkSoft: "#2b3119", darkInk: "#c5d77f" },
  slate: { solid: "#3c4f66", soft: "#e8ecf1", ink: "#3c4f66", darkSoft: "#232a33", darkInk: "#a9bdd6" },
  brown: { solid: "#5f4630", soft: "#f0ebe4", ink: "#5f4630", darkSoft: "#2c251e", darkInk: "#d9bf9f" },
  sand: { solid: "#6a5c1e", soft: "#f3efdd", ink: "#6a5c1e", darkSoft: "#333019", darkInk: "#dccd85" },
  iris: { solid: "#3b4aa8", soft: "#e9ebf7", ink: "#3b4aa8", darkSoft: "#22264a", darkInk: "#a9b4f0" },
  plum: { solid: "#7a3a78", soft: "#f4e9f4", ink: "#7a3a78", darkSoft: "#351f35", darkInk: "#e2ace0" },
  green: { solid: "#1a5632", soft: "#e3efe6", ink: "#1a5632", darkSoft: "#1d3326", darkInk: "#8fd3a8" },
  jade: { solid: "#005c47", soft: "#dff0eb", ink: "#005c47", darkSoft: "#12312a", darkInk: "#74d0b4" },
  sky: { solid: "#2563eb", soft: "#e5edfd", ink: "#1d4fc4", darkSoft: "#1a2745", darkInk: "#9dbcff" },
  violet: { solid: "#644ae3", soft: "#ece9fc", ink: "#5439cf", darkSoft: "#29234a", darkInk: "#bdb0ff" },
  indigo: { solid: "#3d49f0", soft: "#e8e9fd", ink: "#333ed6", darkSoft: "#20244c", darkInk: "#aab0ff" },
  moss: { solid: "#1b4526", soft: "#e4ede6", ink: "#1b4526", darkSoft: "#1c2f22", darkInk: "#96cda6" },
  stone: { solid: "#4a4740", soft: "#eeece6", ink: "#4a4740", darkSoft: "#2a2926", darkInk: "#c9c5bb" },
});

/** @type {Readonly<Record<string, string>>} */
const HUE_OF = Object.freeze({
  paper: "blue", preprint: "blue", news: "amber", trial: "rose", approval: "slate", patent: "brown", grant: "olive",
  dataset: "teal", geneset: "plum", ontology_term: "iris", webpage: "green", drug: "jade", compound: "jade", target: "sky",
  expert: "plum", organization: "slate", talk: "sand", event: "rose", vendor: "violet", instrument: "violet",
  project: "moss", skill: "violet", tool: "indigo",
});

/** The colour of each folder clips go in (HOMES in lib/types.js). @type {Readonly<Record<string, string>>} */
const HOME_HUE = Object.freeze({ research: "green", drugs: "jade", targets: "sky", people: "plum", suppliers: "violet", projects: "moss", tools: "indigo" });

/** @param {string} kind @returns {Hue & { icon: string }} */
export function lookOf(kind) {
  const k = canonicalKind(kind);
  return { ...(HUES[HUE_OF[k]] ?? HUES.stone), icon: k in HUE_OF && k in ICONS ? k : "bookmark" };
}

/** A folder's colour: by name for the ones clips go in, else a quiet one. @param {{ name: string } | null | undefined} f @returns {Hue} */
export function folderLook(f) {
  const home = Object.keys(HOMES).find((s) => HOMES[s].folder.toLowerCase() === f?.name?.trim().toLowerCase());
  return HUES[HOME_HUE[home ?? ""] ?? "stone"];
}

/**
 * Puts a colour on an element, for the style sheet (ui/base.css, .hue) to use in light and in dark.
 * @template {HTMLElement} T @param {T} el @param {Hue} hue @returns {T}
 */
export function paint(el, hue) {
  el.classList.add("hue");
  for (const [k, v] of [["--solid", hue.solid], ["--soft-l", hue.soft], ["--soft-d", hue.darkSoft], ["--tint-l", hue.ink], ["--tint-d", hue.darkInk]]) el.style.setProperty(k, v);
  return el;
}
