// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// A paper found by Look up, as a citation to paste and as a file for a reference manager. RIS is what
// Zotero, EndNote and Mendeley open, and what NCBI's My Bibliography takes in.

import { PARTICLE, looksLikeName, tidyName } from "./people.js";

/**
 * @typedef {{ pmid: string, doi: string, pmcid: string, title: string, people: { name: string, group: boolean }[], journal: string,
 *   short: string, date: string, iso: string | null, volume: string, issue: string, pages: string, kind: string }} Paper
 */

const end = (/** @type {string} */ s) => (/[.?!]$/.test(s) ? s : `${s}.`);

/** The way the National Library of Medicine writes it: up to six authors, then "et al". @param {Paper} p */
export function citation(p) {
  const who = p.people.map((a) => a.name);
  const where = p.volume || p.issue || p.pages ? `;${p.volume}${p.issue ? `(${p.issue})` : ""}${p.pages ? `:${p.pages}` : ""}` : "";
  return [
    who.length ? end(who.length > 6 ? `${who.slice(0, 6).join(", ")}, et al` : who.join(", ")) : "",
    end(p.title),
    p.short || p.journal ? end(p.short || p.journal) : "",
    p.date || where ? `${p.date}${where}.` : "",
    p.doi ? `doi: ${p.doi}.` : "",
    `PMID: ${p.pmid}${p.pmcid ? `; PMCID: ${p.pmcid}` : ""}.`,
  ]
    .filter(Boolean)
    .join(" ");
}

/** PubMed writes "Wang Y" and "Smith JA Jr"; RIS wants the family name, a comma, then the rest. @param {{ name: string, group: boolean }} a */
function author({ name, group }) {
  const m = group ? null : /^(.+?) (\p{Lu}{1,4})(?: (Jr|Sr|\d(?:st|nd|rd|th)|II|III|IV))?$/u.exec(name);
  return m ? `${m[1]}, ${[...m[2]].map((c) => `${c}.`).join("")}${m[3] ? `, ${m[3]}` : ""}` : `${name}${group ? "," : ""}`;
}

const GROUP = /\b(alliance|association|collaborat\w*|commission|committee|consortium|council|initiative|investigators|network|programme?|project|study|trial)\b/i;

/**
 * An author as a page wrote them, for RIS: "Ana Silva" and "Silva A" as "Silva, …". Without the comma, a reference manager
 * takes the whole of it for the name of an organization and cites it so. A group keeps its name.
 * @param {string} name
 */
export function risName(name) {
  if (name.includes(",") || GROUP.test(name)) return name;
  const short = author({ name, group: false });
  if (short !== name || !looksLikeName(name)) return short;
  const w = tidyName(name).split(" ");
  let at = w.length - 1;
  while (at > 1 && PARTICLE.test(w[at - 1])) at--;
  return at > 0 ? `${w.slice(at).join(" ")}, ${w.slice(0, at).join(" ")}` : name;
}

/** @param {Paper} p */
function record(p) {
  const [first, last] = p.pages.split(/[-–]/);
  /** @type {[string, string | null | undefined][]} */
  const lines = [
    ["TY", "JOUR"],
    ...p.people.map((a) => /** @type {[string, string]} */ (["AU", author(a)])),
    ["TI", p.title],
    ["T2", p.journal || p.short],
    ["J2", p.short],
    ["PY", /^\d{4}/.exec(p.date || (p.iso ?? ""))?.[0]],
    ["DA", p.iso && p.iso.length === 10 ? p.iso.replace(/-/g, "/") : null],
    ["VL", p.volume],
    ["IS", p.issue],
    ["SP", first],
    ["EP", last],
    ["DO", p.doi],
    ["AN", p.pmid],
    ["C2", p.pmcid],
    ["DB", "PubMed"],
    ["UR", `https://pubmed.ncbi.nlm.nih.gov/${p.pmid}/`],
    ["ER", ""],
  ];
  return lines.filter(([k, v]) => v || k === "ER").map(([k, v]) => `${k}  - ${String(v ?? "").replace(/\s+/g, " ").trim()}`).join("\r\n");
}

/** One file for all of them. @param {Paper[]} papers */
export const ris = (papers) => `${papers.map(record).join("\r\n\r\n")}\r\n`;
