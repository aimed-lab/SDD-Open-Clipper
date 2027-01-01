// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The library as a file. It lives in this browser and nowhere else, so a copy the person can keep and open
// elsewhere matters: RIS for reference managers (Zotero, EndNote, Mendeley), CSV for spreadsheets, and JSON with
// everything there is.

import { NAME } from "./about.js";
import { evidenceOf } from "./people.js";
import { rowOf } from "./card.js";
import { risName } from "./cite.js";
import { FILE_VERSION } from "./import.js";
import { libraryOf } from "./library.js";
import { pathOf } from "./filing.js";
import { canonicalKind, labelOf } from "./types.js";

/** @typedef {import("./library.js").Kept} Entry @typedef {import("./queue.js").ItemAddOp} ItemAddOp */

/** The files there are, as the popup offers them. @type {Readonly<Record<string, { label: string, hint: string, type: string }>>} */
export const FORMATS = Object.freeze({
  ris: { label: "For a reference manager", hint: "RIS, for Zotero, EndNote and Mendeley", type: "application/x-research-info-systems" },
  csv: { label: "For a spreadsheet", hint: "CSV, for Excel, Numbers and Google Sheets", type: "text/csv" },
  json: { label: "Everything, to keep", hint: "JSON, with every detail and your folders", type: "application/json" },
});

/** RIS's own word for a type; what it has no word for goes in as a web page. @type {Readonly<Record<string, string>>} */
const RIS_TYPE = Object.freeze({ paper: "JOUR", preprint: "UNPB", news: "NEWS", patent: "PAT", dataset: "DATA", tool: "COMP", skill: "COMP", talk: "VIDEO" });

const oneLine = (/** @type {unknown} */ s) => String(s ?? "").replace(/\s+/g, " ").trim();
const words = (/** @type {unknown} */ v) => (Array.isArray(v) ? v.map(oneLine).filter(Boolean) : []);

/** @param {ItemAddOp} op @param {string} folder */
function risRecord(op, folder) {
  const d = /** @type {any} */ (op.data ?? {});
  const { source, date } = rowOf(op);
  /** @type {[string, unknown][]} */
  const lines = [
    ["TY", RIS_TYPE[canonicalKind(op.kind)] ?? "ELEC"],
    ["TI", op.title],
    ...words(d.authors).map((a) => /** @type {[string, string]} */ (["AU", risName(a)])),
    ["T2", d.journal ?? source],
    ["PY", date?.slice(0, 4)],
    ["DA", date && date.length > 4 ? date.replace(/-/g, "/") : null],
    ["DO", d.doi ?? d.ids?.doi],
    ["SN", canonicalKind(op.kind) === "patent" ? d.ids?.patent : null],
    ["AN", d.pmid ?? d.ids?.pmid ?? op.ref.replace(/^(?:link|quote|person):.*/, "")],
    ["AB", op.summary],
    ["N1", op.note],
    ["KW", labelOf(op.kind)],
    ["KW", folder],
    ["UR", op.url],
    ["ER", ""],
  ];
  return lines.filter(([k, v]) => v || k === "ER").map(([k, v]) => `${k}  - ${oneLine(v)}`).join("\r\n");
}

/**
 * One cell. A spreadsheet runs what begins with =, +, - or @ as a formula, and titles come from web pages: an
 * apostrophe in front keeps it as words.
 * @param {unknown} v
 */
function cell(v) {
  const s = oneLine(v);
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** @param {ItemAddOp} op @param {string} folder @param {string} saved */
function csvRow(op, folder, saved) {
  const d = /** @type {any} */ (op.data ?? {});
  const { source, date } = rowOf(op);
  const ids = Object.entries(d.ids ?? {}).map(([k, v]) => `${k}:${v}`);
  return [labelOf(op.kind), op.title, words(d.authors).join("; "), source, date, folder, op.note, op.url, ids.join("; "), op.summary, evidenceOf(d).map((e) => e.url ?? e.title).join("; "), saved.slice(0, 10)].map(cell).join(",");
}

/**
 * @param {string} format  one of FORMATS
 * @param {Entry[]} entries
 */
export function exportAs(format, entries) {
  if (!Object.hasOwn(FORMATS, format)) return { ok: false, message: "There is no such file." };
  const m = libraryOf(entries);
  const items = entries.flatMap((e) => (e.op.op === "item.add" ? [{ op: e.op, saved: e.created_at, folder: e.op.folder ? pathOf(m, e.op.folder) : "" }] : []));
  const text = {
    ris: () => `${items.map((i) => risRecord(i.op, i.folder)).join("\r\n\r\n")}\r\n`,
    // The mark at the start tells Excel that it's UTF-8.
    csv: () => `\uFEFF${["Type,Title,Authors,Source,Date,Folder,Note,Address,Identifiers,Summary,Evidence,Saved", ...items.map((i) => csvRow(i.op, i.folder, i.saved))].join("\r\n")}\r\n`,
    json: () => `${JSON.stringify({ from: NAME, version: FILE_VERSION, exported_at: new Date().toISOString(), folders: Object.values(m.folders).map(({ id, name, parent }) => ({ id, name, parent })), items: items.map(({ op: { op: _o, key: _k, ...item }, saved, folder }) => ({ ...item, folder_path: folder, saved_at: saved })) }, null, 2)}\n`,
  }[/** @type {"ris" | "csv" | "json"} */ (format)]();
  return { ok: true, text, type: FORMATS[format].type, name: `clipper-library-${new Date().toISOString().slice(0, 10)}.${format}`, count: items.length };
}
