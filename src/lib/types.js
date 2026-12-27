// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The kinds of things people collect in biomedical research, and the folder each kind goes in. This list is the
// one place that says so: the menus, the popup and the filing (filing.js) all read it, so a new kind is a line
// here, a shape in ui/icons.js and a colour in ui/look.js.

/**
 * @typedef {object} ItemType
 * @property {string} kind
 * @property {string} label
 * @property {string} hint
 * @property {string} home         the folder it goes in (a key of HOMES)
 * @property {string | null} collection  the collection it goes in, inside that folder; null for the folder itself
 */

/** The folders clips go in. People may rename theirs. @type {Readonly<Record<string, { folder: string }>>} */
export const HOMES = Object.freeze({
  research: { folder: "Research" },
  drugs: { folder: "Drugs" },
  targets: { folder: "Targets" },
  people: { folder: "People" },
  suppliers: { folder: "Suppliers" },
  projects: { folder: "Projects" },
  tools: { folder: "Tools" },
});

/** @type {readonly ItemType[]} */
export const TYPES = Object.freeze([
  { kind: "paper", label: "Paper", hint: "Journal article or review", home: "research", collection: "Papers" },
  { kind: "preprint", label: "Preprint", hint: "bioRxiv, medRxiv, arXiv, ChemRxiv and others", home: "research", collection: "Preprints" },
  { kind: "news", label: "News article", hint: "News story, blog post or press release", home: "research", collection: "News" },
  { kind: "trial", label: "Clinical trial", hint: "ClinicalTrials.gov, EU CTIS and other registries", home: "research", collection: "Clinical trials" },
  { kind: "approval", label: "Drug approval", hint: "Drugs@FDA and EMA records", home: "research", collection: "Drug approvals" },
  { kind: "patent", label: "Patent", hint: "Granted patent or application", home: "research", collection: "Patents" },
  { kind: "grant", label: "Grant", hint: "Funded award or funding opportunity", home: "research", collection: "Grants" },
  { kind: "dataset", label: "Data set", hint: "GEO, Zenodo, Synapse and other data", home: "research", collection: "Data sets" },
  { kind: "geneset", label: "Gene set", hint: "PAGER, MSigDB and other gene sets", home: "research", collection: "Gene sets" },
  { kind: "ontology_term", label: "Ontology term", hint: "GO, MONDO, HPO, MeSH and other terms", home: "research", collection: "Ontology terms" },
  { kind: "webpage", label: "Web page", hint: "Anything else", home: "research", collection: "Web pages" },
  { kind: "drug", label: "Drug", hint: "DrugBank, DailyMed and other drug records", home: "drugs", collection: null },
  { kind: "compound", label: "Compound", hint: "ChEMBL, PubChem, ChEBI and other chemical records", home: "drugs", collection: null },
  { kind: "target", label: "Target", hint: "Gene, protein or pathway", home: "targets", collection: null },
  { kind: "expert", label: "Expert", hint: "Researcher or clinician", home: "people", collection: null },
  { kind: "organization", label: "Organization", hint: "University, institute, company or funder", home: "people", collection: "Organizations" },
  { kind: "talk", label: "Talk, video or podcast", hint: "Seminar recording, webinar or episode", home: "people", collection: "Talks" },
  { kind: "event", label: "Event", hint: "Conference, workshop or meeting", home: "people", collection: "Events" },
  { kind: "vendor", label: "Vendor", hint: "Supplier, CRO or service, and their products", home: "suppliers", collection: "Vendors" },
  { kind: "instrument", label: "Instrument", hint: "Lab instrument or platform", home: "suppliers", collection: "Instruments" },
  { kind: "project", label: "Project", hint: "Research project or challenge", home: "projects", collection: null },
  { kind: "skill", label: "AI skill", hint: "Instructions an AI agent follows (SKILL.md)", home: "tools", collection: null },
  { kind: "tool", label: "Tool or workflow", hint: "Software, pipelines and models", home: "tools", collection: null },
]);

/** @type {ReadonlyMap<string, ItemType>} */
export const BY_KIND = new Map(TYPES.map((t) => [t.kind, t]));

/**
 * Other words for the same kinds.
 * @type {Readonly<Record<string, string>>}
 */
const SAME_KIND = Object.freeze({ clinical_trial: "trial", publication: "paper", agent_skill: "skill", workflow: "tool", person: "expert", podcast: "talk", episode: "talk", seminar: "talk", link: "webpage" });

/** The Clipper's word for a kind. @param {string} kind */
export const canonicalKind = (kind) => SAME_KIND[kind] ?? kind;

/** @param {string} kind */
export const labelOf = (kind) => {
  const t = BY_KIND.get(canonicalKind(kind));
  if (t) return t.label;
  const words = String(kind ?? "").replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
};

/** The place outside every folder. */
export const NO_FOLDER = "Your library";

/** @param {string} kind */
export const isKind = (kind) => BY_KIND.has(kind);

/** Where a type goes, in words: "Research › Papers". @param {string} kind */
export const homePath = (kind) => {
  const t = BY_KIND.get(canonicalKind(kind));
  return t ? [HOMES[t.home].folder, t.collection].filter(Boolean).join(" › ") : NO_FOLDER;
};

/** The types under the folder they go in, in order, for menus. */
export const TYPE_GROUPS = Object.freeze(
  Object.entries(HOMES).map(([slug, h]) => ({ slug, name: h.folder, types: TYPES.filter((t) => t.home === slug) })),
);

// What an item may hold. The library is kept as a list of changes (queue.js) that a server could take one day:
// sizes and shapes are fixed here, so what's saved now would still fit then.
export const LIMITS = Object.freeze({
  REF_RE: /^[a-z][a-z0-9_-]{0,30}:[^\s\p{Cc}]{1,300}$/u,
  KIND_RE: /^[a-z][a-z0-9_]{0,30}$/,
  KEY_RE: /^[A-Za-z0-9._:@/=+-]{1,200}$/,
  TITLE_MAX: 500,
  NAME_MAX: 120,
  TEXT_MAX: 2000,
  URL_MAX: 2000,
  DATA_MAX: 16_384,
});
