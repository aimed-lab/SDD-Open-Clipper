// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Look up: what a gene, a drug, an assay, a trial, a data set or a paper is, asked of the public
// databases that know. The person's browser asks them directly, only when the person presses Look up:
// Nobody else sees what's looked up, and nothing about the person goes with it (no account, no cookie,
// no page address). What's asked, and of whom, is all in this file and in SOURCES; the manifest's
// connect-src holds the same addresses, so the browser itself refuses any other.
//
// Everything here is plain data in, plain data out: the popup draws it (popup/lookup.js), and the
// tests answer for the databases (tests/lookup.test.js).

import { WHO } from "./about.js";
import { collectIds } from "./detect.js";

/** Who answers, and where people read about them. */
export const SOURCES = Object.freeze({
  cfde: { name: "the CFDE Workbench", at: "https://cfde.cloud", about: "data of the NIH Common Fund programs: files, biosamples, projects, gene sets" },
  ncbi: { name: "NCBI", at: "https://eutils.ncbi.nlm.nih.gov", about: "genes, diseases, papers in PubMed, variants, data sets in GEO, assays in PubChem" },
  uniprot: { name: "UniProt", at: "https://rest.uniprot.org", about: "proteins" },
  chembl: { name: "ChEMBL", at: "https://www.ebi.ac.uk", about: "drugs, and what they act on" },
  trials: { name: "ClinicalTrials.gov", at: "https://clinicaltrials.gov", about: "clinical trials" },
});

const EUTILS = `${SOURCES.ncbi.at}/entrez/eutils`;
/** What the search page of the CFDE Workbench asks itself. Like ChEMBL's index it isn't documented, and may change. */
const WORKBENCH = `${SOURCES.cfde.at}/api/trpc`;
const CHEMBL = `${SOURCES.chembl.at}/chembl/api/data`;
/** The search index behind ChEMBL's own website. */
const CHEMBL_INDEX = `${SOURCES.chembl.at}/chembl/interface_api/es_proxy/es_data/get_es_data`;

/** The organisms people work in most, for genes and proteins: [name, NCBI's number, its name in Ensembl]. @type {Readonly<Record<string, readonly [string, number, string]>>} */
export const SPECIES = Object.freeze({
  human: ["Human", 9606, "Homo_sapiens"],
  mouse: ["Mouse", 10090, "Mus_musculus"],
  rat: ["Rat", 10116, "Rattus_norvegicus"],
  zebrafish: ["Zebrafish", 7955, "Danio_rerio"],
  fly: ["Fruit fly", 7227, "Drosophila_melanogaster"],
  worm: ["Roundworm", 6239, "Caenorhabditis_elegans"],
  yeast: ["Baker’s yeast", 559292, "Saccharomyces_cerevisiae"],
});
export const speciesOf = (/** @type {unknown} */ s) => (typeof s === "string" && Object.hasOwn(SPECIES, s) ? s : "human");

export const QUERY_MAX = 200;

/**
 * One thing found.
 * @typedef {object} Finding
 * @property {string} id           the same thing keeps the same id
 * @property {string} kind         one of the Clipper's types (types.js), for its look and its folder
 * @property {string} title
 * @property {string} by           who, or what it is, in one line
 * @property {string} [alias]      why this is the answer, when it isn't called what was typed
 * @property {string[]} [also]     other genes that go by what was typed
 * @property {string[]} [names]    what else it's called
 * @property {string} [text]
 * @property {string[]} facts      short: "Phase 3", "120 participants"
 * @property {string} [warn]       "Retracted"
 * @property {string} url
 * @property {string} source
 * @property {{ name: string, url: string }[]} links  the same thing elsewhere, and the heavier tools for it
 * @property {import("./item.js").Capture} capture     what's saved
 * @property {import("./cite.js").Paper} [paper]      what a citation needs
 *
 * @typedef {object} Part  one group of the answer
 * @property {"cfde" | "best" | "drugs" | "papers" | "trials" | "assays" | "datasets"} key
 * @property {"asking" | "done" | "failed"} state
 * @property {Finding[]} items
 * @property {number} total
 * @property {string} [more]       all of them, at the source
 * @property {string} [of]         "drugs": what they act on; "cfde": the name it was found by, when that isn't what was typed
 * @property {{ label: string, n: number, url: string }[]} [held]  "cfde": how much there is of each kind of data
 * @property {string} [missed]     "best": a database that didn't answer, so what it knows may be missing
 * @property {string} [against]    "drugs": the disease they are for
 *
 * @typedef {{ kind: "words" | "pmid" | "doi" | "pmcid" | "nct" | "rsid" | "uniprot" | "chembl" | "geo" | "ensembl" | "ncbigene", value: string, q: string }} Asked
 */

// ---------------------------------------------------------------------------
// What was typed
// ---------------------------------------------------------------------------

const UNIPROT = /^(?:[OPQ][0-9][A-Z0-9]{3}[0-9]|[A-NR-Z][0-9](?:[A-Z][A-Z0-9]{2}[0-9]){1,2})$/i;
/** @type {[Asked["kind"], RegExp, ((v: string) => string)?][]} */
const SHAPES = [
  ["pmid", /^(?:pmid|pubmed)\s*:?\s*(\d{1,9})$/i],
  ["pmid", /^(\d{5,8})$/],
  ["pmcid", /^(?:pmcid\s*:?\s*)?(PMC\d{3,9})$/i, (v) => v.toUpperCase()],
  ["doi", /^(?:doi\s*:?\s*)?(10\.\d{4,9}(?:\.\d+)*\/\S+)$/i, (v) => v.replace(/[.,;)\]]+$/, "").toLowerCase()],
  ["nct", /^(NCT\d{8})$/i, (v) => v.toUpperCase()],
  ["rsid", /^(rs\d{2,12})$/i, (v) => v.toLowerCase()],
  ["geo", /^(GSE\d{1,9})$/i, (v) => v.toUpperCase()],
  ["chembl", /^(CHEMBL\d{1,10})$/i, (v) => v.toUpperCase()],
  ["ensembl", /^(ENS[A-Z]*G\d{11})(?:\.\d+)?$/i, (v) => v.toUpperCase()],
];

/** What the words are: an identifier a database knows, a link that holds one, or words. @param {string} raw @returns {Asked | null} */
export function understand(raw) {
  const q = Array.from(String(raw ?? "").replace(/\s+/g, " ").trim().replace(/^["“”'‘’(]+|["“”'‘’),.;:]+$/g, "").trim()).slice(0, QUERY_MAX).join("");
  if (!q) return null;
  for (const [kind, shape, tidy] of SHAPES) {
    const m = shape.exec(q);
    if (m) return { kind, value: tidy ? tidy(m[1]) : m[1], q };
  }
  if (UNIPROT.test(q)) return { kind: "uniprot", value: q.toUpperCase(), q };
  if (/^https?:\/\//i.test(q)) {
    try {
      const ids = collectIds(new URL(q));
      for (const kind of /** @type {const} */ (["pmid", "nct", "doi", "pmcid", "uniprot", "geo", "ncbigene", "ensembl"])) if (ids[kind]) return { kind, value: ids[kind], q };
      if (ids.chembl && ids.chembl_kind !== "target") return { kind: "chembl", value: ids.chembl, q };
      if (ids.genecards) return { kind: "words", value: ids.genecards, q: ids.genecards };
    } catch {
      /* words after all */
    }
  }
  return { kind: "words", value: q, q };
}

/** Names that differ only in case, spaces and dashes are the same: HER2, HER-2, her 2. */
const plain = (/** @type {unknown} */ s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");
const wordsIn = (/** @type {string} */ q) => q.split(" ").length;
/** PubMed's own search language: for PubMed as it is, and for no one else. */
const isSyntax = (/** @type {string} */ q) => /\[[^\]]+\]|\b(?:AND|OR|NOT)\b/.test(q);
const list = (/** @type {unknown} */ v) => (Array.isArray(v) ? v : []);
const ENTITY = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " };
const letters = (/** @type {string} */ s) =>
  s.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(lt|gt|amp|quot|apos|nbsp));/gi, (all, x, n, e) => {
    if (e) return ENTITY[/** @type {keyof typeof ENTITY} */ (e.toLowerCase())];
    const code = parseInt(x ?? n, x ? 16 : 10);
    return code && code <= 0x10ffff ? String.fromCodePoint(code) : all;
  });
/** A title or a name as one plain line: its letters, without the marks for italics and the like. "p<0.05" stays. */
const line = (/** @type {unknown} */ v) => letters(String(v ?? "")).replace(/<\/?(?:i|b|u|em|strong|sub|sup|sc|p|br|title|(?:mml|jats):[a-z]+)\s*\/?>/gi, "").replace(/\s+/g, " ").trim();
const capital = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);
const count = (/** @type {number} */ n, /** @type {string} */ one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;
const enc = encodeURIComponent;
/** The same for "Cancer of the Lung", "lung cancers" and "Lung Cancer". */
const sameName = (/** @type {string} */ n) => n.toLowerCase().split(/\s+/).map((w) => plain(w.replace(/(?<=\w\w)['’]?s$/, ""))).filter((w) => w && w !== "of" && w !== "the").sort().join("");
/** Other names, each once however it's written, without those it's already called here. @param {unknown[]} names @param {string[]} not */
function otherNames(names, not) {
  const had = new Set(not.map(sameName));
  return names.map(line).filter((n) => n && n.length <= 60 && !had.has(sameName(n)) && had.add(sameName(n))).slice(0, 8);
}

// ---------------------------------------------------------------------------
// Asking
// ---------------------------------------------------------------------------

/** What NCBI allows from one address: 3 requests a second, 10 with the person's own key. */
const GAP = { free: 350, keyed: 110 };
const PATIENCE = 20_000;
/** For an answer that can be had elsewhere. */
const SHORT = 8_000;
/** How long the rest of the best answer waits for a drug by the same name. */
const EARLY = 1_000;

/**
 * Asks the databases, politely: NCBI's requests go one after another with its gap between them, and
 * wait their turn again when it says "too many": it counts by address, and a whole campus can share one. No cookies and no referrer: the databases see the words, and the
 * address every website sees.
 * @param {{ fetch?: typeof fetch, signal?: AbortSignal | null, key?: string, gap?: number, line?: { turn: Promise<void>, last: number } }} [o]
 *   key: the person's own NCBI API key. It goes in the body, to NCBI alone, never in an address;
 *   line: where NCBI's requests queue, for askers that share one
 */
export function asker({ fetch: get = (u, i) => fetch(u, i), signal = null, key = "", gap = key ? GAP.keyed : GAP.free, line: at = { turn: Promise.resolve(), last: 0 } } = {}) {
  const wait = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));
  /** @param {string} url @param {RequestInit} [init] @param {number} [patience] */
  const once = (url, init = {}, patience = PATIENCE) => {
    const limit = AbortSignal.timeout(patience);
    return get(url, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: signal ? AbortSignal.any([signal, limit]) : limit, ...init });
  };
  const good = (/** @type {Response} */ r) => {
    if (!r.ok) throw Object.assign(new Error(`${new URL(r.url || "https://source").hostname} answered ${r.status}`), { status: r.status });
    return r;
  };
  /** @param {string} url */
  const json = async (url) => good(await once(url)).json();
  /** What ChEMBL's search index holds. @param {string} name @param {object} query @returns {Promise<{ rows: any[], total: number }>} */
  const index = async (name, query) => {
    const r = await good(await once(CHEMBL_INDEX, { method: "POST", body: new URLSearchParams({ index_name: name, es_query: JSON.stringify(query) }) }, SHORT)).json();
    const hits = r.es_response?.hits;
    if (!Array.isArray(hits?.hits)) throw new Error("ChEMBL couldn't search");
    return { rows: hits.hits.map((/** @type {any} */ h) => h._source ?? {}), total: Number(hits.total?.value) || 0 };
  };
  /** @param {string} tool @param {Record<string, string>} params @returns {Promise<Response>} */
  const ncbi = (tool, params) => {
    const p = new URLSearchParams({ ...params, ...WHO, ...(key ? { api_key: key } : {}) });
    const send = () => (key ? once(`${EUTILS}/${tool}.fcgi`, { method: "POST", body: p }) : once(`${EUTILS}/${tool}.fcgi?${p}`));
    const myTurn = () => {
      const mine = at.turn.then(async () => {
        signal?.throwIfAborted();
        const rest = at.last + gap - Date.now();
        if (rest > 0) await wait(rest);
        signal?.throwIfAborted();
        at.last = Date.now();
      });
      at.turn = mine.catch(() => {});
      return mine;
    };
    // NCBI's "too many requests" comes without the header that lets a page read it, so the browser says only that the
    // request failed (a TypeError), as it does for a lost connection. Either is worth another try, unless the computer
    // is offline. Each try waits in the line again, so that asking again never makes "too many" worse.
    const attempt = async () => {
      await myTurn();
      return send().catch((e) => {
        if (e instanceof TypeError && globalThis.navigator?.onLine !== false) return null;
        throw e;
      });
    };
    const ask = async () => {
      let r = await attempt();
      for (let again = 1; (!r || r.status === 429) && again <= 3; again++) {
        await wait(gap * 2 ** again + Math.random() * gap);
        r = await attempt();
      }
      if (!r) throw new Error("NCBI didn't answer");
      return good(r);
    };
    return ask();
  };
  /** Ids for a search, and how many there are. @param {string} db @param {string} term @param {number} max @param {string} [sort] */
  const search = async (db, term, max, sort = "relevance") => {
    const r = (await (await ncbi("esearch", { db, term, retmode: "json", retmax: String(max), sort })).json()).esearchresult ?? {};
    if (r.ERROR) throw new Error("NCBI couldn't search");
    return { ids: /** @type {string[]} */ (list(r.idlist)), total: Number(r.count) || 0, missing: list(r.warninglist?.quotedphrasesnotfound).length };
  };
  /** What NCBI says about each id, in that order. @param {string} db @param {string[]} ids @returns {Promise<any[]>} */
  const about = async (db, ids) => {
    if (!ids.length) return [];
    const r = (await (await ncbi("esummary", { db, id: ids.join(","), retmode: "json" })).json()).result ?? {};
    return ids.map((id) => r[id]).filter((d) => d && !d.error);
  };
  return { json, index, ncbi, search, about, signal };
}
/** @typedef {ReturnType<typeof asker>} Asker */

// ---------------------------------------------------------------------------
// Genes and proteins
// ---------------------------------------------------------------------------

/** @param {any} d what NCBI Gene says */
const geneNames = (d) => ({
  symbol: line(d.nomenclaturesymbol) || line(d.name),
  full: line(d.nomenclaturename) || line(d.description),
  // The name on the record counts too: MT-CO1's is COX1, which isn't among its aliases.
  aliases: [...new Set([line(d.name), ...line(d.otheraliases).split(/,\s*/)])].filter((n) => n && n !== line(d.nomenclaturesymbol)),
  others: line(d.otherdesignations).split("|").filter(Boolean),
});

/** A record of a gene, and not of a trait that was once tied to a part of a chromosome (COPD, 2q). @param {any} d */
const isGene = (d) => !!line(d.nomenclaturesymbol) || !d.genomicinfo || list(d.genomicinfo).length > 0;

/**
 * The gene that goes by these words, in the person's organism, and any others that do too: "p38" is a
 * name of several, and "COX-2" is a gene's symbol and also what most people call PTGS2. A gene that only mentions the words isn't an answer.
 * @param {Asker} on @param {string} q @param {string} sp
 */
async function geneCalled(on, q, sp) {
  const want = plain(q);
  if (want.length < 2) return null;
  const { ids } = await on.search("gene", `("${q}"[gene] OR "${q}"[Gene Full Name] OR "${q}"[Protein Full Name]) AND txid${SPECIES[sp][1]}[Organism:noexp] AND alive[prop]`, 8);
  // "noexp": this organism alone. Without it "human" takes in Neandertals.
  const found = (await on.about("gene", ids))
    .filter(isGene)
    .map((d) => ({ d, ...geneNames(d) }))
    .map((g) => ({ ...g, how: plain(g.symbol) === want ? 0 : want.length > 2 && g.aliases.some((a) => plain(a) === want) ? 1 : want.length > 2 && [g.full, ...g.others].some((n) => plain(n) === want) ? 2 : 9 }))
    .filter((g) => g.how < 9)
    // "p38" is a name of seven genes, and the one people mean has it in name after name.
    .map((g) => ({ ...g, often: [g.full, ...g.aliases, ...g.others].filter((n) => plain(n).includes(want)).length }))
    .sort((a, b) => a.how - b.how || b.often - a.often);
  return found.length ? { gene: found[0], also: found.slice(1).filter((g) => found[0].how > 0 || g.how === 1).slice(0, 7).map((g) => g.symbol) } : null;
}

/** @param {any} p what UniProt says */
const proteinOf = (p) => ({
  accession: String(p.primaryAccession),
  name: line(p.proteinDescription?.recommendedName?.fullName?.value ?? p.proteinDescription?.submissionNames?.[0]?.fullName?.value),
  gene: line(p.genes?.[0]?.geneName?.value),
  organism: line(p.organism?.commonName ?? p.organism?.scientificName),
  taxid: Number(p.organism?.taxonId) || 0,
  length: Number(p.sequence?.length) || 0,
  does: line(list(p.comments).find((c) => c.commentType === "FUNCTION")?.texts?.[0]?.value).replace(/\s*\((?:PubMed:\d+(?:,\s*)?)+\)/g, ""),
  structures: list(p.uniProtKBCrossReferences).filter((x) => x.database === "PDB").length,
  geneIds: list(p.uniProtKBCrossReferences).filter((x) => x.database === "GeneID").map((x) => String(x.id)),
});

const UNIPROT_FIELDS = "accession,id,protein_name,gene_names,organism_name,organism_id,length,cc_function,xref_pdb,xref_geneid";
/** @param {Asker} on @param {string} query */
async function protein(on, query) {
  const r = await on.json(`${SOURCES.uniprot.at}/uniprotkb/search?query=${enc(query)}&fields=${UNIPROT_FIELDS}&format=json&size=1`);
  return r.results?.[0] ? proteinOf(r.results[0]) : null;
}

/**
 * The protein a gene makes, by the gene's number at NCBI and never by name alone: COX1 is a name of two genes, and
 * UniProt has both. Where genes share a number's protein, or one makes several, the one with the gene's own name.
 * @param {Asker} on @param {string} id @param {string} symbol
 */
async function proteinFrom(on, id, symbol) {
  const its = `xref:geneid-${id} AND reviewed:true`;
  return (await protein(on, `${its} AND gene_exact:"${symbol.replace(/["\\]/g, " ")}"`)) ?? protein(on, its);
}

/** The gene that makes a protein, by the number UniProt gives. @param {Asker} on @param {NonNullable<Awaited<ReturnType<typeof protein>>>} p */
async function geneOf(on, p) {
  const all = (await on.about("gene", p.geneIds.slice(0, 20))).map((d) => ({ d, ...geneNames(d), how: 0, often: 0 }));
  return all.find((g) => plain(g.symbol) === plain(p.gene)) ?? (all.length === 1 ? all[0] : null);
}

/** The protein that goes by this name at UniProt, or whose name ends with it, for a name NCBI Gene doesn't have. @param {Asker} on @param {string} q @param {string} sp */
async function proteinCalled(on, q, sp) {
  const want = plain(q);
  if (want.length < 3) return null;
  const said = q.replace(/["\\]/g, " ").trim();
  const r = await on.json(`${SOURCES.uniprot.at}/uniprotkb/search?query=${enc(`(gene:"${said}" OR protein_name:"${said}") AND organism_id:${SPECIES[sp][1]} AND reviewed:true`)}&fields=${UNIPROT_FIELDS}&format=json&size=10`);
  const all = list(r.results);
  const p = all.find((x) => proteinNames(x).some((n) => plain(n) === want));
  if (p) return { p: proteinOf(p), exact: true, also: [] };
  // "Survivin" is only the end of a name: "Apoptosis inhibitor survivin". A word that ends the names of many ("kinase") means none of them.
  const end = ` ${said.toLowerCase()}`;
  const ending = all.length < 10 && want.length > 3 ? all.filter((x) => proteinNames(x).some((n) => n.toLowerCase().endsWith(end))).map(proteinOf) : [];
  return ending.length && ending.length <= 3 ? { p: ending[0], exact: false, also: ending.slice(1).map((x) => x.gene || x.name) } : null;
}

/** Every name UniProt has for a protein and its gene. @param {any} p @returns {string[]} */
function proteinNames(p) {
  const d = p.proteinDescription ?? {};
  const each = [d.recommendedName, ...list(d.alternativeNames)].flatMap((n) => [n?.fullName, ...list(n?.shortNames)]);
  const genes = list(p.genes).flatMap((g) => [g.geneName, ...list(g.synonyms)]);
  return [...each, ...list(d.cdAntigenNames), ...genes].map((n) => line(n?.value)).filter(Boolean);
}

/** @param {string} symbol @param {string} sp  "" for an organism that isn't one of SPECIES @param {{ id?: string, accession?: string }} ids */
function geneLinks(symbol, sp, { id, accession }) {
  const s = enc(symbol);
  return [
    id && { name: "NCBI Gene", url: `https://www.ncbi.nlm.nih.gov/gene/${id}` },
    accession && { name: "UniProt", url: `https://www.uniprot.org/uniprotkb/${accession}` },
    accession && { name: "AlphaFold", url: `https://alphafold.ebi.ac.uk/entry/${accession}` },
    SPECIES[sp] && { name: "Ensembl", url: `https://www.ensembl.org/${SPECIES[sp][2]}/Gene/Summary?g=${s}` },
    sp === "human" && { name: "Protein Atlas", url: `https://www.proteinatlas.org/search/${s}` },
    sp === "human" && { name: "GTEx", url: `https://gtexportal.org/home/gene/${s}` },
    accession && { name: "BLAST", url: `https://blast.ncbi.nlm.nih.gov/Blast.cgi?PROGRAM=blastp&PAGE_TYPE=BlastSearch&QUERY=${accession}` },
  ].filter((l) => !!l);
}

/**
 * @param {NonNullable<Awaited<ReturnType<typeof geneCalled>>>} hit @param {string} q @param {string} sp
 * @param {ReturnType<typeof proteinOf> | null} p @returns {Finding}
 */
function geneFinding({ gene, also }, q, sp, p) {
  const { d, symbol, full, how } = gene;
  const id = String(d.uid);
  const url = `https://www.ncbi.nlm.nih.gov/gene/${id}`;
  const text = line(d.summary).replace(/\s*\[(?:provided|supplied) by [^\]]*\]\.?$/i, "") || p?.does || "";
  return {
    id: `gene:${id}`,
    kind: "target",
    title: symbol,
    by: capital(full),
    ...(how === 1 ? { alias: `“${q}” is an alias. The official symbol is ${symbol}.` } : {}),
    ...(also.length ? { also } : {}),
    names: otherNames([...gene.aliases, ...gene.others], [symbol, full, q]),
    text,
    facts: [SPECIES[sp]?.[0] ?? capital(line(d.organism?.commonname) || line(d.organism?.scientificname)), d.maplocation || d.chromosome ? `Chromosome ${line(d.maplocation || d.chromosome)}` : "", p?.length ? count(p.length, "amino acid") : "", p?.structures ? count(p.structures, "3D structure") : ""].filter(Boolean),
    url,
    source: "NCBI Gene",
    links: geneLinks(symbol, sp, { id, accession: p?.accession }),
    capture: { mode: "page", url, kind: "target", title: full && plain(full) !== plain(symbol) ? `${symbol} (${full})` : symbol, summary: text || null, ids: { ncbigene: id, ...(p ? { uniprot: p.accession } : {}) }, site: "NCBI Gene" },
  };
}

/** A protein NCBI Gene has no gene for in the organisms here (a virus's, say). @param {ReturnType<typeof proteinOf>} p @returns {Finding} */
function proteinFinding(p) {
  const url = `https://www.uniprot.org/uniprotkb/${p.accession}`;
  return {
    id: `protein:${p.accession}`,
    kind: "target",
    title: p.gene || p.name,
    by: p.name,
    text: p.does,
    facts: [p.organism, p.length ? count(p.length, "amino acid") : "", p.structures ? count(p.structures, "3D structure") : ""].filter(Boolean),
    url,
    source: "UniProt",
    links: [{ name: "UniProt", url }, { name: "AlphaFold", url: `https://alphafold.ebi.ac.uk/entry/${p.accession}` }, { name: "BLAST", url: `https://blast.ncbi.nlm.nih.gov/Blast.cgi?PROGRAM=blastp&PAGE_TYPE=BlastSearch&QUERY=${p.accession}` }],
    capture: { mode: "page", url, kind: "target", title: p.gene && p.name ? `${p.gene} (${p.name})` : p.gene || p.name, summary: p.does || null, ids: { uniprot: p.accession }, site: "UniProt" },
  };
}

// ---------------------------------------------------------------------------
// Drugs and compounds
// ---------------------------------------------------------------------------

const MOLECULE = "molecule_chembl_id,pref_name,max_phase,molecule_type,first_approval,withdrawn_flag";

/** How far it got. ChEMBL counts 4 as approved, and gives -1 or nothing where it can't say. @param {any} m */
function phaseOf(m) {
  const p = Number(m.max_phase);
  if (m.withdrawn_flag) return "Withdrawn from a market";
  if (p === 4) return m.first_approval ? `Approved, first in ${m.first_approval}` : "Approved";
  if (p >= 1) return `Phase ${p} at most`;
  return p > 0 ? "Early phase 1 at most" : "Not in trials that ChEMBL knows of";
}

/** ChEMBL's names are in capitals: "PEMBROLIZUMAB" is Pembrolizumab, and a code such as MK-8353 stays as it is. @param {any} m */
const drugName = (m) => (m.pref_name ? line(m.pref_name).split(" ").map((w, i) => (/\d/.test(w) ? w : i ? w.toLowerCase() : capital(w.toLowerCase()))).join(" ") : String(m.molecule_chembl_id));

/** @param {any} m @param {string[]} acts how it works, in ChEMBL's words @param {string} [q] @param {string} [first] a fact to say first @returns {Finding} */
function drugFinding(m, acts, q = "", first = "") {
  const id = String(m.molecule_chembl_id);
  const name = drugName(m);
  const url = `https://www.ebi.ac.uk/chembl/explore/compound/${id}`;
  const how = [...new Set(acts.map(line).filter(Boolean))];
  const known = !!m.pref_name;
  const type = line(m.molecule_type);
  return {
    id: `drug:${id}`,
    kind: Number(m.max_phase) > 0 ? "drug" : "compound",
    title: name,
    by: how.slice(0, 3).join("; ") || (type && type !== "Unknown" ? capital(type.toLowerCase()) : "Compound"),
    ...(q && known && !plain(name).includes(plain(q)) ? { alias: `“${q}” is another name for ${name}.` } : {}),
    names: otherNames(list(m.molecule_synonyms).map((s) => s.molecule_synonym).filter((n) => !/,/.test(n)), [name, q]),
    facts: [first, phaseOf(m), how.length && type && type !== "Unknown" ? capital(type.toLowerCase()) : ""].filter(Boolean),
    url,
    source: "ChEMBL",
    links: [
      { name: "ChEMBL", url },
      { name: "PubChem", url: `https://pubchem.ncbi.nlm.nih.gov/#query=${enc(name)}` },
      ...(Number(m.max_phase) === 4 ? [{ name: "Label (DailyMed)", url: `https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=${enc(name)}` }] : []),
    ],
    capture: { mode: "page", url, kind: Number(m.max_phase) > 0 ? "drug" : "compound", title: name, summary: how.length ? `${how.join("; ")}. ${phaseOf(m)}.` : `${phaseOf(m)}.`, ids: { chembl: id }, site: "ChEMBL" },
  };
}

// ChEMBL is asked in two ways. Its search index answers in a second, and is what its own website uses; but it isn't
// documented, so it may change. Its documented service holds the same, and has been seen to take half a minute or to
// give up. So the index is asked first, and the service when the index doesn't answer.

/** @template T @param {Asker} on @param {() => Promise<T>} index @param {() => Promise<T>} service @returns {Promise<T>} */
const either = (on, index, service) =>
  index().catch((e) => {
    if (on.signal?.aborted) throw e;
    return service();
  });

const FIELDS = [...MOLECULE.split(","), "molecule_synonyms.molecule_synonym", "molecule_synonyms.syn_type", "molecule_hierarchy.parent_chembl_id"];
const PARENT = MOLECULE.split(",").map((f) => `parent_molecule.${f}`);
const MECHANISMS = "chembl_mechanism_by_parent_target";
const ids = (/** @type {any[]} */ rows) => [...new Set(rows.map((x) => x.molecule_chembl_id))];

/**
 * How molecules act, by molecule, and what the index says about each of them.
 * @typedef {{ acts: string[], phase: number, m?: any }} Acting
 * @param {{ id: string, act: unknown, phase?: unknown, m?: any }[]} rows @returns {Map<string, Acting>}
 */
function byMolecule(rows) {
  /** @type {Map<string, Acting>} */
  const by = new Map();
  for (const { id, act, phase, m } of rows) {
    if (!id) continue;
    const had = by.get(id) ?? { acts: [], phase: -1, m };
    // ChEMBL ends it with the kind of action, "other" where it has no word for it.
    if (act && !/^unknown$/i.test(String(act))) had.acts.push(String(act).replace(/ other$/i, ""));
    had.phase = Math.max(had.phase, Number(phase) || 0);
    by.set(id, had);
  }
  return by;
}

/** @param {Asker} on @param {object} query @param {string[]} [more] */
async function indexed(on, query, more = []) {
  const { rows } = await on.index(MECHANISMS, { size: 300, _source: ["mechanism_of_action.mechanism_of_action", ...PARENT, ...more], query });
  return { rows, by: byMolecule(rows.map((x) => ({ id: x.parent_molecule?.molecule_chembl_id, act: x.mechanism_of_action?.mechanism_of_action, phase: x.parent_molecule?.max_phase, m: x.parent_molecule }))) };
}

/** @param {Asker} on @param {string} filter */
async function mechanisms(on, filter) {
  const r = await on.json(`${CHEMBL}/mechanism.json?${filter}&limit=200&only=molecule_chembl_id,parent_molecule_chembl_id,mechanism_of_action,action_type,max_phase`);
  return byMolecule(list(r.mechanisms).map((m) => ({ id: m.parent_molecule_chembl_id || m.molecule_chembl_id, act: m.mechanism_of_action, phase: m.max_phase })));
}

/** How these molecules act. Not knowing it is no reason to leave them out. @param {Asker} on @param {string[]} molecules @returns {Promise<Map<string, Acting>>} */
const actsOf = (on, molecules) =>
  either(on, async () => (await indexed(on, { terms: { "mechanism_of_action.parent_molecule_chembl_id": molecules } })).by, () => mechanisms(on, `parent_molecule_chembl_id__in=${molecules.join(",")}`)).catch(() => new Map());

/** @param {Asker} on @param {string[]} molecules */
const moleculesAt = async (on, molecules) => list((await on.json(`${CHEMBL}/molecule.json?molecule_chembl_id__in=${molecules.join(",")}&limit=20&only=${MOLECULE}`)).molecules);

/** One molecule by its number. @param {Asker} on @param {string} id @returns {Promise<any>} */
const moleculeAt = (on, id) => either(on, async () => (await on.index("chembl_molecule", { size: 1, _source: FIELDS, query: { term: { molecule_chembl_id: id } } })).rows[0], async () => (await moleculesAt(on, [id]))[0]);

/** The molecule that goes by this name. One that only resembles it isn't an answer. @param {Asker} on @param {string} q @returns {Promise<{ finding: Finding, exact: boolean, sold: boolean } | null>} `sold`: an approved drug's trade name. */
async function drugCalled(on, q) {
  const want = plain(q);
  if (want.length < 3) return null;
  const said = { type: "phrase", query: q, fields: ["pref_name*", "molecule_synonyms.molecule_synonym*"] };
  const whole = (/** @type {string} */ field, /** @type {number} */ boost) => ({ term: { [field]: { value: q.toUpperCase(), boost } } });
  const molecules = await either(
    on,
    async () => (await on.index("chembl_molecule", { size: 20, _source: FIELDS, query: { bool: { should: [whole("pref_name", 50), whole("molecule_synonyms.molecule_synonym", 20), { multi_match: said }] } } })).rows,
    async () => list((await on.json(`${CHEMBL}/molecule/search.json?q=${enc(q)}&limit=5&only=${MOLECULE},molecule_synonyms`)).molecules),
  );
  const named = molecules
    .map((m) => ({ m, exact: plain(m.pref_name) === want, called: list(m.molecule_synonyms).some((s) => plain(s.molecule_synonym) === want) }))
    .filter((x) => x.exact || x.called)
    .sort((a, b) => Number(b.exact) - Number(a.exact) || (Number(b.m.max_phase) || 0) - (Number(a.m.max_phase) || 0));
  if (!named.length) return null;
  const { m, exact } = named[0];
  const sold = Number(m.max_phase) === 4 && list(m.molecule_synonyms).some((s) => s.syn_type === "TRADE_NAME" && plain(s.molecule_synonym) === want);
  return { finding: await drugWith(on, m, q), exact, sold };
}

/** A salt acts as the molecule it's a salt of. @param {Asker} on @param {any} m @param {string} [q] */
async function drugWith(on, m, q = "") {
  const parent = m.molecule_hierarchy?.parent_chembl_id || m.molecule_chembl_id;
  return drugFinding(m, (await actsOf(on, [parent])).get(parent)?.acts ?? [], q);
}

/** The drugs known to work through a protein, the furthest along first. @param {Asker} on @param {string} accession */
async function drugsFor(on, accession) {
  /** @type {{ by: Map<string, Acting>, targets: any[] }} */
  const { by, targets } = await either(
    on,
    async () => {
      const r = await indexed(on, { term: { "target.target_components.accession": accession } }, ["target.target_chembl_id", "target.target_type"]);
      return { by: r.by, targets: r.rows.map((x) => x.target ?? {}) };
    },
    async () => {
      const t = list((await on.json(`${CHEMBL}/target.json?target_components__accession=${accession}&limit=50&only=target_chembl_id,target_type`)).targets);
      return { by: t.length ? await mechanisms(on, `target_chembl_id__in=${t.map((x) => x.target_chembl_id).join(",")}`) : new Map(), targets: t };
    },
  );
  const top = [...by].sort((a, b) => b[1].phase - a[1].phase).slice(0, 6);
  if (!top.length) return { items: [], total: 0 };
  const bare = top.filter(([, a]) => !a.m).map(([id]) => id);
  const info = new Map((bare.length ? await moleculesAt(on, bare) : []).map((m) => [m.molecule_chembl_id, m]));
  const own = targets.find((x) => x.target_type === "SINGLE PROTEIN") ?? targets[0];
  return {
    items: top.map(([id, { acts, phase, m }]) => drugFinding(m ?? info.get(id) ?? { molecule_chembl_id: id, max_phase: phase }, acts)),
    total: by.size,
    more: `https://www.ebi.ac.uk/chembl/explore/target/${own.target_chembl_id}`,
  };
}

/** The drugs approved or tested for a disease, the furthest along first. @param {Asker} on @param {string} mesh */
async function drugsAgainst(on, mesh) {
  /** @type {{ rows: { m: any, phase: number }[], total: number }} */
  const { rows, total } = await either(
    on,
    async () => {
      const r = await on.index("chembl_drug_indication_by_parent", { size: 6, _source: ["drug_indication.max_phase_for_ind", ...PARENT], query: { term: { "drug_indication.mesh_id": mesh } }, sort: [{ "drug_indication.max_phase_for_ind": "desc" }, { "parent_molecule.max_phase": "desc" }] });
      return { rows: r.rows.map((x) => ({ m: x.parent_molecule ?? {}, phase: Number(x.drug_indication?.max_phase_for_ind) })), total: r.total };
    },
    async () => {
      const r = await on.json(`${CHEMBL}/drug_indication.json?mesh_id=${mesh}&order_by=-max_phase_for_ind&limit=6&only=parent_molecule_chembl_id,max_phase_for_ind`);
      const found = list(r.drug_indications);
      const info = found.length ? await moleculesAt(on, found.map((x) => x.parent_molecule_chembl_id)) : [];
      return { rows: found.flatMap((x) => info.filter((m) => m.molecule_chembl_id === x.parent_molecule_chembl_id).map((m) => ({ m, phase: Number(x.max_phase_for_ind) }))), total: Number(r.page_meta?.total_count) || found.length };
    },
  );
  if (!rows.length) return { items: [], total: 0 };
  const acts = await actsOf(on, ids(rows.map((x) => x.m)));
  // How far it got for this disease comes first: a drug approved for one may only be in trials for another.
  const reached = (/** @type {number} */ p) => (p === 4 ? "Approved for this disease" : p >= 1 ? `Phase ${p} for this disease` : p > 0 ? "Early phase 1 for this disease" : "");
  return { items: rows.map(({ m, phase }) => drugFinding(m, acts.get(m.molecule_chembl_id)?.acts ?? [], "", reached(phase))), total };
}

// ---------------------------------------------------------------------------
// Diseases
// ---------------------------------------------------------------------------

/** MeSH's branches for diseases (C), mental disorders (F03) and symptoms of behavior such as depression (F01.145.126). */
const DISEASE = /^(?:C\d|F03|F01\.145\.126)/;

/** @typedef {{ mesh: string, title: string, names: string[], text: string }} Disease */

/** What MeSH says, if it's a disease. @param {any} d @returns {Disease | null} */
function diseaseOf(d) {
  const names = list(d?.ds_meshterms).map(line);
  if (!names[0] || !list(d.ds_idxlinks).some((l) => DISEASE.test(String(l.treenum)))) return null;
  // Its number in the database is a letter's code, then MeSH's own number: 68000690 is D000690, 2103261 a longer one.
  const uid = String(d.uid);
  const mesh = /^68\d{6}$/.test(uid) ? `D${uid.slice(2)}` : "";
  // MeSH turns names around for its index: "Sclerosis, Amyotrophic Lateral".
  return { mesh, title: names[0], names: names.filter((n) => !n.includes(",")), text: line(d.ds_scopenote) };
}

/**
 * The disease that goes by these words: by any name MeSH has for it, or by one MedGen has, which knows more short
 * names ("ALS") and says which MeSH term is meant.
 * @param {Asker} on @param {string} q @returns {Promise<Disease | null>}
 */
async function diseaseCalled(on, q) {
  const want = plain(q);
  if (want.length < 2) return null;
  const said = q.replace(/["\\]/g, " ").trim();
  const first = await on.search("mesh", `"${said}"[MeSH Terms]`, 3);
  for (const d of await on.about("mesh", first.ids)) if (list(d.ds_meshterms).some((n) => plain(n) === want)) return diseaseOf(d);
  const { ids: near } = await on.search("medgen", wordsIn(q) > 1 ? `"${said}"` : `"${said}"[Acronym] OR "${said}"[ExactTitle] OR "${said}"[Title]`, 10);
  for (const d of await on.about("medgen", near)) {
    if (!/^(?:Disease or Syndrome|Neoplastic Process|Mental or Behavioral Dysfunction)$/.test(d.semantictype?.value)) continue;
    const names = [...String(d.conceptmeta ?? "").matchAll(/<Name ([^>]*)>([^<]*)<\/Name>/g)].map((m) => ({ of: m[1], name: line(m[2]) }));
    if (!names.some((n) => plain(n.name) === want)) continue;
    const mesh = names.map((n) => (/SAB="MSH"/.test(n.of) ? /SDUI="(D\d+)"/.exec(n.of)?.[1] : "")).find(Boolean) ?? "";
    return { mesh, title: line(d.title), names: names.map((n) => n.name).filter((n) => !n.includes(",")), text: line(String(d.definition?.value ?? "").replace(/\\n/g, " ")) };
  }
  return null;
}

/** @param {Disease} d @param {string} q @returns {Finding} */
function diseaseFinding({ mesh, title, names, text }, q) {
  const medgen = `https://www.ncbi.nlm.nih.gov/medgen/?term=${enc(`"${title}"`)}`;
  const url = mesh ? `https://meshb.nlm.nih.gov/record/ui?ui=${mesh}` : medgen;
  return {
    id: `disease:${mesh || plain(title)}`,
    kind: "ontology_term",
    title,
    by: "Disease or condition",
    ...(plain(title) === plain(q) ? {} : { alias: `“${q}” is another name for it.` }),
    names: otherNames(names, [title, q]),
    text,
    facts: mesh ? [`MeSH ${mesh}`] : [],
    url,
    source: mesh ? "MeSH" : "MedGen",
    links: [...(mesh ? [{ name: "MeSH", url }] : []), { name: "MedGen", url: medgen }, { name: "Open Targets", url: `https://platform.opentargets.org/search?q=${enc(title)}` }],
    capture: { mode: "page", url, kind: "ontology_term", title, summary: text || null, ids: mesh ? { mesh } : {}, site: mesh ? "MeSH" : "MedGen" },
  };
}

// ---------------------------------------------------------------------------
// What a short name stands for
// ---------------------------------------------------------------------------

/** One short word, as "ckd", "5-FU" or "NAFLD" are, and not a name such as "Gleevec". */
const isShort = (/** @type {string} */ q) => /^(?=.*[a-z].*[a-z])[a-z\d-]{2,8}$/i.test(q) && (q.length <= 5 || /\d|[A-Z].*[A-Z]/.test(q));

/**
 * The words before "(CKD)" that it stands for, or "". Its letters are found from the last to the first, and the first one
 * has to begin a word (Schwartz and Hearst, 2003: https://psb.stanford.edu/psb-online/proceedings/psb03/schwartz.pdf).
 * @param {string} short @param {string} before
 */
export function longForm(short, before) {
  const words = before.trim().split(/\s+/).slice(-Math.min(short.length + 5, short.length * 2)).join(" ");
  const text = words.toLowerCase();
  const want = short.toLowerCase().replace(/[^a-z\d]/g, "");
  let at = text.length;
  for (let i = want.length - 1; i >= 0; i--) {
    do at--;
    while (at >= 0 && (text[at] !== want[i] || (i === 0 && at > 0 && /[a-z\d]/.test(text[at - 1]))));
    if (at < 0) return "";
  }
  const long = words.slice(at);
  return long.length > short.length + 1 && !/[()[\];:]/.test(long) ? long : "";
}

const capitals = (/** @type {string} */ s) => (s.match(/[A-Z]/g) ?? []).length;

/** How many papers are read for it, and how many have to agree. */
const READ = 60;
const AGREE = 3;

/**
 * What a short name stands for in the papers that spell it out, the most common first. PubMed says only what people
 * mean by it: what the thing is, its own database says.
 * @param {Asker} on @param {string} q @returns {Promise<string[]>}
 */
async function spelledOut(on, q) {
  const { ids } = await on.search("pubmed", `"${q}"[tiab] AND hasabstract`, READ);
  if (!ids.length) return [];
  const papers = (await (await on.ncbi("efetch", { db: "pubmed", id: ids.join(","), rettype: "abstract", retmode: "text" })).text()).split(/\n\n\n(?=\d+\. )/);
  /** @type {Map<string, { n: number, as: Map<string, { n: number, text: string }> }>} */
  const said = new Map();
  for (const paper of papers) {
    const text = paper.replace(/\s+/g, " ");
    const own = new Map();
    for (const m of text.matchAll(/\(([\w-]{2,10})[),;]/g)) {
      if (plain(m[1]) !== plain(q) && plain(m[1]) !== `${plain(q)}s`) continue;
      const long = longForm(q, text.slice(Math.max(0, m.index - 150), m.index));
      if (long) own.set(sameName(long), long);
    }
    for (const [key, long] of own) {
      const x = said.get(key) ?? { n: 0, as: new Map() };
      x.n++;
      const as = x.as.get(long.toLowerCase()) ?? { n: 0, text: long };
      // "Coronary" only begins a sentence, and "Duchenne" is a name: the writing with the fewest capitals tells which.
      x.as.set(long.toLowerCase(), { n: as.n + 1, text: capitals(long) < capitals(as.text) ? long : as.text });
      said.set(key, x);
    }
  }
  return [...said.values()]
    .filter((x) => x.n >= AGREE)
    .sort((a, b) => b.n - a.n)
    .slice(0, 3)
    .map((x) => [...x.as.values()].sort((a, b) => b.n - a.n)[0].text);
}

// ---------------------------------------------------------------------------
// Papers, trials, assays, data sets, variants
// ---------------------------------------------------------------------------

const isoOf = (/** @type {unknown} */ s) => /^(\d{4})[/-](\d{2})[/-](\d{2})/.exec(String(s ?? ""))?.slice(1, 4).join("-") ?? null;

/** @param {any} d what PubMed says @returns {Finding} */
export function paperFinding(d) {
  const id = String(d.uid);
  const of = (/** @type {string} */ t) => line(list(d.articleids).find((a) => a.idtype === t)?.value);
  const doi = of("doi").toLowerCase();
  const pmcid = /PMC\d+/.exec(of("pmc"))?.[0] ?? "";
  const types = list(d.pubtype).map(String);
  const url = `https://pubmed.ncbi.nlm.nih.gov/${id}/`;
  const people = list(d.authors).filter((a) => a.authtype !== "Investigator").map((a) => ({ name: line(a.name), group: a.authtype === "CollectiveName" }));
  const authors = people.map((a) => a.name);
  // A chapter or a report has the book's title.
  const title = (line(d.title) || line(d.booktitle)).replace(/^\[(.+)\]\.?$/, "$1").replace(/(?<!\.)\.$/, "") || `PMID ${id}`;
  const short = line(d.source) || line(d.publishername);
  const published = isoOf(d.sortpubdate) ?? /^\d{4}/.exec(d.pubdate ?? "")?.[0] ?? null;
  const kind = types.includes("Preprint") ? "preprint" : "paper";
  const sort = ["Meta-Analysis", "Systematic Review", "Randomized Controlled Trial", "Review", "Clinical Trial", "Practice Guideline", "Case Reports", "Preprint"].find((t) => types.includes(t));
  const taken = types.includes("Retracted Publication") ? "Retracted" : types.includes("Retraction of Publication") ? "A retraction notice" : types.includes("Expression of Concern") ? "An expression of concern" : "";
  return {
    id: `paper:${id}`,
    kind,
    title,
    by: [authors.length > 2 ? `${authors[0]} et al.` : authors.join(" and "), short, (d.pubdate ?? "").slice(0, 4)].filter(Boolean).join(" · "),
    facts: [sort ? capital(sort.toLowerCase()) : "", pmcid ? "Free full text" : ""].filter(Boolean),
    ...(taken ? { warn: taken } : {}),
    url,
    source: "PubMed",
    links: [
      { name: "PubMed", url },
      ...(pmcid ? [{ name: "Free full text", url: `https://pmc.ncbi.nlm.nih.gov/articles/${pmcid}/` }] : []),
      ...(doi ? [{ name: "Journal page", url: `https://doi.org/${doi.split("/").map(enc).join("/")}` }] : []),
    ],
    capture: { mode: "page", url, kind, title, ids: { pmid: id, ...(doi ? { doi } : {}), ...(pmcid ? { pmcid } : {}) }, authors, journal: line(d.fulljournalname) || short || null, published, site: "PubMed" },
    paper: { pmid: id, doi, pmcid, title, people, journal: line(d.fulljournalname), short, date: line(d.pubdate), iso: published, volume: line(d.volume), issue: line(d.issue), pages: line(d.pages) || line(d.elocationid).replace(/^doi:.*$/i, ""), kind },
  };
}

/** The papers' abstracts by PMID, with their headings ("Methods: …"). @param {Asker} on @param {string[]} pmids */
export async function abstractsOf(on, pmids) {
  const xml = await (await on.ncbi("efetch", { db: "pubmed", id: pmids.join(","), retmode: "xml" })).text();
  /** @type {Record<string, string>} */
  const found = {};
  for (const one of xml.split(/<Pubmed(?:Book)?Article>/).slice(1)) {
    const pmid = /<PMID[^>]*>(\d+)<\/PMID>/.exec(one)?.[1];
    if (pmid) found[pmid] = abstractIn(one);
  }
  return found;
}

/** @param {string} xml one paper's record */
function abstractIn(xml) {
  const own = /<Abstract>([\s\S]*?)<\/Abstract>/.exec(xml)?.[1] ?? "";
  return [...own.matchAll(/<AbstractText([^>]*)>([\s\S]*?)<\/AbstractText>/g)]
    .map(([, a, t]) => {
      const head = /Label="([^"]+)"/.exec(a)?.[1];
      const text = line(t.replace(/<[^>]+>/g, ""));
      return head && text ? `${capital(line(head).toLowerCase())}: ${text}` : text;
    })
    .filter(Boolean)
    .join("\n");
}

/** @param {Asker} on @param {string} term @param {number} [max] */
async function papers(on, term, max = 5) {
  const { ids, total } = await on.search("pubmed", term, max);
  return { items: (await on.about("pubmed", ids)).map(paperFinding), total, more: `https://pubmed.ncbi.nlm.nih.gov/?term=${enc(term)}` };
}

const TRIAL_FIELDS = "NCTId,BriefTitle,OverallStatus,Phase,LeadSponsorName,Condition,InterventionName,StartDate,EnrollmentCount,BriefSummary";
const spaced = (/** @type {unknown} */ s) => capital(line(s).replace(/_/g, " ").toLowerCase());

/** @param {any} s a study, as ClinicalTrials.gov gives it @returns {Finding} */
export function trialFinding(s) {
  const p = s.protocolSection ?? {};
  const id = String(p.identificationModule?.nctId);
  const said = String(p.statusModule?.overallStatus ?? "");
  const status = { UNKNOWN: "Status unknown", ACTIVE_NOT_RECRUITING: "Active, not recruiting" }[said] ?? spaced(said);
  const phases = list(p.designModule?.phases).filter((x) => x !== "NA").map((x) => String(x).replace("EARLY_PHASE1", "early 1").replace("PHASE", ""));
  const phase = phases.length ? `Phase ${phases.join("/")}` : "";
  const n = Number(p.designModule?.enrollmentInfo?.count) || 0;
  const sponsor = line(p.sponsorCollaboratorsModule?.leadSponsor?.name);
  const url = `https://clinicaltrials.gov/study/${id}`;
  const title = line(p.identificationModule?.briefTitle) || id;
  const text = line(p.descriptionModule?.briefSummary);
  return {
    id: `trial:${id}`,
    kind: "trial",
    title,
    by: [id, sponsor].filter(Boolean).join(" · "),
    text,
    facts: [status, phase, n ? count(n, "participant") : ""].filter(Boolean),
    url,
    source: "ClinicalTrials.gov",
    links: [{ name: "ClinicalTrials.gov", url }],
    capture: { mode: "page", url, kind: "trial", title, summary: text || null, ids: { nct: id }, producer: sponsor || null, published: line(p.statusModule?.startDateStruct?.date) || null, site: "ClinicalTrials.gov", facts: { ...(status ? { status } : {}), ...(phase ? { phase } : {}), ...(n ? { enrollment: String(n) } : {}) } },
  };
}

/** @param {Asker} on @param {string} q */
async function trials(on, q) {
  const term = line(q.replace(/\[[^\]]*\]/g, " ").replace(/[()"“”]/g, " "));
  const r = await on.json(`${SOURCES.trials.at}/api/v2/studies?query.term=${enc(term)}&pageSize=3&countTotal=true&fields=${TRIAL_FIELDS}`);
  return { items: list(r.studies).map(trialFinding), total: Number(r.totalCount) || 0, more: `https://clinicaltrials.gov/search?term=${enc(term)}` };
}

/** @param {any} d what PubChem BioAssay says @returns {Finding} */
export function assayFinding(d) {
  const id = String(d.aid ?? d.uid);
  const url = `https://pubchem.ncbi.nlm.nih.gov/bioassay/${id}`;
  const tested = Number(d.totalsidcount) || 0;
  const active = /^\d+$/.test(String(d.activesidcount ?? "")) ? Number(d.activesidcount) : null; // empty: not said, which isn't none
  const from = line(d.currentsourcename);
  const about = String(d.assaydescription ?? "").split("_||_").map((x) => line(x).replace(/^(?:Title|Abstract):\s*/, "")).filter(Boolean);
  const title = line(d.assayname) || `Assay ${id}`;
  return {
    id: `assay:${id}`,
    kind: "dataset",
    title,
    by: [`AID ${id}`, from].filter(Boolean).join(" · "),
    text: about.join("\n"),
    facts: [!tested ? "" : active === null ? `${tested.toLocaleString("en-US")} tested` : `${active.toLocaleString("en-US")} of ${tested.toLocaleString("en-US")} active`, line(d.activityoutcomemethod)].filter(Boolean),
    url,
    source: "PubChem BioAssay",
    links: [{ name: "PubChem", url }],
    capture: { mode: "page", url, kind: "dataset", title, summary: about.join("\n") || null, ids: { pubchem_aid: id }, producer: from || null, published: isoOf(d.depositdate), site: "PubChem BioAssay", media: "Assay" },
  };
}

/** @param {Asker} on @param {string} term */
async function assays(on, term) {
  const { ids, total, missing } = await on.search("pcassay", term, 3);
  // For a phrase it doesn't have, PubChem answers with whatever holds one of its words.
  if (missing && missing === term.split(" OR ").length) return { items: [], total: 0 };
  return { items: (await on.about("pcassay", ids)).map(assayFinding), total, more: `https://www.ncbi.nlm.nih.gov/pcassay/?term=${enc(term)}` };
}

/** @param {any} d what GEO says @returns {Finding} */
export function datasetFinding(d) {
  const id = line(d.accession);
  const url = `https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=${enc(id)}`;
  const n = Number(d.n_samples) || 0;
  const title = line(d.title) || id;
  const text = line(d.summary);
  return {
    id: `dataset:${id}`,
    kind: "dataset",
    title,
    by: [id, line(d.taxon)].filter(Boolean).join(" · "),
    text,
    facts: [n ? count(n, "sample") : "", line(d.gdstype).split(";")[0]].filter(Boolean),
    url,
    source: "GEO",
    links: [{ name: "GEO", url }],
    capture: { mode: "page", url, kind: "dataset", title, summary: text || null, ids: { geo: id }, published: isoOf(d.pdat), site: "GEO" },
  };
}

/** GEO lists the newest first, whatever's asked: so the words have to be in the title, when any title has them. @param {Asker} on @param {string[]} names */
async function datasets(on, names) {
  const all = (/** @type {string} */ field) => `(${names.map((n) => (names.length > 1 ? `"${n}"${field}` : n.split(" ").map((w) => `${w}${field}`).join(" AND "))).join(" OR ")}) AND gse[ETYP]`;
  let term = all("[Title]");
  let { ids, total } = await on.search("gds", term, 3);
  if (!total) ({ ids, total } = await on.search("gds", (term = all("")), 3));
  return { items: (await on.about("gds", ids)).map(datasetFinding), total, more: `https://www.ncbi.nlm.nih.gov/gds/?term=${enc(term)}` };
}

/** @type {Readonly<Record<string, string>>} */
const AMINO = Object.freeze({ Ala: "A", Arg: "R", Asn: "N", Asp: "D", Cys: "C", Gln: "Q", Glu: "E", Gly: "G", His: "H", Ile: "I", Leu: "L", Lys: "K", Met: "M", Phe: "F", Pro: "P", Ser: "S", Thr: "T", Trp: "W", Tyr: "Y", Val: "V", Ter: "*" });

/** @param {any} d what dbSNP says @param {string} rs @returns {Finding} */
export function variantFinding(d, rs) {
  const url = `https://www.ncbi.nlm.nih.gov/snp/${rs}`;
  const genes = list(d.genes).map((g) => line(g.name)).filter(Boolean);
  const said = line(d.clinical_significance).split(",").filter(Boolean).map((s) => s.replace(/-/g, " "));
  const often = line(list(d.global_mafs).find((m) => m.study === "ALFA")?.freq ?? list(d.global_mafs).find((m) => m.study === "1000Genomes_30X")?.freq);
  const f = /^([ACGT-]+)=([\d.]+)/.exec(often);
  const rate = f ? Number(f[2]) : NaN;
  const text = [genes.length ? `A variant in ${genes.join(", ")}.` : "", said.length ? `ClinVar lists it as ${said.join(", ")}. For links to common diseases, see the GWAS Catalog.` : ""].filter(Boolean).join(" ");
  // The change in the protein, in the letters people say it in (R47H), as its first transcript has it.
  const changes = [...String(d.docsum ?? "").matchAll(/(NP_[\d.]+):p\.([A-Z][a-z]{2})(\d+)([A-Z][a-z]{2})(?![a-z])/g)];
  const protein = [...new Set(changes.filter((c) => c[1] === changes[0][1] && AMINO[c[2]] && AMINO[c[4]] && c[2] !== c[4]).map((c) => `${AMINO[c[2]]}${c[3]}${AMINO[c[4]]}`))].slice(0, 3).join(", ");
  return {
    id: `variant:${rs}`,
    kind: "webpage",
    title: rs,
    by: genes.length ? `Variant in ${genes.slice(0, 3).join(", ")}` : "Variant",
    text,
    facts: [protein, d.chr ? `Chromosome ${line(d.chr)}` : "", Number.isFinite(rate) ? `${f?.[1]} frequency ${(rate * 100).toLocaleString("en-US", { maximumSignificantDigits: 2 })}%` : ""].filter(Boolean),
    url,
    source: "dbSNP",
    links: [
      { name: "dbSNP", url },
      { name: "ClinVar", url: `https://www.ncbi.nlm.nih.gov/clinvar/?term=${rs}` },
      { name: "gnomAD", url: `https://gnomad.broadinstitute.org/variant/${rs}` },
      { name: "GWAS Catalog", url: `https://www.ebi.ac.uk/gwas/variants/${rs}` },
    ],
    capture: { mode: "page", url, kind: "webpage", title: genes.length ? `${rs} (${genes.slice(0, 3).join(", ")})` : rs, summary: text || null, ids: {}, site: "dbSNP" },
  };
}

// ---------------------------------------------------------------------------
// The data of the Common Fund programs (CFDE)
// ---------------------------------------------------------------------------

/** What the Workbench has pages for that is a thing with a name, and what that is here; of two by one name, the first here: "ALS" is a disease before it is a gene. @type {Readonly<Record<string, [kind: string, label: string]>>} */
const CFDE_THINGS = Object.freeze({
  disease: ["ontology_term", "Disease"], compound: ["compound", "Compound"], metabolite: ["compound", "Metabolite"], gene: ["target", "Gene"], protein: ["target", "Protein"],
  anatomy: ["ontology_term", "Anatomy"], phenotype: ["ontology_term", "Phenotype"], glycan: ["compound", "Glycan"],
});
/** The data itself, in the order people look for it. Genes and the like are left out: most of them are only tied to what was typed. */
const CFDE_DATA = /** @type {const} */ ([["project", "project"], ["file", "file"], ["biosample", "biosample"], ["subject", "subject"], ["gene_set", "gene set"]]);
const ofTypes = (/** @type {string[]} */ types) => types.map((t) => `type:${t}`).join(" OR ");

/** @param {string} q @param {string} [type] */
const workbenchPage = (q, type) => `${SOURCES.cfde.at}/data/processed/search/${enc(q)}${type ? `/${type}` : ""}`;

/** Every name of a thing there: its synonyms are a list written out as text. @param {any} d @returns {string[]} */
function cfdeNames(d) {
  /** @type {unknown} */
  let more = [];
  try {
    more = JSON.parse(String(d.a_synonyms || "[]"));
  } catch {
    /* only its label, then */
  }
  return [line(d.a_label), ...list(more).map(line)].filter(Boolean);
}

/** What a project is about, in a line: many are called only by a number. @param {any} d */
function cfdeTitle(d) {
  const label = line(d.a_label);
  if (/[a-z].* .*[a-z]/i.test(label)) return label;
  // Its first sentence, without the heading some begin with ("BACKGROUND: ...").
  const first = line(d.a_description).replace(/^(?:background|goals?|objectives?|introduction|abstract|summary)\s*[:.]\s*/i, "").split(/(?<=[a-z)\]]{2}[.?!])\s/i)[0];
  const short = first.length > 130 ? `${first.slice(0, 130).replace(/\s+\S*$/, "")}…` : first.replace(/\.$/, "");
  return capital(short) || label;
}

/** @param {any} d what the Workbench says @returns {Finding} */
export function cfdeFinding(d) {
  const type = String(d.type);
  const url = `${SOURCES.cfde.at}/data/processed/entity/${enc(type)}/${enc(String(d.slug || d.id))}`;
  const label = line(d.a_label);
  const text = line(d.a_description);
  const program = line(d.m2o_dcc?.a_label);
  const thing = CFDE_THINGS[type];
  const kind = thing ? thing[0] : type === "gene_set" ? "geneset" : "dataset";
  const title = thing ? (kind === "target" ? label : capital(label)) : type === "gene_set" ? label.replace(/_/g, " ") : cfdeTitle(d);
  const entrez = /^\d+$/.test(d.a_entrez ?? "") ? String(d.a_entrez) : "";
  const pubchem = /^PUBCHEM:(\d+)$/i.exec(d.a_pubchem ?? "")?.[1] ?? "";
  // It writes UBERON:0002113 as UBERON:2113 in places.
  const term = [d.a_id, d.a_uberon].map((x) => /^(DOID|HP|UBERON|MONDO):(\d+)$/.exec(String(x ?? ""))).filter((m) => !!m).map((m) => `${m[1]}:${m[1] === "DOID" ? m[2] : m[2].padStart(7, "0")}`)[0] ?? "";
  return {
    id: `cfde:${type}:${d.slug || d.id}`,
    kind,
    title,
    by: [thing ? thing[1] : type === "gene_set" ? "Gene set" : capital(type), program, !thing && title !== label && type !== "gene_set" ? label : ""].filter(Boolean).join(" · "),
    text: text === title ? "" : text,
    facts: [],
    url,
    source: "CFDE Workbench",
    links: [{ name: "CFDE Workbench", url }],
    capture: {
      mode: "page", url, kind, title: thing && type === "gene" && text ? `${label} (${text})` : title, summary: text || null,
      ids: { ...(type === "gene" && d.a_ensembl ? { ensembl: String(d.a_ensembl) } : {}), ...(type === "gene" && entrez ? { ncbigene: entrez } : {}), ...(pubchem ? { pubchem } : {}), ...(kind === "ontology_term" && term ? { curie: term } : {}) },
      producer: program || null, site: "CFDE Workbench",
    },
  };
}

/**
 * What the Common Fund programs have on something: how much data, the thing's own page, and the projects and gene
 * sets that fit best. The Workbench orders by how connected a thing is, so what's called by the words is picked out here.
 * @param {Asker} on @param {string} q
 */
async function commonFund(on, q) {
  const ask = async (/** @type {string} */ what, /** @type {object} */ input) => (await on.json(`${WORKBENCH}/${what}?input=${enc(JSON.stringify(input))}`))?.result?.data ?? {};
  const find = async (/** @type {string[]} */ types, /** @type {number} */ size) => list((await ask("search", { search: q, size, facet: [ofTypes(types)] })).items);
  const want = sameName(q);
  const [counts, genes, things, studies, sets] = await Promise.all([
    // It answers "not found" when there's nothing.
    ask("types", { search: q }).catch((e) => {
      if (e.status === 404) return {};
      throw e;
    }),
    // Apart, or the thousands of genes tied to a drug would leave no room for the drug.
    find(["gene"], 20),
    find(Object.keys(CFDE_THINGS).filter((t) => t !== "gene"), 20),
    find(["project"], 8),
    find(["gene_set"], 8),
  ]);
  const order = Object.keys(CFDE_THINGS);
  const named = [...genes, ...things]
    .filter((d) => CFDE_THINGS[d.type] && cfdeNames(d).some((n) => sameName(n) === want))
    .sort((a, b) => Number(sameName(line(b.a_label)) === want) - Number(sameName(line(a.a_label)) === want) || order.indexOf(a.type) - order.indexOf(b.type));
  const about = studies.filter((d) => line(d.a_description).length > 40 || /[a-z].* .*[a-z]/i.test(line(d.a_label)));
  const fitting = sets.filter((d) => plain(d.a_label).includes(plain(q)));
  const seen = new Set();
  const items = [...named.slice(0, 1), ...about.slice(0, 2), ...fitting.slice(0, 1), ...about.slice(2, 3)].map(cfdeFinding).filter((f) => !seen.has(f.title) && seen.add(f.title)).slice(0, 4);
  const many = new Map(list(counts.types).map((t) => [String(t.key), Number(t.doc_count) || 0]));
  return {
    items,
    total: Number(counts.total) || 0,
    more: workbenchPage(q),
    held: CFDE_DATA.flatMap(([type, one]) => (many.get(type) ? [{ label: many.get(type) === 1 ? one : `${one}s`, n: many.get(type) ?? 0, url: workbenchPage(q, type) }] : [])),
    named: named.length > 0,
  };
}

// ---------------------------------------------------------------------------
// The whole answer
// ---------------------------------------------------------------------------

/** @type {Readonly<Record<Part["key"], string>>} */
export const PART_NAMES = Object.freeze({ cfde: "CFDE", best: "", drugs: "Drugs", papers: "Papers", trials: "Clinical trials", assays: "Assays", datasets: "Data sets" });

/**
 * Looks something up. Each part comes as soon as its database answers (`tell`), and one that fails says
 * so without holding up the others.
 * @param {Asked} asked
 * @param {{ on: Asker, species?: string, cfde?: boolean, tell: (p: Part) => void }} o
 *   cfde: false leaves the CFDE Workbench out, for an edition that asks it only when the person wants it to
 */
export async function lookUp(asked, { on, species = "human", cfde = true, tell }) {
  const sp = speciesOf(species);
  const { kind, value, q } = asked;
  /** @param {Part["key"]} key @param {() => Promise<{ items: Finding[], total: number, more?: string, of?: string, against?: string, missed?: string, held?: Part["held"] }>} job */
  const part = async (key, job) => {
    tell({ key, state: "asking", items: [], total: 0 });
    try {
      const r = await job();
      tell({ key, state: "done", ...r });
      return r.items;
    } catch {
      tell({ key, state: "failed", items: [], total: 0 });
      return [];
    }
  };
  const only = (/** @type {Finding | null | undefined} */ f) => ({ items: f ? [f] : [], total: f ? 1 : 0 });
  const actingOn = (/** @type {{ symbol: string, accession: string } | null} */ g) => (g ? part("drugs", async () => ({ ...(await drugsFor(on, g.accession)), of: g.symbol })) : null);

  /**
   * What the Common Fund programs have on it. When the Workbench has nothing by the name typed, the thing's own name,
   * as the best answer gives it, is tried as well: "Gleevec" is imatinib there.
   * @param {string} name @param {Promise<Finding[]> | null} [known]
   */
  const common = async (name, known = null) =>
    cfde && part("cfde", async () => {
      const { named, ...first } = await commonFund(on, name);
      if (!known) return first;
      if (first.total) tell({ key: "cfde", state: "done", ...first });
      const best = await known;
      // The same thing under the same identifiers, so a clip of it from here and one from there are one clip.
      const joined = (/** @type {Finding[]} */ items) =>
        items.map((f) => {
          const same = best.find((b) => b.capture && f.kind !== "dataset" && f.kind !== "geneset" && ((b.capture.ids?.ncbigene && b.capture.ids.ncbigene === f.capture?.ids?.ncbigene) || sameName(b.title) === sameName(f.title)));
          return same && f.capture ? { ...f, capture: { ...f.capture, kind: same.capture.kind, ids: same.capture.ids } } : f;
        });
      first.items = joined(first.items);
      const own = best.find((f) => ["target", "drug", "compound", "ontology_term"].includes(f.kind))?.title;
      if (named || !own || sameName(own) === sameName(name)) return first;
      const { named: there, ...second } = await commonFund(on, own).catch(() => ({ ...first, named: false }));
      return there || (!first.total && second.total) ? { ...second, items: joined(second.items), of: own } : first;
    });

  /** The gene with what UniProt adds. @param {NonNullable<Awaited<ReturnType<typeof geneCalled>>>} hit @param {string} s */
  const whole = async (hit, s) => {
    const p = await proteinFrom(on, String(hit.gene.d.uid), hit.gene.symbol).catch(() => null);
    return { finding: geneFinding(hit, q, s, p), about: p ? { symbol: hit.gene.symbol, accession: p.accession } : null };
  };
  /** NCBI's gene by its number, for an answer that needs no name matched. @param {string} id @param {string} s */
  const byNumber = async (id, s) => {
    const [d] = await on.about("gene", [id]);
    return d ? whole({ gene: { d, ...geneNames(d), how: 0, often: 0 }, also: [] }, s) : null;
  };
  /** Which of the organisms here a record is about. @param {number} taxid */
  const organism = (taxid) => Object.keys(SPECIES).find((s) => SPECIES[s][1] === taxid);

  if (kind === "pmid" || kind === "doi" || kind === "pmcid") {
    await part("best", async () => {
      const id = kind === "pmid" ? value : (await on.search("pubmed", kind === "doi" ? `${value}[doi]` : value, 1)).ids[0];
      const [d] = id ? await on.about("pubmed", [id]) : [];
      if (!d) return only(null);
      const f = paperFinding(d);
      // Without an answer it stays unknown, and is asked for again when it's wanted.
      f.text = await abstractsOf(on, [id]).then((a) => a[id] ?? "", () => undefined);
      return only(f);
    });
    return;
  }
  if (kind === "nct") {
    await Promise.all([
      part("best", async () => only(trialFinding(await on.json(`${SOURCES.trials.at}/api/v2/studies/${value}?fields=${TRIAL_FIELDS}`)))),
      part("papers", () => papers(on, value)),
    ]);
    return;
  }
  if (kind === "rsid") {
    await Promise.all([part("best", async () => only((await on.about("snp", [value.slice(2)])).map((d) => variantFinding(d, value))[0])), part("papers", () => papers(on, value))]);
    return;
  }
  if (kind === "geo") {
    await Promise.all([
      part("best", async () => {
        const { ids } = await on.search("gds", `${value}[ACCN] AND gse[ETYP]`, 1);
        return only((await on.about("gds", ids)).map(datasetFinding)[0]);
      }),
      common(value),
      part("papers", () => papers(on, value)),
    ]);
    return;
  }
  if (kind === "chembl") {
    const [f] = await part("best", async () => {
      const m = await moleculeAt(on, value);
      return only(m ? await drugWith(on, m) : null);
    });
    if (f && f.title !== value) await Promise.all([common(f.title, Promise.resolve([f])), part("papers", () => papers(on, f.title)), part("trials", () => trials(on, f.title))]);
    return;
  }
  if (kind === "uniprot" || kind === "ensembl" || kind === "ncbigene") {
    /** @type {{ symbol: string, accession: string } | null} */
    let about = null;
    const [f] = await part("best", async () => {
      if (kind === "uniprot") {
        const p = await protein(on, `accession:${value}`);
        if (!p) return only(null);
        about = { symbol: p.gene || p.name, accession: p.accession };
        const s = organism(p.taxid);
        const gene = s ? await geneOf(on, p).catch(() => null) : null;
        return only(gene && s ? geneFinding({ gene, also: [] }, gene.symbol, s, p) : proteinFinding(p));
      }
      const id = kind === "ncbigene" ? value : (await on.search("gene", `${value} AND alive[prop]`, 1)).ids[0];
      const [d] = id ? await on.about("gene", [id]) : [];
      const s = organism(Number(d?.organism?.taxid)) ?? "";
      const g = d ? await byNumber(id, s) : null;
      about = g?.about ?? null;
      return only(g?.finding);
    });
    if (f) await Promise.all([common(f.title, Promise.resolve([f])), actingOn(about), part("papers", () => papers(on, f.title)), part("assays", () => assays(on, `"${f.title}"`)), part("datasets", () => datasets(on, [f.title]))]);
    return;
  }

  // Words. Up to four can be the name of a gene, a protein, a drug or a disease: that's the best answer there is.
  const few = !isSyntax(q) && wordsIn(q) <= 4;
  const genes = few ? geneCalled(on, q, sp) : Promise.resolve(null);
  // A gene called by its own symbol isn't looked for among the diseases.
  const diseases = few ? genes.catch(() => null).then((g) => (g?.gene.how === 0 ? null : diseaseCalled(on, q))) : Promise.resolve(null);
  /** What a short name that isn't a gene's symbol stands for, looked up by those words. */
  const meant = few && isShort(q) ? genes.catch(() => null).then((g) => (g?.gene.how === 0 ? null : meaning())) : Promise.resolve(null);
  /** @returns {Promise<{ long: string, ill?: Disease, hit?: NonNullable<Awaited<ReturnType<typeof geneCalled>>>, drug?: Finding } | null>} */
  const meaning = async () => {
    const [g, i, longs] = await Promise.all([genes.catch(() => null), diseases.catch(() => null), spelledOut(on, q)]);
    for (const [n, long] of longs.entries()) {
      const same = (/** @type {string[]} */ names) => names.some((x) => sameName(x) === sameName(long));
      if (i && same([i.title, ...i.names])) return { long, ill: i };
      if (g && same([g.gene.full, ...g.gene.others])) return { long, hit: g };
      // A rarer meaning only counts where nothing goes by the short name itself.
      if (n && (g || i)) break;
      const [ill, hit, drug] = await Promise.all([diseaseCalled(on, long), geneCalled(on, long, sp), drugCalled(on, long).catch(() => null)]);
      if (ill) return { long, ill };
      if (hit && hit.gene.symbol === g?.gene.symbol) return { long, hit };
      // ChEMBL has proteins among its drugs, under many names: over a gene, only one that is called just that.
      if (drug?.finding.kind === "drug" && (drug.exact || !g)) return { long, drug: drug.finding };
      if (hit) return { long, hit };
    }
    return null;
  };
  /** "CAD" is a gene's own symbol, and coronary artery disease to most people: the disease that papers mostly mean by a symbol. */
  const beside = few && isShort(q) ? genes.catch(() => null).then((g) => (g?.gene.how === 0 ? illness(g.gene) : null)) : Promise.resolve(null);
  const illness = async (/** @type {{ full: string, others: string[] }} */ gene) => {
    const [long] = await spelledOut(on, q);
    if (!long || [gene.full, ...gene.others].some((x) => sameName(x) === sameName(long))) return null;
    const ill = await diseaseCalled(on, long);
    return ill ? { ...diseaseFinding(ill, q), alias: `“${q}” is also short for ${long}.` } : null;
  };
  /** What it's also called, for the databases that don't know. Only NCBI is waited for, never a slower database. */
  const called = Promise.allSettled([genes, diseases]).then(([g, d]) => {
    const ill = d.status === "fulfilled" ? d.value : null;
    const gene = g.status === "fulfilled" && g.value?.gene.how && !ill ? g.value.gene.symbol : "";
    // PubChem looks for the words of a long name one by one when it doesn't have the whole.
    return { gene, names: [gene, ill && wordsIn(ill.title) <= 4 && plain(ill.title) !== plain(q) ? ill.title : "", q].filter(Boolean) };
  });
  /** @type {Promise<unknown> | null} */
  let acting = null;
  const best = few
    ? part("best", async () => {
        const drugs = Promise.allSettled([drugCalled(on, q)]);
        // What goes by the short name itself is shown meanwhile, still looking: reading papers for its meaning takes seconds.
        const first = Promise.all([genes, diseases]).then(async ([h, x]) => [x && diseaseFinding(x, q), h && (await whole(h, sp)).finding].filter((f) => !!f));
        let settled = false;
        first.then((items) => !settled && items.length && tell({ key: "best", state: "asking", items, total: items.length }), () => {});
        const [g, i, m] = await Promise.allSettled([genes, diseases, meant]);
        settled = true;
        const hit = g.status === "fulfilled" ? g.value : null;
        const means = m.status === "fulfilled" ? m.value : null;
        // What people mean by a short name comes before what only happens to be called that: "MTX" is methotrexate, not MTX1.
        const ill = means ? means.ill ?? null : i.status === "fulfilled" ? i.value : null;
        const other = means?.ill && i.status === "fulfilled" && i.value && i.value.title !== means.ill.title ? i.value : null;
        const gene = means?.hit ? await whole({ ...means.hit, also: [hit?.gene.symbol ?? "", ...(hit?.also ?? [])].filter((x) => x && x !== means.hit?.gene.symbol) }, sp) : hit ? await whole(hit, sp) : null;
        const short = means ? `“${q}” is often short for ${means.long}.` : "";
        // "ALS" is a disease first, and only an old name of the gene SOD1.
        acting = ill?.mesh ? part("drugs", async () => ({ ...(await drugsAgainst(on, ill.mesh)), against: ill.title })) : ill || means?.drug ? null : actingOn(gene?.about ?? null);
        const known = [ill ? { ...diseaseFinding(ill, q), ...(short ? { alias: short } : {}) } : null, means?.drug ? { ...means.drug, alias: short } : null, other ? diseaseFinding(other, q) : null, gene ? { ...gene.finding, ...(means?.hit ? { alias: short } : {}) } : null].filter((x) => !!x);
        // What's known already isn't held back by a slow ChEMBL: the drug joins it when it comes.
        const slow = known.length ? setTimeout(() => tell({ key: "best", state: "done", items: known, total: known.length }), EARLY) : undefined;
        const [d] = await drugs;
        clearTimeout(slow);
        const drug = d.status === "fulfilled" ? d.value : null;
        const silent = new Set([...([g, i, m].some((x) => x.status === "rejected") ? [SOURCES.ncbi.name] : []), ...(d.status === "rejected" ? [SOURCES.chembl.name] : [])]);
        let items = [...known, ...(drug && drug.finding.id !== means?.drug?.id ? [drug.finding] : [])];
        // "Insulin" is a drug's own name and only one of a gene's others, as "Advil" is what one is sold as: the drug first.
        // A compound in no trial isn't what people mean: ChEMBL has one called "COX-2".
        if (!ill && !means && gene && (drug?.exact || drug?.sold) && drug.finding.kind === "drug" && hit?.gene.how) items = [drug.finding, gene.finding];
        if (!items.length && /^[1-9](?=.*[a-z])[a-z\d]{3}$/i.test(q)) {
          const p = await protein(on, `xref:pdb-${q}`).catch(() => void silent.add(SOURCES.uniprot.name));
          if (p) items = [{ ...proteinFinding(p), alias: `${q.toUpperCase()} is a 3D structure of it.` }];
        }
        if (!items.length) {
          const at = await proteinCalled(on, q, sp).catch(() => void silent.add(SOURCES.uniprot.name));
          if (at) {
            const { p, exact, also } = at;
            const alias = exact ? `“${q}” is another name for it.` : `“${q}” is part of a name it has at UniProt.`;
            items = [{ ...proteinFinding(p), ...([p.gene, p.name].some((n) => plain(n) === plain(q)) ? {} : { alias }), ...(also.length ? { also } : {}) }];
            acting = actingOn({ symbol: p.gene || p.name, accession: p.accession });
          }
        }
        if (hit?.gene.how === 0 && items.length) {
          // The gene isn't held back while papers are read.
          const wait = setTimeout(() => tell({ key: "best", state: "done", items, total: items.length }), 0);
          const too = await beside.catch(() => void silent.add(SOURCES.ncbi.name));
          clearTimeout(wait);
          if (too) items = [items[0], too, ...items.slice(1)];
        }
        // Nothing found is an answer only when everyone answered.
        if (!items.length && g.status === "rejected" && d.status === "rejected" && i.status === "rejected") throw g.reason;
        return { items, total: items.length, ...(silent.size ? { missed: [...silent].join(" and ") } : {}) };
      })
    : null;
  await Promise.all([
    best,
    isSyntax(q) ? null : common(q, best),
    // PubMed and ClinicalTrials.gov know a disease's and a drug's other names themselves. A gene's they don't.
    called.then(({ gene }) => part("papers", () => papers(on, gene ? `(${q}) OR (${gene})` : q))),
    part("trials", () => trials(on, q)),
    ...(isSyntax(q) || wordsIn(q) > 6
      ? []
      : [
          called.then(({ names }) => part("assays", () => assays(on, names.map((n) => (wordsIn(n) > 1 || /\W/.test(n) ? `"${n}"` : n)).join(" OR ")))),
          called.then(({ names }) => part("datasets", () => datasets(on, names))),
        ]),
  ]);
  await acting;
}
