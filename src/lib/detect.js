// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// What a web page is, and how to name it so the same thing is in a folder once wherever it was
// saved from. Pure functions: they read the address and the page's own metadata (citation_*,
// Dublin Core, Open Graph, schema.org JSON-LD), never the network.
//
// A ref is "<source>:<id>". Sources are the registries' own short names (pubmed, doi, clinicaltrials,
// grants_gov, geo, chembl, pager, …). A page with no identifier is "link:<hash of its normalized address>",
// and a quote from a page is "quote:<hash>".

import { OWN } from "./edition.js";
import { LIMITS } from "./types.js";
import { skillAt } from "./skills.js";

/**
 * @typedef {object} PageMeta What extract.js read from the page (all optional).
 * @property {Record<string, string[]>} [meta]   meta name/property (lower case) → values, in order
 * @property {JsonLd[]} [jsonld]                  schema.org objects found on the page
 * @property {string} [canonical]
 * @property {string} [title]                     document.title
 * @property {string} [h1]
 * @property {string} [heading]                   the record's own title, on registries whose title and h1 are the site's
 * @property {string} [lang]
 *
 * @typedef {object} JsonLd
 * @property {string[]} types
 * @property {string} [name]
 * @property {string} [description]
 * @property {string[]} [identifiers]
 * @property {string[]} [sameAs]
 * @property {string[]} [authors]
 * @property {string} [datePublished]
 * @property {string} [url]
 * @property {string} [image]
 * @property {string} [publisher]
 * @property {string} [duration]
 * @property {Record<string, number>} [stats]
 * @property {string} [start]   an event's, as the page writes them
 * @property {string} [end]
 * @property {string} [place]
 * @property {import("./event.js").EventParts} [event]
 *
 * @typedef {Record<string, string>} Ids  identifier name → value (doi, pmid, nct, uniprot, …)
 *
 * @typedef {object} Detection
 * @property {string} kind        the type to suggest (types.js)
 * @property {string} reason      why, for the popup's hint
 * @property {Ids} ids            every identifier found
 * @property {string} title
 * @property {string | null} summary
 * @property {string[]} authors
 * @property {string | null} journal
 * @property {string | null} published
 * @property {string} site        host name without www.
 */

// ---------------------------------------------------------------------------
// Identifiers
// ---------------------------------------------------------------------------

const DOI_RE = /\b(10\.\d{4,9}\/[^\s"'<>]+)/i;
const NCT_RE = /\b(NCT\d{8})\b/i;
const CTIS_RE = /\b(20\d{2}-5\d{5}-\d{2}-\d{2})\b/;
const EUDRACT_RE = /\b((?:19|20)\d{2}-\d{6}-\d{2})\b/;
const ISRCTN_RE = /\b(ISRCTN\d{8})\b/i;
const ACTRN_RE = /\b(ACTRN\d{14})\b/i;
const CHICTR_RE = /\b(ChiCTR[-\w]{6,20})\b/;
const DRKS_RE = /\b(DRKS\d{8})\b/i;
const JRCT_RE = /\b(jRCT[a-z]?\d{6,10})\b/i;
const ORCID_RE = /\b(\d{4}-\d{4}-\d{4}-\d{3}[\dX])\b/;
const UNIPROT_RE = /^([OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/;
const ENSG_RE = /\b(ENS[A-Z]*G\d{11})\b/;
const DRUGBANK_RE = /\b(DB\d{5})\b/;
const CHEMBL_RE = /\b(CHEMBL\d{1,10})\b/i;
const PATENT_RE = /^([A-Z]{2}\d{4,13}[A-Z]\d?)$/;
const GEO_RE = /\b(G(?:SE|DS|SM|PL)\d{1,9})\b/;
const BIOPROJECT_RE = /\b(PRJ[EDN][A-Z]\d{1,9})\b/;
const SRA_RE = /\b([SED]R[PRXS]\d{5,10})\b/;
const BIOSTUDIES_RE = /\b(E-[A-Z]{4}-\d{1,8}|S-[A-Z]{2,6}\d{1,10})\b/;
const PRIDE_RE = /\b(PXD\d{6})\b/;
const SYNAPSE_RE = /\b(syn\d{3,12})\b/;
const DBGAP_RE = /\b(phs\d{6}(?:\.v\d+(?:\.p\d+)?)?)\b/;
const EGA_RE = /\b(EGA[SD]\d{11})\b/;
const MTBLS_RE = /\b(MTBLS\d{1,7})\b/;
const MWB_RE = /\b(ST\d{6})\b/;
/** DOIs that preprint servers give (bioRxiv and medRxiv's old and new prefixes, ChemRxiv, Research Square, SSRN, …). */
const PREPRINT_DOI_RE = /^10\.(?:1101\/(?:\d{4}\.\d{2}\.\d{2}\.\d+|\d{6})(?:$|v)|64898\/|26434\/|21203\/|2139\/ssrn|20944\/preprints|48550\/arxiv|31219\/|31234\/|31235\/|22541\/|36227\/)/i;

/** Ontology prefixes the Clipper recognises in an address or IRI (lower-cased as the ref's source). */
const ONTOLOGIES = new Set([
  "GO", "MONDO", "HP", "DOID", "EFO", "CHEBI", "UBERON", "CL", "SO", "NCIT", "OMIM", "ORPHA", "ORDO",
  "PR", "PATO", "OBI", "MP", "ZFA", "FMA", "CLO", "BAO", "NCBITAXON", "ENVO", "ECO", "MAXO", "OGMS",
  "IAO", "RO", "BFO", "DRON", "OAE", "VO", "SYMP", "TRANS", "UO", "PW", "CHMO", "MI", "MS", "XCO",
]);

/** Leading or trailing things that are never part of a DOI. */
function cleanDoi(raw) {
  let d = raw;
  try {
    d = decodeURIComponent(d);
  } catch {
    /* keep it as it was */
  }
  d = d.replace(/[?#].*$/, "");
  // Journal pages add a view after the DOI: /full, /abstract, /pdf, .full.pdf, bioRxiv's v2.
  d = d.replace(/\/(full|abstract|pdf|epdf|html|fulltext|references|figures|suppl[a-z_]*|meta|info)(\/.*)?$/i, "");
  d = d.replace(/(\.full|\.abstract|\.pdf|\.full\.pdf|\.supplementary-material)$/i, "");
  if (/^10\.(1101|64898)\//.test(d)) d = d.replace(/v\d+(\.full)?$/i, "");
  d = d.replace(/[.,;:)\]}>'"]+$/, "");
  return d.toLowerCase();
}

/**
 * Every identifier found in the address, the page's metadata and its JSON-LD. Values are kept in
 * the registry's usual form (DOIs lower case, accessions upper case).
 * @param {URL} u
 * @param {PageMeta} page
 * @returns {Ids}
 */
export function collectIds(u, page = {}) {
  /** @type {Ids} */
  const ids = {};
  const set = (k, v) => {
    if (v && !ids[k]) ids[k] = v;
  };
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  const path = safeDecode(u.pathname);
  const q = (k) => u.searchParams.get(k) ?? "";
  const m = page.meta ?? {};
  const first = (...keys) => {
    for (const k of keys) for (const v of m[k] ?? []) if (v && v.trim()) return v.trim();
    return "";
  };

  if (OWN?.at(host)) return OWN.ids(host, path, cleanDoi);

  // --- Papers -------------------------------------------------------------
  const metaDoi = first("citation_doi", "dc.identifier", "dc.identifier.doi", "prism.doi", "bepress_citation_doi", "eprints.id_number");
  const doiFrom = (s) => {
    const x = DOI_RE.exec(s);
    return x ? cleanDoi(x[1]) : "";
  };
  set("doi", doiFrom(metaDoi));
  if (host === "doi.org" || host === "dx.doi.org") set("doi", cleanDoi(path.replace(/^\//, "")));
  set("doi", doiFrom(path.replace(/\/(doi|content)\/(full|abs|abstract|epdf|pdf|epub)\//i, "/$1/")));
  for (const j of page.jsonld ?? []) for (const idv of [...(j.identifiers ?? []), ...(j.sameAs ?? [])]) set("doi", doiFrom(idv));

  const metaPmid = first("citation_pmid", "dc.identifier.pmid");
  if (/^\d{1,9}$/.test(metaPmid)) set("pmid", metaPmid);
  let x;
  if (host === "pubmed.ncbi.nlm.nih.gov" && (x = /^\/(\d{1,9})\/?$/.exec(path))) set("pmid", x[1]);
  if (host === "ncbi.nlm.nih.gov" && (x = /^\/pubmed\/(\d{1,9})/.exec(path))) set("pmid", x[1]);
  if (host === "europepmc.org" && (x = /\/(?:article|abstract)\/MED\/(\d{1,9})/i.exec(path))) set("pmid", x[1]);
  if ((x = /\/(?:pmc\/)?articles\/(PMC\d{3,9})/i.exec(path)) && /ncbi\.nlm\.nih\.gov$|europepmc\.org$/.test(host)) set("pmcid", x[1].toUpperCase());
  if (host === "europepmc.org" && (x = /\/(?:article|abstract)\/PMC\/(PMC\d{3,9})/i.exec(path))) set("pmcid", x[1].toUpperCase());
  if (/(^|\.)arxiv\.org$/.test(host) && (x = /^\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?/i.exec(path))) set("arxiv", x[1]);
  const metaArxiv = first("citation_arxiv_id");
  if (metaArxiv) set("arxiv", metaArxiv.replace(/v\d+$/, ""));
  // Every arXiv paper has a DOI of its own.
  if (ids.arxiv && /^\d{4}\.\d{4,5}$/.test(ids.arxiv)) set("doi", `10.48550/arxiv.${ids.arxiv}`);
  if (host === "europepmc.org" && (x = /\/(?:article|abstract)\/PPR\/(PPR\d{1,12})/i.exec(path))) set("europepmc", x[1].toUpperCase());
  // A DOI that a journal's address holds in its own way (a link or a PDF has no metadata to read).
  if (host === "nature.com" && (x = /^\/articles\/([sd]\d{5}-\d{3}-\d{4,5}-[\dx]|[a-z]{4,}\d{3,6})(?:\.pdf|\/|$)/i.exec(path))) set("doi", `10.1038/${x[1].toLowerCase()}`);
  if (host === "journals.plos.org") set("doi", doiFrom(q("id")));
  if (host === "elifesciences.org" && (x = /^\/articles\/(\d{5,6})/.exec(path))) set("doi", `10.7554/elife.${x[1]}`);
  // bioRxiv's older PDF addresses. Its DOIs began with 10.1101 until December 2025.
  if (/^(bio|med)rxiv\.org$/.test(host) && (x = /\/early\/.*\/((\d{4}\.\d{2})\.\d{2}\.\d+)/.exec(path)) && x[2] < "2025.12") set("doi", `10.1101/${x[1]}`);
  if (host === "openreview.net" && /^\/(forum|pdf)$/.test(path) && /^[\w-]{6,20}$/.test(q("id"))) set("openreview", q("id"));
  if (host === "semanticscholar.org" && (x = /^\/paper\/(?:[^/]+\/)?([0-9a-f]{40})/.exec(path))) set("semanticscholar", x[1]);
  if (host === "openalex.org" && (x = /^\/(?:works\/)?(W\d{1,12})$/i.exec(path))) set("openalex", x[1].toUpperCase());

  // --- Grants ---------------------------------------------------------------
  if (/(^|\.)grants\.gov$/.test(host)) {
    if ((x = /\/search-results-detail\/(\d{1,9})/.exec(path))) set("grants_gov", x[1]);
    else if (/^\d{1,9}$/.test(q("oppId"))) set("grants_gov", q("oppId"));
    else if ((x = /^\/opportunity\/([\w-]{1,40})/.exec(path))) set(/^\d+$/.test(x[1]) ? "grants_gov" : "simpler_grants", x[1]);
  }
  if (host === "reporter.nih.gov" && (x = /\/project-details\/(\d{5,9})/.exec(path))) set("nih_appl", x[1]);
  if (host === "grants.nih.gov" && (x = /\/((?:PAR?|PAS|RFA|NOT|OTA?)-[A-Z0-9]{2}-(?:[A-Z0-9]{2,3}-)?\d{2,3})\b/i.exec(path))) set("nih_notice", x[1].toUpperCase());
  if (/(^|\.)nsf\.gov$/.test(host) && /award/i.test(path)) {
    const a = q("AWD_ID") || (/(\d{7})/.exec(path + u.search) ?? [])[1] || "";
    if (/^\d{7}$/.test(a)) set("nsf", a);
  }
  if (host === "cordis.europa.eu" && (x = /\/project\/(?:id|rcn)\/(\d{4,12})/.exec(path))) set("cordis", x[1]);
  if (host === "gtr.ukri.org") {
    const g = q("ref") || q("projectRef");
    if (/^[\w/.-]{4,40}$/.test(g)) set("ukri", g);
  }

  // --- Clinical trials ----------------------------------------------------
  const trialText = `${path} ${u.search} ${first("citation_title", "og:title")}`;
  if ((x = NCT_RE.exec(trialText))) set("nct", x[1].toUpperCase());
  if (/clinicaltrials\.gov$/.test(host) && (x = NCT_RE.exec(path + u.search))) set("nct", x[1].toUpperCase());
  if (/euclinicaltrials\.eu$/.test(host) && (x = CTIS_RE.exec(path + u.search))) set("euct", x[1]);
  if (/clinicaltrialsregister\.eu$/.test(host) && (x = EUDRACT_RE.exec(path + u.search))) set("eudract", x[1]);
  if ((x = ISRCTN_RE.exec(trialText))) set("isrctn", x[1].toUpperCase());
  if ((x = ACTRN_RE.exec(trialText))) set("actrn", x[1].toUpperCase());
  if ((x = CHICTR_RE.exec(trialText))) set("chictr", x[1]);
  if ((x = DRKS_RE.exec(trialText))) set("drks", x[1].toUpperCase());
  if ((x = JRCT_RE.exec(trialText))) set("jrct", x[1]);
  if (host === "trialsearch.who.int") {
    const t = q("TrialID") || q("trialid");
    if (t && !ids.nct) set("ictrp", t.trim());
  }

  // --- Patents ------------------------------------------------------------
  if (host === "patents.google.com" && (x = /^\/patent\/([A-Z]{2}\d{4,13}[A-Z]\d?)/i.exec(path))) set("patent", x[1].toUpperCase());
  if (/espacenet\.com$/.test(host)) {
    const pn = /(?:pn%3D|pn=|publication\/)([A-Z]{2}\d{4,13}[A-Z]\d?)/i.exec(u.href);
    if (pn) set("patent", pn[1].toUpperCase());
  }
  if (host === "patentscope.wipo.int") {
    const d = q("docId") || q("docid");
    if (PATENT_RE.test(d.toUpperCase()) || /^WO\d{10}$/i.test(d)) set("patent", d.toUpperCase());
  }
  if (host === "ppubs.uspto.gov" && (x = /\b(\d{7,8})\.pn\./i.exec(q("q")))) set("patent", `US${x[1]}`);
  // US patents by number alone, without the kind code.
  if (host === "patents.justia.com" && (x = /^\/patent\/(\d{7,8})/.exec(path))) set("patent", `US${x[1]}`);
  if (host === "freepatentsonline.com" && (x = /^\/(\d{7,8})(?:\.html|\.pdf)?$/.exec(path))) set("patent", `US${x[1]}`);
  if (/(^|\.)lens\.org$/.test(host) && (x = /\/lens\/patent\/([\w-]{6,40})/.exec(path))) set("lens", x[1]);
  const metaPatent = first("citation_patent_number", "dc.identifier.patent");
  if (metaPatent && PATENT_RE.test(metaPatent.replace(/[\s,-]/g, "").toUpperCase())) set("patent", metaPatent.replace(/[\s,-]/g, "").toUpperCase());

  // --- Drugs --------------------------------------------------------------
  if (/drugbank\.(com|ca)$/.test(host) && (x = DRUGBANK_RE.exec(path))) set("drugbank", x[1]);
  if (/ebi\.ac\.uk$/.test(host) && /\/chembl\//i.test(path) && (x = CHEMBL_RE.exec(path + u.search + u.hash))) {
    set("chembl", x[1].toUpperCase());
    set("chembl_kind", /target/i.test(path + u.hash) ? "target" : "compound");
  }
  if (host === "pubchem.ncbi.nlm.nih.gov" && (x = /^\/compound\/(\d{1,12})/.exec(path))) set("pubchem", x[1]);
  if (host === "pubchem.ncbi.nlm.nih.gov" && (x = /^\/(?:bioassay|assay)\/(\d{1,12})/.exec(path))) set("pubchem_aid", x[1]);
  if (/(^|\.)(kegg|genome)\.jp$/.test(host) && (x = /\b(?:dr:)?(D\d{5})\b/.exec(path + u.search))) set("kegg_drug", x[1]);
  if (/guidetopharmacology\.org$/.test(host)) {
    const l = q("ligandId");
    const t = q("targetId") || q("objectId");
    if (/^\d+$/.test(l)) set("gtopdb_ligand", l);
    if (/^\d+$/.test(t)) set("gtopdb_target", t);
  }
  if (host === "dailymed.nlm.nih.gov") {
    const s = q("setid");
    if (/^[0-9a-f-]{36}$/i.test(s)) set("dailymed", s.toLowerCase());
  }
  if (/ebi\.ac\.uk$/.test(host) && /\/chebi\//i.test(path)) {
    const c = /CHEBI[:_](\d+)/i.exec(path + u.search);
    if (c) set("chebi", c[1]);
  }

  if (/opentargets\.org$/.test(host) && (x = /\/(?:drug|molecule)\/(CHEMBL\d{1,10})/i.exec(path))) {
    set("chembl", x[1].toUpperCase());
    set("chembl_kind", "compound");
  }
  // Drugs@FDA: the application (NDA or BLA) number.
  if (/accessdata\.fda\.gov$/.test(host) && /^\/scripts\/cder\/(daf|drugsatfda)/i.test(path)) {
    const a = q("ApplNo") || q("applno") || q("Appl_No");
    if (/^\d{4,7}$/.test(a)) set("fda_appl", a.replace(/^0+/, ""));
  }

  // --- Targets ------------------------------------------------------------
  if (host === "uniprot.org" || host === "rest.uniprot.org") {
    const seg = /^\/(?:uniprotkb|uniprot)\/([A-Z0-9]{6,10})/i.exec(path);
    if (seg && UNIPROT_RE.test(seg[1].toUpperCase())) set("uniprot", seg[1].toUpperCase());
  }
  if (host === "alphafold.ebi.ac.uk" && (x = /\/entry\/(?:AF-)?([A-Z0-9]{6,10})/i.exec(path)) && UNIPROT_RE.test(x[1].toUpperCase())) set("uniprot", x[1].toUpperCase());
  if (host === "pharos.nih.gov" && (x = /^\/targets\/([A-Z0-9-]{1,30})$/i.exec(path))) set(UNIPROT_RE.test(x[1].toUpperCase()) ? "uniprot" : "genecards", x[1].toUpperCase());
  if (/wikipathways\.org$/.test(host) && (x = /\b(WP\d{1,6})\b/.exec(path + u.search))) set("wikipathways", x[1]);
  if ((x = ENSG_RE.exec(path + u.search)) && /ensembl\.org$|opentargets\.org$|proteinatlas\.org$|gtexportal\.org$|^cfde\.cloud$/.test(host)) set("ensembl", x[1]);
  if (host === "ncbi.nlm.nih.gov" && (x = /^\/gene\/(\d{1,12})/.exec(path))) set("ncbigene", x[1]);
  if (host === "genecards.org") {
    const g = q("gene");
    if (/^[A-Za-z0-9-]{1,30}$/.test(g)) set("genecards", g.toUpperCase());
  }
  if (/genenames\.org$/.test(host) && (x = /HGNC[:_](\d{1,6})/i.exec(path + u.hash + u.search))) set("hgnc", x[1]);
  if (/rcsb\.org$|ebi\.ac\.uk$|pdbj\.org$/.test(host) && (x = /\/(?:structure|entry|pdbe\/entry\/pdb|mine)\/([0-9][A-Za-z0-9]{3})\b/i.exec(path))) set("pdb", x[1].toUpperCase());
  if (/reactome\.org$/.test(host) && (x = /\b(R-[A-Z]{3}-\d{3,10})\b/.exec(path + u.search))) set("reactome", x[1]);
  if (/(^|\.)(kegg|genome)\.jp$/.test(host) && (x = /\b(?:path:)?([a-z]{3,4}\d{5})\b/.exec(path + u.search)) && !ids.kegg_drug) set("kegg_pathway", x[1]);

  // --- Gene sets ------------------------------------------------------------
  if (/gsea-msigdb\.org$|broadinstitute\.org$/.test(host) && (x = /\/(?:geneset|cards)\/([A-Z0-9][A-Z0-9_]{2,150})(?:\.html)?$/i.exec(path))) set("msigdb", x[1].toUpperCase());
  if (/informatics\.uab\.edu$/.test(host) && /pager/i.test(path) && (x = /\/geneset\/view\/([A-Za-z0-9_-]{3,40})/.exec(path))) set("pager", x[1]);

  // --- Ontology terms ----------------------------------------------------
  const curie = findCurie(u);
  if (curie) set("curie", curie);
  if (/nlm\.nih\.gov$/.test(host) && /mesh/i.test(host + path)) {
    const ui = q("ui") || (/\/record\/ui\/(D\d{6,9})/.exec(path) ?? [])[1] || "";
    if (/^[DCQ]\d{6,9}$/.test(ui)) set("mesh", ui);
  }
  if (/nci\.nih\.gov$/.test(host)) {
    const c = q("code");
    if (/^C\d{1,8}$/.test(c)) set("ncit", c);
  }

  // --- Experts ------------------------------------------------------------
  if (host === "orcid.org" && (x = ORCID_RE.exec(path))) set("orcid", x[1]);
  if (host === "scholar.google.com" && path.startsWith("/citations")) {
    const user = q("user");
    if (/^[\w-]{6,20}$/.test(user)) set("gscholar", user);
  }

  if (host === "semanticscholar.org" && (x = /^\/author\/(?:[^/]+\/)?(\d{3,12})/.exec(path))) set("semanticscholar_author", x[1]);
  if (/scopus\.com$/.test(host) && /^\d{8,12}$/.test(q("authorId") || q("authorID"))) set("scopus_author", q("authorId") || q("authorID"));
  if (host === "ror.org" && (x = /^\/(0[a-z0-9]{8})$/.exec(path))) set("ror", x[1]);

  // --- Talks and videos -------------------------------------------------------
  const yt = host === "youtu.be" ? path.slice(1) : /(^|\.)youtube\.com$/.test(host) ? q("v") || (/^\/(?:live|shorts|embed)\/([\w-]{11})/.exec(path) ?? [])[1] || "" : "";
  if (/^[\w-]{11}$/.test(yt)) set("youtube", yt);
  if (host === "vimeo.com" && (x = /^\/(\d{6,12})/.exec(path))) set("vimeo", x[1]);

  // --- Projects ---------------------------------------------------------------
  if (host === "osf.io" && (x = /^\/(?:preprints\/(?:[a-z]+\/)?)?([a-z0-9]{5})(?:_v\d+)?(?:\/|$)/.exec(path))) set("osf", x[1]);
  if (host === "kaggle.com" && (x = /^\/(?:competitions|c)\/([\w-]+)/.exec(path))) set("kaggle_competition", x[1].toLowerCase());

  // --- Data sets ------------------------------------------------------------
  if (/ncbi\.nlm\.nih\.gov$/.test(host)) {
    if ((x = GEO_RE.exec(q("acc") + " " + path))) set("geo", x[1]);
    if ((x = BIOPROJECT_RE.exec(path + u.search))) set("bioproject", x[1]);
    if ((x = SRA_RE.exec(path + u.search))) set("sra", x[1]);
    if ((x = DBGAP_RE.exec(path + u.search))) set("dbgap", x[1]);
  }
  if (/ebi\.ac\.uk$/.test(host)) {
    if ((x = BIOSTUDIES_RE.exec(path))) set("biostudies", x[1]);
    if ((x = PRIDE_RE.exec(path + u.search))) set("pride", x[1]);
    if ((x = EGA_RE.exec(path))) set("ega", x[1]);
    if ((x = MTBLS_RE.exec(path))) set("metabolights", x[1]);
    if ((x = BIOPROJECT_RE.exec(path))) set("bioproject", x[1]);
  }
  if (host === "metabolomicsworkbench.org" && (x = MWB_RE.exec(u.search + path))) set("mwb", x[1]);
  if (/zenodo\.org$/.test(host) && (x = /^\/(?:records?)\/(\d{3,12})/.exec(path))) set("zenodo", x[1]);
  if (/figshare\.com$/.test(host) && (x = /\/articles\/(?:[a-z_]+\/)?[^/]+\/(\d{4,12})/.exec(path))) set("figshare", x[1]);
  if (/synapse\.org$/.test(host) && (x = SYNAPSE_RE.exec(u.href))) set("synapse", x[1]);
  if (host === "kaggle.com" && (x = /^\/datasets\/([\w.-]+\/[\w.-]+)/.exec(path))) set("kaggle", x[1].toLowerCase());
  if (host === "huggingface.co") {
    if ((x = /^\/datasets\/([\w.-]+\/[\w.-]+)/.exec(path))) set("huggingface_dataset", x[1]);
    else if ((x = /^\/spaces\/([\w.-]+\/[\w.-]+)/.exec(path))) set("huggingface_space", x[1]);
    else if ((x = /^\/([\w.-]+\/[\w.-]+)\/?$/.exec(path)) && !/^(docs|blog|models|papers|learn|tasks|pricing|join|login|settings|organizations)\//.test(x[1])) set("huggingface", x[1]);
  }
  if (/openneuro\.org$/.test(host) && (x = /\/datasets\/(ds\d{6})/.exec(path))) set("openneuro", x[1]);
  if (/physionet\.org$/.test(host) && (x = /^\/content\/([\w-]+)/.exec(path))) set("physionet", x[1]);
  if (/cellxgene\.cziscience\.com$/.test(host) && (x = /\/collections\/([0-9a-f-]{36})/.exec(path))) set("cellxgene", x[1]);
  if (/cancer\.gov$/.test(host) && /portal\.gdc/.test(host) && (x = /\/projects\/([A-Z0-9-]{3,40})/.exec(path))) set("gdc", x[1]);
  if (/data\.mendeley\.com$/.test(host) && (x = /\/datasets\/([a-z0-9]{6,20})/.exec(path))) set("mendeley_data", x[1]);
  if (/immport\.org$/.test(host) && (x = /\b(SDY\d{1,6})\b/.exec(path + u.search))) set("immport", x[1]);

  // --- Skills, tools and workflows ------------------------------------------
  const skill = skillAt(u.href);
  if (skill) set("agent_skill", skill.id);
  if (host === "github.com" && (x = /^\/([\w.-]+)\/([\w.-]+)(?:\/|$)/.exec(path))) {
    const owner = x[1];
    if (!/^(orgs|settings|marketplace|topics|collections|features|sponsors|login|about|pricing|explore|search|notifications|issues|pulls|apps|users|enterprise|security|customer-stories)$/i.test(owner)) {
      set("github", `${owner}/${x[2].replace(/\.git$/, "")}`.toLowerCase());
    }
  }
  if (host === "gitlab.com" && (x = /^\/([\w.-]+(?:\/[\w.-]+)+?)(?:\/-\/|\/?$)/.exec(path))) set("gitlab", x[1].toLowerCase());
  if (host === "bio.tools" && (x = /^\/([\w.-]+)\/?$/.exec(path)) && !/^(t|about|api|login|signup|register)$/.test(x[1])) set("biotools", x[1].toLowerCase());
  if (host === "workflowhub.eu" && (x = /^\/workflows\/(\d{1,8})/.exec(path))) set("workflowhub", x[1]);
  if (host === "nf-co.re" && (x = /^\/([a-z0-9-]+)(?:\/|$)/.exec(path)) && !/^(pipelines|modules|subworkflows|docs|about|events|blog|join|tools|stats|publications|code_of_conduct|developers|usage|advisories)$/.test(x[1])) set("nfcore", x[1]);
  if (host === "dockstore.org" && (x = /^\/(?:workflows|tools)\/(.+)$/.exec(path))) set("dockstore", x[1].slice(0, 200));
  if (host === "bioconductor.org" && (x = /\/packages\/(?:[\w.]+\/)?(?:bioc\/|data\/\w+\/)?(?:html\/)?([A-Za-z][\w.]+?)(?:\.html)?\/?$/.exec(path))) set("bioconductor", x[1]);
  if (/cran\.r-project\.org$/.test(host)) {
    const p = /\/web\/packages\/([A-Za-z][\w.]*)/.exec(path)?.[1] || q("package");
    if (p) set("cran", p);
  }
  if (host === "pypi.org" && (x = /^\/project\/([\w.-]+)/.exec(path))) set("pypi", x[1].toLowerCase());
  if (host === "anaconda.org" && (x = /^\/bioconda\/([\w.-]+)/.exec(path))) set("bioconda", x[1].toLowerCase());
  if (host === "protocols.io" && (x = /^\/view\/([\w-]+)/.exec(path))) set("protocolsio", x[1].toLowerCase());

  return ids;
}

/** An ontology term's CURIE from an address: obo PURLs, OLS, BioPortal, Ontobee, AmiGO, QuickGO, HPO, Monarch, identifiers.org. */
function findCurie(u) {
  const candidates = [];
  const href = safeDecode(safeDecode(u.href));
  // An IRI inside the address (OLS double-encodes it; BioPortal and Ontobee put it in a parameter).
  for (const k of ["iri", "conceptid", "p", "id", "term", "obo_id"]) {
    const v = u.searchParams.get(k);
    if (v) candidates.push(safeDecode(v));
  }
  candidates.push(href);
  for (const c of candidates) {
    const re = /(?:^|[/#=?:])([A-Za-z][A-Za-z0-9]{1,15})[_:](\d{3,10}|[A-Z]?\d{3,10})(?=$|[/?#&"'\s])/g;
    let m;
    while ((m = re.exec(c))) {
      const prefix = m[1].toUpperCase();
      if (ONTOLOGIES.has(prefix)) return `${prefix}:${m[2]}`;
    }
  }
  return "";
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// ---------------------------------------------------------------------------
// The kind of thing
// ---------------------------------------------------------------------------

const VENDORS = [
  "sigmaaldrich.com", "thermofisher.com", "fishersci.com", "abcam.com", "selleckchem.com", "medchemexpress.com",
  "caymanchem.com", "tocris.com", "enamine.net", "molport.com", "addgene.org", "atcc.org", "criver.com",
  "wuxiapptec.com", "eurofins.com", "eurofinsdiscovery.com", "genscript.com", "idtdna.com", "neb.com", "qiagen.com",
  "promega.com", "bio-rad.com", "lonza.com", "corning.com", "cellsignal.com", "rndsystems.com", "biolegend.com",
  "bio-techne.com", "takarabio.com", "jax.org", "envigo.com", "inotiv.com", "evotec.com", "charlesriver.com",
  "chemspace.com", "chem-space.com", "mcule.com", "vwr.com", "avantorsciences.com", "biocompare.com", "scbt.com", "novusbio.com",
  "proteintech.com", "ptglab.com", "sinobiological.com", "acrobiosystems.com", "horizondiscovery.com", "synthego.com",
  "twistbioscience.com", "azenta.com", "genewiz.com", "pharmaron.com", "syngeneintl.com", "reactionbiology.com",
  "discoverx.com", "eurofinsus.com", "crownbio.com", "championsoncology.com", "labcorp.com", "iqvia.com",
  "ppd.com", "parexel.com", "icon.com", "iconplc.com", "medpace.com", "syneoshealth.com", "fortrea.com",
  "abclonal.com", "invivogen.com", "stemcell.com", "targetmol.com", "apexbt.com", "ambeed.com", "combi-blocks.com",
  "chembridge.com", "asinex.com", "otavachemicals.com", "lifechemicals.com", "tcichemicals.com", "bocsci.com",
  "creative-biolabs.com", "creativebiomart.net", "cusabio.com", "rockland.com", "bpsbioscience.com", "carnabio.com",
  "sygnaturediscovery.com", "domainex.co.uk", "aragen.com", "curiaglobal.com", "selvita.com", "axxam.com",
  "wuxibiologics.com", "samsungbiologics.com", "catalent.com", "patheon.com", "cambrex.com", "taconic.com",
];
const INSTRUMENT_MAKERS = [
  "agilent.com", "waters.com", "bruker.com", "sciex.com", "illumina.com", "nanoporetech.com", "pacb.com",
  "beckman.com", "mybeckman.com", "moleculardevices.com", "zeiss.com", "leica-microsystems.com", "microscope.healthcare.nikon.com",
  "evidentscientific.com", "olympus-lifescience.com", "10xgenomics.com", "cytekbio.com", "bdbiosciences.com", "bd.com",
  "standardbio.com", "fluidigm.com", "tecan.com", "hamiltoncompany.com", "eppendorf.com", "perkinelmer.com",
  "revvity.com", "shimadzu.com", "jeol.com", "malvernpanalytical.com", "cytivalifesciences.com", "sartorius.com",
  "bmglabtech.com", "biotek.com", "nanostring.com", "akoyabio.com", "miltenyibiotec.com", "spt-labtech.com",
  "formulatrix.com", "unchainedlabs.com", "berkeleylights.com", "lunaphore.com", "singular.com", "elementbiosciences.com",
  "ultimagenomics.com", "mgi-tech.com", "nanotempertech.com", "opentrons.com", "carterra-bio.com", "refeyn.com",
  "gatorbio.com", "yokogawa.com", "hitachi-hightech.com", "anton-paar.com", "oxinst.com", "horiba.com", "metrohm.com",
  "gilson.com", "sonybiotechnology.com",
];
const INSTRUMENT_WORDS = /\b(instruments?|systems?|sequencers?|microscop(e|y|es)|spectromet(er|ry)|cytomet(er|ry)|analy[sz]ers?|plate[- ]readers?|chromatograph|hplc|uhplc|lc-ms|mass[- ]spec|imagers?|robot(s|ics)?|liquid[- ]handl(er|ers|ing)|centrifuges?|thermal[- ]cyclers?|qpcr|pcr[- ]systems?)\b/i;
/** Words that name an instrument on a site that isn't known to make them ("system" alone doesn't). */
const INSTRUMENT_STRICT = /\b(sequencers?|microscopes?|spectromet(er|ers)|cytomet(er|ers)|plate[- ]readers?|chromatographs?|u?hplc systems?|imaging systems?|liquid[- ]handlers?|centrifuges?|thermal[- ]cyclers?|pcr[- ]systems?|bioreactors?|incubators?)\b/i;

/** Sites that publish news about research, drugs and biotech (a story there is a news article even without metadata). */
const NEWS_SITES = [
  "statnews.com", "fiercebiotech.com", "fiercepharma.com", "fiercehealthcare.com", "endpts.com", "endpoints.news", "biopharmadive.com", "genengnews.com",
  "biospace.com", "the-scientist.com", "eurekalert.org", "sciencedaily.com", "phys.org", "medicalxpress.com", "news-medical.net",
  "pharmaphorum.com", "drugdiscoverytrends.com", "drugdiscoverynews.com", "technologynetworks.com", "labiotech.eu", "bioworld.com", "pharmatimes.com",
  "pharmexec.com", "contractpharma.com", "outsourcing-pharma.com", "biopharma-reporter.com", "medcitynews.com", "medpagetoday.com", "healio.com", "onclive.com",
  "targetedonc.com", "cancernetwork.com", "ajmc.com", "pharmacytimes.com", "biotechniques.com", "clinicaltrialsarena.com",
  "pharmaceutical-technology.com", "prnewswire.com", "businesswire.com", "globenewswire.com", "reuters.com", "apnews.com", "bloomberg.com",
  "nytimes.com", "washingtonpost.com", "wsj.com", "ft.com", "bbc.com", "bbc.co.uk", "theguardian.com", "cnn.com", "cnbc.com", "npr.org",
  "forbes.com", "time.com", "wired.com", "technologyreview.com", "scientificamerican.com", "newscientist.com", "quantamagazine.org",
  "theconversation.com", "axios.com", "politico.com", "economist.com", "medium.com", "substack.com",
];

/** Names with a hyphen of their own, for undoing a library proxy's hyphens. */
const HYPHENATED = [...VENDORS, ...INSTRUMENT_MAKERS, ...NEWS_SITES, "gsea-msigdb.org", "eu-openscreen.eu"].filter((h) => h.includes("-"));
const PROXY_HOST = /^(?:(.+)\.)?((?:[a-z0-9-]+\.idm\.oclc\.org)|(?:[a-z0-9-]*(?:proxy|ezp)[a-z0-9-]*\.[a-z0-9.-]+\.[a-z]{2,}))$/;
const TLD = /\.(com|org|net|gov|edu|int|info|io|ai|eu|uk|de|ch|at|fr|nl|be|it|es|se|no|dk|fi|ie|pl|jp|cn|kr|in|sg|ca|au|nz|br|us|co|me|bio|health|science|tech|dev|app)$/;

/**
 * The page's own address when it was opened through a university library's proxy (EZproxy and the
 * like): "www-nature-com.example.idm.oclc.org/articles/x" is "www.nature.com/articles/x". The
 * proxied one opens only for that library's members, and would make one paper look like two.
 * @param {string} href @returns {string}
 */
export function publicUrl(href) {
  let u;
  try {
    u = new URL(href);
  } catch {
    return href;
  }
  const x = PROXY_HOST.exec(u.hostname.toLowerCase());
  if (!x) return href;
  if (!x[1]) {
    // A library's own link to a page: "…/login?url=https://doi.org/…".
    const to = /^\/login$/.test(u.pathname) ? u.searchParams.get("url") ?? u.searchParams.get("qurl") : null;
    return to && /^https?:\/\//i.test(to) ? to : href;
  }
  let host = x[1].includes(".") ? x[1] : x[1].replace(/-/g, ".");
  for (const h of HYPHENATED) {
    const dotted = h.replace(/-/g, ".");
    if (host === dotted || host.endsWith(`.${dotted}`)) host = host.slice(0, host.length - h.length) + h;
  }
  if (!TLD.test(host)) return href;
  return `https://${host}${u.pathname}${u.search}${u.hash}`;
}

const hostIs = (host, list) => list.some((d) => host === d || host.endsWith(`.${d}`));

/** schema.org types that describe the site around a page (or what a page is, for every page), not its subject. */
const AROUND = new Set(["website", "webpage", "webpageelement", "organization", "person", "imageobject", "breadcrumblist", "listitem", "searchaction", "sitenavigationelement", "wpheader", "wpfooter",
  "collectionpage", "itemlist", "corporation", "newsmediaorganization", "collegeoruniversity", "educationalorganization", "researchorganization", "medicalorganization", "governmentorganization", "ngo", "hospital", "localbusiness",
  "postaladdress", "offer", "aggregaterating", "review", "faqpage", "question", "answer", "readaction", "commentaction", "entrypoint", "thing"]);
const ORG_TYPES = new Set(["organization", "corporation", "collegeoruniversity", "educationalorganization", "researchorganization", "medicalorganization", "governmentorganization", "ngo", "hospital", "fundingagency", "library"]);

const typesOf = (j) => j.types.map((t) => t.toLowerCase().replace(/^.*[/#:]/, ""));
const words = (s) => new Set(oneLine(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2));
/** Whether two titles are of the same thing: most of the shorter one's words are in the longer. */
function alike(a, b) {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return false;
  const [small, big] = x.size <= y.size ? [x, y] : [y, x];
  let n = 0;
  for (const w of small) if (big.has(w)) n++;
  return n >= Math.ceil(small.size * 0.6);
}

const NOT_A_NAME = /\b(about|contact|research|researchers?|our|the|team|people|faculty|staff|department|division|cent(er|re)|lab(oratory)?|institute|university|school|college|program|home|welcome|directory|profiles?|leadership|members?|news|events?|publications?|overview|search|find|meet|board|alumni|careers?|jobs?|students?|group|services?|resources?)\b/i;
/** "Ada Lovelace, PhD", "Prof. Jan van der Berg": a person's name, as a profile page's heading has it. */
export function looksLikeName(s) {
  const t = oneLine(s).replace(/^(dr|prof|professor|mr|mrs|ms|sir|dame)\.?\s+/i, "").replace(/\s*(,|\||\(| - | – | — ).*$/, "");
  if (!t || t.length > 60 || /\d/.test(t) || NOT_A_NAME.test(t)) return false;
  const parts = t.split(" ");
  if (parts.length < 2 || parts.length > 6) return false;
  return parts.every((w) => /^(\p{Lu}[\p{L}'’.-]*|de|da|del|della|di|do|dos|van|von|der|den|la|le|bin|ibn|al|el|y|e|ter|ten)$/u.test(w));
}
const PROFILE_PATH = /\/(people|persons?|faculty|faculty-staff|staff|profiles?|our-team|team|researchers?|investigators?|principal-investigators|scientists?|directory|experts?|bio|bios|members?|physicians?|doctors?|providers?|find-a-doctor)(\/[^/]+){1,4}\/?$/;

/** Articles on publishers' sites whose address has no DOI in it. */
const ARTICLE_URL = new RegExp(
  [
    "(^|\\.)sciencedirect\\.com/science/article/",
    "(^|\\.)cell\\.com/.+/(fulltext|abstract|pdf)/",
    "(^|\\.)thelancet\\.com/.+/(fulltext|abstract|article|pii)",
    "(^|\\.)jamanetwork\\.com/journals/.+/(fullarticle|article-abstract)/",
    "(^|\\.)mdpi\\.com/\\d{4}-\\d{3}[\\dx]/\\d+/\\d+/\\d+",
    "(^|\\.)(academic\\.oup|aacrjournals|ashpublications|rupress|diabetesjournals|journals\\.asm)\\.(com|org)/.+/(article|article-abstract)/",
    "(^|\\.)bmj\\.com/content/\\d",
    "(^|\\.)ieeexplore\\.ieee\\.org/(abstract/)?document/\\d",
    "(^|\\.)researchgate\\.net/publication/\\d",
    "(^|\\.)journals\\.lww\\.com/.+/(fulltext|abstract)/",
    "(^|\\.)jstor\\.org/stable/",
    "(^|\\.)(proceedings|papers)\\.(neurips|nips)\\.cc/paper",
    "(^|\\.)proceedings\\.mlr\\.press/v\\d+/[^/]+",
  ].join("|"),
);

/** The Workbench's pages, and what each is here. @type {Readonly<Record<string, string>>} */
const CFDE_PAGES = Object.freeze({
  gene: "target", protein: "target", disease: "ontology_term", phenotype: "ontology_term", anatomy: "ontology_term",
  compound: "compound", metabolite: "compound", glycan: "compound", gene_set: "geneset", project: "dataset", collection: "dataset", file: "dataset",
});

/** Universities' own directories: scholars.example.edu/123-jane-doe, profiles.example.edu/… */
const PROFILE_HOST = /^(profiles?|scholars?|experts?|vivo|people|faculty|researchers?|pure|directory)\.[a-z0-9.-]+$/;

/**
 * The type to suggest for a page.
 * @param {URL} u
 * @param {PageMeta} page
 * @param {Ids} ids
 * @returns {{ kind: string, reason: string }}
 */
export function inferKind(u, page, ids) {
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  const path = u.pathname.toLowerCase();
  const m = page.meta ?? {};
  const has = (k) => (m[k] ?? []).some((v) => v && v.trim());
  const is = (kind, reason) => ({ kind, reason });
  // What the page says it is about: its schema.org types, without the site's own boilerplate (nearly
  // every news page also lists its publisher and its author, which don't make it an expert's page).
  const nodes = page.jsonld ?? [];
  const types = new Set(nodes.flatMap(typesOf).filter((t) => !AROUND.has(t)));
  const anyType = (...t) => t.some((x) => types.has(x));
  const heading = page.heading || page.h1 || "";
  const isHome = /^\/(index\.\w+|home|en|en-us|us|us\/en)?\/?$/.test(path);

  if (OWN?.at(host)) return OWN.kind(host, safeDecode(u.pathname), ids) ?? is("webpage", `${OWN.name} page`);

  // Registries first: their address says what the page is.
  if (ids.nct || ids.euct || ids.eudract || ids.isrctn || ids.actrn || ids.chictr || ids.drks || ids.jrct || ids.ictrp)
    if (/clinicaltrials\.gov$|clinicaltrialsregister\.eu$|euclinicaltrials\.eu$|isrctn\.com$|anzctr\.org\.au$|chictr\.org\.cn$|drks\.de$|trialsearch\.who\.int$|jrct\.(niph|mhlw)\.go\.jp$|ctri\.nic\.in$/.test(host))
      return is("trial", "Trial registry");
  if (ids.patent || ids.lens) return is("patent", ids.patent ? "Patent number" : "Patent record");
  if (ids.orcid) return is("expert", "ORCID profile");
  if (ids.gscholar) return is("expert", "Google Scholar profile");
  if (host === "openreview.net" && path === "/profile" && u.searchParams.get("id")) return is("expert", "Researcher profile");
  if (ids.semanticscholar_author || ids.scopus_author) return is("expert", "Researcher profile");
  if (/(^|\.)researchgate\.net$/.test(host) && /^\/(profile|scientific-contributions)\//.test(path)) return is("expert", "Researcher profile");
  if (/(^|\.)linkedin\.com$/.test(host)) {
    if (/^\/in\//.test(path)) return is("expert", "Professional profile");
    if (/^\/(company|school|showcase)\//.test(path)) return is("organization", "Organization's page");
    if (/^\/(pulse|posts|feed\/update)\//.test(path)) return is("news", "LinkedIn post");
    if (/^\/events\//.test(path)) return is("event", "LinkedIn event");
  }
  if (host === "loop.frontiersin.org" && /^\/people\//.test(path)) return is("expert", "Researcher profile");
  if (/webofscience\.com$/.test(host) && /\/author\//.test(path)) return is("expert", "Researcher profile");
  if (ids.ror) return is("organization", "ROR record");

  // Funding.
  if (ids.nih_appl) return is("grant", "NIH RePORTER award");
  if (ids.grants_gov || ids.simpler_grants || ids.nih_notice) return is("grant", "Funding opportunity");
  if (ids.nsf || ids.cordis || ids.ukri) return is("grant", ids.nsf ? "NSF award" : ids.cordis ? "EU-funded project" : "UKRI award");
  if (/(^|\.)(grantome\.com|cdmrp\.health\.mil|sbir\.gov|challenge\.gov|fundingopportunities\.wellcome\.org)$/.test(host) && !isHome) return is("grant", "Funding site");
  if (/\/((grants?|grant-funding|funding|fellowships?|research-funding|schemes)\/[^/]+|(funding-opportunit(y|ies)|rfps?|rfas?)(\/|$))/.test(path) && /\b(grants?|awards?|funding|fellowships?|rf[ap]|scholarships?|prize)\b/i.test(`${heading} ${page.title ?? ""}`))
    return is("grant", "Funding page");

  // Drugs, compounds and approvals.
  if (ids.openfda || ids.fda_appl || (/accessdata\.fda\.gov$/.test(host) && /drugsatfda|scripts\/cder/.test(path))) return is("approval", "FDA drug record");
  if (host === "ema.europa.eu" && /\/medicines\/human\/./.test(path)) return is("approval", "EMA medicine");
  if (ids.chembl && ids.chembl_kind === "target") return is("target", "ChEMBL target");
  if (ids.drugbank || ids.dailymed || ids.kegg_drug) return is("drug", "Drug record");
  if (ids.chembl || ids.pubchem || ids.gtopdb_ligand || ids.chebi) return is("compound", "Compound record");
  if ((host === "drugs.com" || host === "rxlist.com") && !isHome && !/^\/(news|newdrugs|clinical_trials)\b/.test(path)) return is("drug", "Drug information");
  if (host === "medlineplus.gov" && /druginfo/.test(path)) return is("drug", "Drug information");

  // Genes, proteins, pathways and gene sets.
  if (ids.pager || ids.msigdb) return is("geneset", "Gene set");
  if (/maayanlab\.cloud$/.test(host) && /\/harmonizome\/gene_set\//.test(path)) return is("geneset", "Gene set");
  if (ids.uniprot || ids.ensembl || ids.ncbigene || ids.genecards || ids.hgnc || ids.pdb || ids.gtopdb_target || ids.reactome || ids.kegg_pathway || ids.wikipathways || ids.opentargets)
    return is("target", "Gene, protein or pathway record");
  if (ids.curie || ids.mesh || ids.ncit) {
    if (/ols4?|ontolog|obolibrary|bioportal|ontobee|amigo|quickgo|hpo\.jax|monarchinitiative|meshb|ncit|disease-ontology|identifiers\.org|efo|opentargets/.test(host + path))
      return is("ontology_term", "Ontology term");
  }

  // The CFDE Workbench: its address says what the page is.
  if (host === "cfde.cloud") {
    const type = /^\/data\/processed\/entity\/([a-z_]+)\/./.exec(path)?.[1];
    const kind = type ? CFDE_PAGES[type] : undefined;
    if (kind) return is(kind, "CFDE Workbench record");
  }

  // Projects and challenges.
  if (ids.kaggle_competition || (/(^|\.)(dreamchallenges\.org|grand-challenge\.org|zooniverse\.org|polarishub\.io)$/.test(host) && !isHome && !/\/(datasets|news|blog)\b/.test(path))) return is("project", "Challenge or project");
  if (ids.osf && !/^\/preprints\b/.test(path)) return is("project", "OSF project");

  // Skills for AI agents, wherever they're kept.
  if (ids.agent_skill) return is("skill", "Skill for AI agents");

  // Data, software.
  if (ids.geo || ids.bioproject || ids.sra || ids.biostudies || ids.pride || ids.synapse || ids.dbgap || ids.ega || ids.metabolights || ids.mwb ||
      ids.pubchem_aid || ids.kaggle || ids.huggingface_dataset || ids.openneuro || ids.physionet || ids.cellxgene || ids.gdc || ids.mendeley_data || ids.immport)
    return is("dataset", "Data repository");
  if ((ids.zenodo || ids.figshare) && (anyType("dataset") || /dataset/.test(path) || has("citation_dataset"))) return is("dataset", "Data repository");
  if (host === "datadryad.org" || host.endsWith("dataverse.harvard.edu") || host === "data.gov" || host.endsWith(".data.gov")) return is("dataset", "Data repository");
  if (ids.github || ids.gitlab || ids.biotools || ids.workflowhub || ids.nfcore || ids.dockstore || ids.bioconductor || ids.cran || ids.pypi ||
      ids.bioconda || ids.huggingface || ids.huggingface_space || ids.protocolsio)
    return is("tool", "Software or workflow");
  if (/usegalaxy\.|galaxyproject\.org$|codeocean\.com$|toolshed\.g2/.test(host)) return is("tool", "Software or workflow");

  // Talks and videos.
  if (ids.youtube || ids.vimeo || (/(^|\.)(videocast\.nih\.gov|slideslive\.com|videolectures\.net|podcasts\.apple\.com)$/.test(host) && !isHome) ||
      (/(^|\.)ted\.com$/.test(host) && /^\/talks\/./.test(path)) || (host === "open.spotify.com" && /^\/(episode|show)\//.test(path)))
    return is("talk", "Video or podcast");

  // Preprints and papers. Nature's own news (d41586) has a DOI too, but it is news.
  if (ids.doi && /^10\.1038\/d41586-/.test(ids.doi)) return is("news", "Nature news");
  if (anyType("newsarticle", "reportagenewsarticle", "analysisnewsarticle", "backgroundnewsarticle") && !anyType("scholarlyarticle", "medicalscholarlyarticle") && !has("citation_journal_title")) return is("news", "The page says it is a news article");
  if (ids.europepmc || (ids.doi && PREPRINT_DOI_RE.test(ids.doi)) || (/(^|\.)(biorxiv|medrxiv|arxiv|chemrxiv|preprints|researchsquare)\.(org|com)$/.test(host) && (ids.doi || ids.arxiv || /^\/content\/.*\d{6}/.test(path))) || (ids.osf && /^\/preprints\b/.test(path)))
    return is("preprint", "Preprint server");
  if (anyType("medicaltrial")) return is("trial", "The page says it is a trial");
  if (anyType("scholarlyarticle", "medicalscholarlyarticle")) return is("paper", "The page says it is an article");
  if (anyType("dataset", "datacatalog", "datadownload")) return is("dataset", "The page says it is a data set");
  if (anyType("softwareapplication", "softwaresourcecode", "webapplication")) return is("tool", "The page says it is software");
  if (anyType("drug")) return is("drug", "The page says it is a drug");
  if (anyType("chemicalsubstance", "molecularentity")) return is("compound", "The page says it is a compound");
  if (anyType("gene", "protein")) return is("target", "The page says it is a gene or protein");
  if (anyType("definedterm")) return is("ontology_term", "The page says it is a term");
  if (anyType("monetarygrant", "grant", "fundingscheme")) return is("grant", "The page says it is a grant");
  if (anyType("researchproject", "project")) return is("project", "The page says it is a project");
  if (ids.doi || ids.pmid || ids.pmcid || ids.openalex || ids.openreview || ids.semanticscholar || has("citation_title") || has("citation_journal_title")) return is("paper", ids.doi ? "DOI" : "Scholarly article");
  if (ARTICLE_URL.test(host + path)) return is("paper", "Scholarly article");
  // Machine learning conferences: neurips.cc/virtual/2024/poster/… and the like.
  if (/^(neurips|icml|iclr|aistats|cvpr|eccv)\.(cc|org|thecvf\.com)$/.test(host) || host === "cvpr.thecvf.com") {
    if (/\/virtual\/\d{4}\/(loc\/[^/]+\/)?(poster|oral|spotlight|paper)\/\d/.test(path)) return is("paper", "Conference paper");
    if (/\/virtual\/\d{4}\/(loc\/[^/]+\/)?(invited-talk|tutorial|expo-talk-panel|panel)\/\d/.test(path)) return is("talk", "Conference talk");
    if (/\/virtual\/\d{4}\/(loc\/[^/]+\/)?(workshop|competition|social|affinity-event|event|session)\/\d/.test(path)) return is("event", "Conference session");
  }
  if (!isHome && anyType("event", "educationevent", "businessevent", "socialevent", "conferenceevent", "eventseries", "courseinstance")) return is("event", "The page says it is an event");
  if ((/(^|\.)eventbrite\.[a-z.]+$/.test(host) && /^\/e\/./.test(path)) || (/(^|\.)meetup\.com$/.test(host) && /\/events\/\d/.test(path)) || (/(^|\.)(lu\.ma|luma\.com)$/.test(host) && !isHome))
    return is("event", "Event page");
  // Where webinars and meetings are signed up for.
  if ((/(^|\.)cvent\.com$/.test(host) && /^\/(event|events|c)\/./.test(path)) || (/(^|\.)(zoom\.us|zoomgov\.com)$/.test(host) && /^\/(webinar|meeting)\/register\/./.test(path)) || (host === "events.teams.microsoft.com" && /^\/event\/./.test(path)))
    return is("event", "Event registration");

  // News: a story on a news site, or a page that is a dated article. Many sites mark every page
  // og:type "article", a professor's profile too, so that alone counts for little.
  const story = nodes.filter((j) => typesOf(j).some((t) => /^(article|blogposting|techarticle|report|liveblogposting)$/.test(t)));
  const ogArticle = ((m["og:type"] ?? [])[0] ?? "").toLowerCase() === "article";
  const article = story.length > 0 || ogArticle;
  const newsPath = /\/(news|newsroom|news-events|news-and-events|news-releases?|press|press-releases?|press-announcements|blogs?|media-cent(er|re))\/([^/]+\/)*[^/]*[a-z0-9]-[^/]*\/?$/.test(path);
  const wiki = /(^|\.)(wikipedia\.org|wikidata\.org|fandom\.com)$/.test(host);
  if (!isHome && !wiki && (newsPath || (hostIs(host, NEWS_SITES) && (article || /-[^/]*-|\d{4}/.test(path))))) return is("news", newsPath ? "News page" : "News site");

  // An event on an organization's own site: /events/fall-2027-meeting, not the list of them.
  if (!article && /\/(events?|webinars?|workshops?|conferences?|symposi(a|um))\/([^/]+\/)*[^/]*[a-z0-9]-[^/]*\/?$/.test(path) && !/\/(category|tag|type|archive|past|upcoming|page)\//.test(path) && !/^(past|upcoming|all|recorded|previous)-[a-z]+\/?$/.test(path.split("/").filter(Boolean).slice(-1)[0] ?? "")) return is("event", "Event page");

  // People: a profile page, or a page about one named person.
  const people = nodes.filter((j) => typesOf(j).includes("person"));
  const named = looksLikeName(heading) || looksLikeName(page.title ?? "");
  if (anyType("profilepage")) return is("expert", "Profile page");
  if (!isHome && !story.length && (PROFILE_PATH.test(path) || PROFILE_HOST.test(host)) && (named || people.length === 1)) return is("expert", "Profile page");
  if (!article && people.length === 1 && people[0].name && alike(people[0].name, heading || page.title || "")) return is("expert", "Profile page");

  // Lab instruments and vendors, by site.
  if (!isHome && (hostIs(host, INSTRUMENT_MAKERS) || (hostIs(host, ["thermofisher.com"]) && /instrument|equipment/.test(path))))
    if (INSTRUMENT_WORDS.test(path.replace(/[-_/]/g, " ")) || INSTRUMENT_WORDS.test(page.title ?? "")) return is("instrument", "Instrument maker");
  if (hostIs(host, VENDORS) || hostIs(host, INSTRUMENT_MAKERS)) return is("vendor", "Supplier or service");
  if (anyType("product", "individualproduct", "productgroup", "productmodel")) return INSTRUMENT_STRICT.test(heading || page.title || "") ? is("instrument", "Product page") : is("vendor", "Product page");

  // A page that is a recording, wherever it's kept: an article or a product that only shows one isn't.
  const recorded = /^(video|music\.radio_station|audio)(\.|$)/.test(((m["og:type"] ?? [])[0] ?? "").toLowerCase());
  if (!isHome && (anyType("podcastepisode", "podcastseries", "radioepisode") || recorded || (!article && anyType("videoobject", "audioobject") && /\b(videos?|watch|webinars?|talks?|seminars?|lectures?|podcasts?|episodes?|recordings?)\b/.test(path.replace(/[-_/]/g, " ")))))
    return is("talk", "Video or podcast");

  // Any other dated article, and an organization's front page.
  if (!isHome && !wiki && ((ogArticle && has("article:published_time")) || story.some((j) => j.datePublished))) return is("news", "Dated article");
  if (isHome && (nodes.some((j) => typesOf(j).some((t) => ORG_TYPES.has(t))) || /\.(edu|ac\.[a-z]{2})$/.test(host))) return is("organization", "Organization's home page");

  return is("webpage", wiki ? "Encyclopedia page" : "Web page");
}

// ---------------------------------------------------------------------------
// Refs
// ---------------------------------------------------------------------------

/** For each kind, the identifiers that name it, best first. */
const REF_ORDER = {
  paper: ["doi", "pmid", "pmcid", "arxiv", "openalex", "openreview", "semanticscholar"],
  preprint: ["doi", "arxiv", "europepmc", "osf", "openalex", "pmid", "pmcid"],
  news: ["doi", "news"],
  trial: ["nct", "euct", "eudract", "isrctn", "actrn", "chictr", "drks", "jrct", "ictrp"],
  approval: ["openfda", "fda_appl"],
  patent: ["patent", "lens"],
  grant: ["nih_reporter", "nih_appl", "grants_gov", "simpler_grants", "nih_notice", "nsf", "cordis", "ukri"],
  drug: ["drugbank", "chembl", "pubchem", "kegg_drug", "gtopdb_ligand", "chebi", "dailymed"],
  compound: ["chembl", "pubchem", "chebi", "gtopdb_ligand", "drugbank", "kegg_drug"],
  target: ["uniprot", "ensembl", "ncbigene", "hgnc", "genecards", "chembl", "pdb", "gtopdb_target", "reactome", "kegg_pathway", "wikipathways", "opentargets"],
  geneset: ["pager", "msigdb"],
  ontology_term: ["curie", "mesh", "ncit"],
  expert: ["orcid", "gscholar", "semanticscholar_author", "scopus_author"],
  organization: ["ror"],
  dataset: ["geo", "pubchem_aid", "bioproject", "sra", "biostudies", "pride", "metabolights", "mwb", "synapse", "dbgap", "ega", "zenodo", "figshare",
    "openneuro", "physionet", "cellxgene", "gdc", "immport", "mendeley_data", "kaggle", "huggingface_dataset", "doi"],
  skill: ["agent_skill"],
  tool: ["github", "gitlab", "biotools", "workflowhub", "nfcore", "dockstore", "bioconductor", "cran", "pypi", "bioconda",
    "huggingface", "huggingface_space", "protocolsio", "doi"],
  talk: ["youtube", "vimeo"],
  event: [],
  project: ["osf", "kaggle_competition"],
  vendor: [],
  instrument: [],
  webpage: [],
};

/** The ref's source where it isn't the identifier's own name. */
const REF_SOURCE = { pmid: "pubmed", nct: "clinicaltrials" };
/** Identifiers that help the Clipper but aren't shown or kept with the item. */
export const INTERNAL_IDS = new Set(["chembl_kind", "own"]);

/** Display names for identifiers, for the popup's chips. */
export const ID_LABELS = {
  doi: "DOI", pmid: "PMID", pmcid: "PMCID", arxiv: "arXiv", nct: "NCT", euct: "EU CT", eudract: "EudraCT", isrctn: "ISRCTN",
  actrn: "ANZCTR", chictr: "ChiCTR", drks: "DRKS", jrct: "jRCT", ictrp: "WHO ICTRP", patent: "Patent", drugbank: "DrugBank",
  chembl: "ChEMBL", pubchem: "PubChem CID", pubchem_aid: "PubChem AID", kegg_drug: "KEGG", gtopdb_ligand: "GtoPdb ligand", chebi: "ChEBI", dailymed: "DailyMed",
  uniprot: "UniProt", ensembl: "Ensembl", ncbigene: "NCBI Gene", hgnc: "HGNC", genecards: "Gene", pdb: "PDB", gtopdb_target: "GtoPdb target",
  reactome: "Reactome", kegg_pathway: "KEGG pathway", curie: "Term", mesh: "MeSH", ncit: "NCIt", orcid: "ORCID", gscholar: "Scholar",
  geo: "GEO", bioproject: "BioProject", sra: "SRA", biostudies: "BioStudies", pride: "PRIDE", metabolights: "MetaboLights",
  mwb: "Metabolomics WB", synapse: "Synapse", dbgap: "dbGaP", ega: "EGA", zenodo: "Zenodo", figshare: "figshare", openneuro: "OpenNeuro",
  physionet: "PhysioNet", cellxgene: "CELLxGENE", gdc: "GDC", immport: "ImmPort", mendeley_data: "Mendeley Data", kaggle: "Kaggle",
  huggingface_dataset: "Hugging Face", huggingface: "Hugging Face", huggingface_space: "HF Space", agent_skill: "AI skill", github: "GitHub", gitlab: "GitLab",
  biotools: "bio.tools", workflowhub: "WorkflowHub", nfcore: "nf-core", dockstore: "Dockstore", bioconductor: "Bioconductor",
  cran: "CRAN", pypi: "PyPI", bioconda: "Bioconda", protocolsio: "protocols.io", europepmc: "Europe PMC", openalex: "OpenAlex",
  grants_gov: "Grants.gov", simpler_grants: "Grants.gov", nih_appl: "NIH RePORTER", nih_reporter: "NIH", nih_notice: "NIH notice", nsf: "NSF award", cordis: "CORDIS",
  ukri: "UKRI", fda_appl: "FDA application", openfda: "FDA", lens: "Lens", pager: "PAGER", msigdb: "MSigDB", wikipathways: "WikiPathways", opentargets: "Open Targets",
  openreview: "OpenReview", semanticscholar: "Semantic Scholar",
  semanticscholar_author: "Semantic Scholar", scopus_author: "Scopus", ror: "ROR", youtube: "YouTube", vimeo: "Vimeo", osf: "OSF", kaggle_competition: "Kaggle",
};

/**
 * The ref for a thing of this kind, from its identifiers; null when it has none (use linkRef).
 * @param {string} kind
 * @param {Ids} ids
 * @returns {string | null}
 */
export function idRef(kind, ids) {
  // What one of an edition's own sites says it is stays that, whatever type the person picks.
  if (ids.own && LIMITS.REF_RE.test(ids.own)) return ids.own;
  for (const k of REF_ORDER[kind] ?? []) {
    const v = ids[k];
    if (!v) continue;
    const ref = refOf(k, v);
    if (isSafeRef(ref)) return ref;
  }
  return null;
}

/** @param {string} k an identifier's name @param {string} v */
function refOf(k, v) {
  if (k === "curie") {
    const [prefix, local] = v.split(":");
    return `${prefix.toLowerCase()}:${local}`;
  }
  // A granted US patent is named by its number alone, without the kind code.
  if (k === "patent") return `patent:${v.replace(/^(US\d{7,8})B\d$/, "$1")}`;
  return `${REF_SOURCE[k] ?? k}:${v}`;
}

/** Whether a ref has the shape an item's ref must have. @param {string} ref @param {string} [url] the item's page */
export const isSafeRef = (ref, url) => LIMITS.REF_RE.test(ref) && !ref.startsWith("file:") && (!OWN || OWN.accepts(ref, url));

/** @param {string} href */
const urlKey = (href) => {
  try {
    return `url:${normalizeUrl(href)}`;
  } catch {
    return "";
  }
};

/**
 * Everything that names a thing of this kind, for finding it among what the person already has: one page
 * may give a paper by its PubMed number and a doi.org link, and the same paper's page at the journal its DOI. Two things with a key in common are the same thing.
 * @param {{ kind: string, ref?: string | null, url?: string | null, ids?: Ids }} t
 * @returns {Set<string>}
 */
export function thingKeys({ kind, ref = null, url = null, ids = {} }) {
  const keys = new Set();
  // A highlighted passage is an item of its own, not the page it's on; so is a person known by name,
  // whose link is a page they were found on.
  if (ref && /^(quote|person):/.test(ref)) return keys.add(ref);
  // Many skills can share one address (their repository's), and that address is a tool's too.
  const named = kind === "skill" && (!!ids.agent_skill || !!ref?.startsWith("agent_skill:"));
  /** @param {Ids} from */
  const addIds = (from) => {
    if (from.own) keys.add(from.own);
    for (const k of REF_ORDER[kind] ?? []) if (from[k]) keys.add(refOf(k, from[k]).toLowerCase());
    // WIPO names an international application without the kind code that Google Patents adds.
    if (kind === "patent" && /^WO/.test(from.patent ?? "")) keys.add(`patent:${from.patent.replace(/[A-Z]\d?$/, "")}`.toLowerCase());
    for (const k of ["openfda", "fda_appl"]) if (from[k]) keys.add(`fda:${from[k].replace(/^\D+0*/, "")}`);
  };
  addIds(ids);
  if (ref) {
    keys.add(ref);
    // Other names for two sources, and Crossref's way to write a DOI.
    const r = ref.toLowerCase().replace(/^pmid:/, "pubmed:").replace(/^nct:/, "clinicaltrials:").replace(/^crossref:(10\.\d{4,9}(?:\.\d+)*)-/, "doi:$1/");
    keys.add(r);
    if (r.startsWith("openfda:")) keys.add(`fda:${r.replace(/^\D+0*/, "")}`);
  }
  if (url) {
    const k = named ? "" : urlKey(url);
    if (k) keys.add(k);
    try {
      if (!named) addIds(collectIds(new URL(url)));
    } catch {
      /* not a web address */
    }
  }
  return keys;
}

const TRACKING = /^(utm_[a-z]+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|_ga|_gl|igshid|si|spm|ref|ref_src|ref_url|referrer|source|campaign|cmpid|icid|via|share|trk|trkcampaign|sc_cid|wt\.mc_id|oly_enc_id|oly_anon_id|vero_id|_hsenc|_hsmi|hsctatracking|mkt_tok|__s|s_cid|cid)$/i;

/**
 * The address with what doesn't change the page taken off: scheme and www., the fragment, tracking
 * parameters, a trailing slash; the rest of the query sorted. A fragment that is the page's own
 * address ("#!Synapse:syn123", "#/study/1") stays.
 * @param {string} href
 */
export function normalizeUrl(href) {
  const u = new URL(href);
  const params = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const query = params.length ? `?${new URLSearchParams(params).toString()}` : "";
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const port = u.port && !((u.protocol === "https:" && u.port === "443") || (u.protocol === "http:" && u.port === "80")) ? `:${u.port}` : "";
  let path = u.pathname.replace(/\/{2,}/g, "/");
  if (path.length > 1) path = path.replace(/\/$/, "");
  const route = /^#(!|\/)./.test(u.hash) ? u.hash : "";
  return `${host}${port}${path}${query}${route}`;
}

/** @param {string} text */
export async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** "link:<hash>" for a page with no identifier: the same page is in a folder once. */
export async function linkRef(href) {
  return `link:${(await sha256Hex(normalizeUrl(href))).slice(0, 40)}`;
}

/** "quote:<hash>" for a passage of a page: each passage is its own item. */
export async function quoteRef(href, quote) {
  const text = quote.replace(/\s+/g, " ").trim().toLowerCase();
  return `quote:${(await sha256Hex(`${normalizeUrl(href)}\n${text}`)).slice(0, 40)}`;
}

// ---------------------------------------------------------------------------
// Title, summary and the rest
// ---------------------------------------------------------------------------

const oneLine = (s) => (s ?? "").replace(/\s+/g, " ").trim();

/** The page's own title, without the site's name tacked on. */
export function cleanTitle(raw, site, siteName) {
  // "(28) The video": what waits for the person on that site isn't part of the title.
  // "GitHub - lab/model: …": the repository's own name comes after the site's.
  let t = oneLine(raw).replace(/^\(\d+\+?\)\s+(?=\S)/, "").replace(/^GitHub - (?=[\w.-]+\/[\w.-]+)/, "");
  const parts = t.split(/\s+[|\-–—·•⟩»:]\s+/);
  if (parts.length >= 2) {
    const last = parts[parts.length - 1].toLowerCase();
    const siteWords = [siteName ?? "", site.split(".").slice(-2, -1)[0] ?? ""].map((s) => s.toLowerCase()).filter(Boolean);
    const known = /^(pubmed|pmc|europe pmc|ncbi|clinicaltrials\.gov|google patents|github|nature|science|cell|biorxiv|medrxiv|arxiv|wiley online library|sciencedirect|springerlink|uniprot|drugbank( online)?|chembl|pubchem|orcid|zenodo|figshare|kaggle|hugging face|bio\.tools|workflowhub|nf-core|ensembl|genecards|ebi|embl-ebi|ols|bioportal|grants\.gov|nih reporter|osf|youtube|linkedin|researchgate)$/;
    if (known.test(last) || OWN?.titled(last) || siteWords.some((w) => w.length > 2 && last.includes(w))) t = parts.slice(0, -1).join(" - ");
  }
  return t;
}

/** The schema.org object that is the page's subject, not its site, publisher or author. @param {PageMeta} page */
function mainNode(page) {
  const nodes = page.jsonld ?? [];
  const about = nodes.filter((j) => (j.name || j.description) && typesOf(j).some((t) => !AROUND.has(t)));
  return about[0] ?? nodes.find((j) => j.name && alike(j.name, page.h1 || page.title || "")) ?? null;
}

/**
 * The page's title. A scholarly page says it (citation_title); a registry that puts its own name in
 * the title and h1 has it in `heading`. Otherwise the shared title (Open Graph), unless it's the
 * site's own on every page: then the page's h1, when its title agrees.
 * @param {PageMeta} page @param {(...keys: string[]) => string} first
 */
function pickTitle(page, first) {
  // "CFDE Data Portal | Gene | STAT3", under the heading "STAT3 (Gene)".
  const workbench = /^CFDE Data Portal \| [^|]+ \| (.+)$/.exec(oneLine(page.title));
  if (workbench) return workbench[1];
  // Zoom's shared title is a letter: "Welcome! You are invited to join a webinar: X. After registering, you will…"
  const invited = /^Welcome! You are invited to join a (?:webinar|meeting): (.+?)\. After registering\b/i.exec(first("og:title"));
  if (invited) return invited[1];
  const scholarly = first("citation_title", "dc.title", "eprints.title", "bepress_citation_title");
  if (scholarly) return scholarly;
  if (page.heading) return page.heading;
  const og = first("og:title", "twitter:title");
  const h1 = oneLine(page.h1);
  const title = oneLine(page.title);
  // "Its title | the section | the site": the h1 says which part is the title.
  for (const long of [og, title]) if (h1 && long.length > h1.length && long.toLowerCase().startsWith(h1.toLowerCase()) && /^\s*[|\-–—·•:]\s/.test(long.slice(h1.length))) return h1;
  if (og && (alike(og, title) || alike(og, h1) || (!h1 && !title))) return og;
  if (h1 && alike(h1, title)) return h1;
  return mainNode(page)?.name || (og && !h1 ? og : "") || title || h1 || og;
}

/** A date as YYYY-MM-DD (or YYYY-MM, YYYY), from the ways pages write it; null when it isn't one. @param {string | null} raw */
export function isoDate(raw) {
  const t = oneLine(raw ?? "");
  let x = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?!\d)/.exec(t);
  if (!x && /^\d{4}$/.test(t)) return t;
  if (!x) {
    // "20 Dec 2026", "December 20, 2026": read as a day, whatever the time zone here is.
    const d = /[a-z]{3}/i.test(t) && /\d{4}/.test(t) ? new Date(`${t.replace(/(\d)(st|nd|rd|th)\b/g, "$1")} UTC`) : null;
    if (!d || Number.isNaN(d.getTime())) return null;
    x = /^(\d{4})-(\d{2})-(\d{2})/.exec(d.toISOString());
    if (!x) return null;
  }
  const [, y, mo, da] = x;
  if (Number(mo) < 1 || Number(mo) > 12 || (da && (Number(da) < 1 || Number(da) > 31))) return y;
  return [y, mo.padStart(2, "0"), ...(da ? [da.padStart(2, "0")] : [])].join("-");
}

/**
 * Everything the popup needs to suggest: kind, identifiers, title, summary, authors.
 * @param {{ url: string, page?: PageMeta, skill?: string | null }} input  skill: the skill the page
 *   turned out to be, or null when its address only looks like one's (undefined: go by the address)
 * @returns {Detection}
 */
export function detect({ url, page = {}, skill }) {
  const u = new URL(url);
  const site = u.hostname.replace(/^www\./, "").toLowerCase();
  const ids = collectIds(u, page);
  if (skill) ids.agent_skill = skill;
  else if (skill === null) delete ids.agent_skill;
  const { kind, reason } = inferKind(u, page, ids);
  const m = page.meta ?? {};
  const first = (...keys) => {
    for (const k of keys) for (const v of m[k] ?? []) if (v && v.trim()) return oneLine(v);
    return "";
  };
  const ld = mainNode(page);
  const siteName = first("og:site_name", "citation_publisher", "dc.publisher") || null;
  const title = cleanTitle(pickTitle(page, first) || u.hostname, site, siteName) || site;
  const summary = first("citation_abstract", "dc.description", "og:description", "description", "twitter:description").replace(/^Search Common Fund program metadata and processed datasets\.\s*/, "") || oneLine(ld?.description) || null;
  const patent = kind === "patent";
  const written = [m.citation_author, m["dc.creator"], patent ? m["dc.contributor"] : [], ld?.authors, m.author, m["parsely-author"], m["article:author"]].find((l) => l?.some((a) => a && !/^https?:/i.test(a.trim()))) ?? [];
  const authors = [...new Set(written.map(oneLine).filter((a) => a && !/^https?:/i.test(a)))].slice(0, 20);
  // Where a story ran: the site's name, as the journal is for a paper.
  const journal = first("citation_journal_title", "citation_conference_title", "prism.publicationname") || (kind === "news" || kind === "talk" ? siteName : first("citation_publisher")) || null;
  const published =
    (patent && m["dc.date"]?.slice(-1)[0]?.trim()) ||
    first("citation_publication_date", "citation_date", "citation_online_date", "dc.date", "article:published_time", "prism.publicationdate", "parsely-pub-date") ||
    ld?.datePublished ||
    null;
  return { kind, reason, ids, title, summary, authors, journal, published, site };
}
