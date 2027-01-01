// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// Look up: what the words are, what's asked of which database, and what the answer says. The
// databases' answers here have the shapes the real ones had on 2026-12-25, with only what's read.
import { WHO } from "../src/lib/about.js";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { longForm, SOURCES, abstractsOf, asker, assayFinding, lookUp, paperFinding, speciesOf, understand, variantFinding } from "../src/lib/lookup.js";
import { citation, ris } from "../src/lib/cite.js";
import { itemAddOp } from "../src/lib/item.js";

const ok = (/** @type {unknown} */ body) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200 });
const found = (/** @type {string[]} */ ids, count = ids.length) => ({ esearchresult: { count: String(count), idlist: ids } });
const said = (/** @type {Record<string, object>} */ rows) => ({ result: { uids: Object.keys(rows), ...rows } });

const CD274 = { uid: "29126", name: "CD274", description: "CD274 molecule", nomenclaturesymbol: "CD274", nomenclaturename: "CD274 molecule", otheraliases: "B7-H, B7H1, PD-L1, PDL1", otherdesignations: "programmed cell death 1 ligand 1|PD-1 ligand 1", chromosome: "9", maplocation: "9p24.1", summary: "This gene encodes an immune inhibitory receptor ligand.", organism: { scientificname: "Homo sapiens", taxid: 9606 } };
const PROTEIN = { primaryAccession: "Q9NZQ7", proteinDescription: { recommendedName: { fullName: { value: "Programmed cell death 1 ligand 1" } } }, genes: [{ geneName: { value: "CD274" } }], organism: { commonName: "Human", scientificName: "Homo sapiens", taxonId: 9606 }, sequence: { length: 290 }, comments: [{ commentType: "FUNCTION", texts: [{ value: "Plays a critical role in immune tolerance (PubMed:11015443, PubMed:28813410)." }] }], uniProtKBCrossReferences: [{ database: "PDB", id: "5JDS" }, { database: "PDB", id: "5O45" }] };
const PAPER = { uid: "36306735", title: "TREM2 drives microglia response to amyloid-&#946; via SYK-dependent and -independent pathways.", authors: [{ name: "Wang S", authtype: "Author" }, { name: "Sudan R", authtype: "Author" }], source: "Cell", fulljournalname: "Cell", pubdate: "2022 Oct 27", sortpubdate: "2022/10/27 00:00", volume: "185", issue: "22", pages: "4153-4169.e19", pubtype: ["Journal Article"], articleids: [{ idtype: "doi", value: "10.1016/j.cell.2022.09.033" }, { idtype: "pmc", value: "PMC9625082" }] };
const TRIAL = { protocolSection: { identificationModule: { nctId: "NCT03951415", briefTitle: "Durvalumab and Olaparib in Endometrial Cancer" }, statusModule: { overallStatus: "UNKNOWN" }, sponsorCollaboratorsModule: { leadSponsor: { name: "Leiden University Medical Center" } }, designModule: { phases: ["PHASE2"], enrollmentInfo: { count: 55 } }, descriptionModule: { briefSummary: "A phase II study." } } };

/**
 * The databases, answered here. A route is a word of the address (with `db=` for NCBI) and its answer.
 * @param {[string, unknown | ((u: URL, init: RequestInit) => unknown)][]} routes
 */
function databases(routes) {
  /** @type {{ url: URL, init: any }[]} */
  const asked = [];
  const get = async (/** @type {any} */ url, /** @type {any} */ init) => {
    const u = new URL(url);
    asked.push({ url: u, init });
    const hit = routes.find(([word]) => word.split(" ").every((w) => decodeURIComponent(u.href).includes(w)));
    if (!hit) return new Response("{}", { status: 404 });
    const body = await (typeof hit[1] === "function" ? hit[1](u, init) : hit[1]);
    return body instanceof Response ? body : ok(body);
  };
  return { asked, on: asker({ fetch: /** @type {any} */ (get), gap: 0 }) };
}

/** Everything a look-up ends up saying. @param {string} words @param {[string, any][]} routes @param {string} [species] */
async function answer(words, routes, species) {
  const db = databases(routes);
  /** @type {Record<string, import("../src/lib/lookup.js").Part>} */
  const parts = {};
  /** @type {string[]} */
  const order = [];
  const asked = understand(words);
  if (!asked) throw new Error("nothing asked");
  await lookUp(asked, { on: db.on, species, tell: (p) => (order.push(`${p.key} ${p.state}`), (parts[p.key] = p)) });
  return { parts, order, asked: db.asked };
}

describe("what was typed", () => {
  it("is known by its shape", () => {
    for (const [q, kind, value] of [
      ["36306735", "pmid", "36306735"], ["PMID: 36306735", "pmid", "36306735"], ["PMC9625082", "pmcid", "PMC9625082"], ["doi:10.1016/j.cell.2022.09.033.", "doi", "10.1016/j.cell.2022.09.033"],
      ["nct03951415", "nct", "NCT03951415"], ["RS75932628", "rsid", "rs75932628"], ["Q9NZC2", "uniprot", "Q9NZC2"], ["CHEMBL941", "chembl", "CHEMBL941"], ["gse98969", "geo", "GSE98969"], ["ENSG00000095970.17", "ensembl", "ENSG00000095970"],
      ["https://pubmed.ncbi.nlm.nih.gov/36306735/", "pmid", "36306735"], ["https://clinicaltrials.gov/study/NCT03951415", "nct", "NCT03951415"],
      ["PD-L1", "words", "PD-L1"], ["  “TREM2,” ", "words", "TREM2"], ["2024", "words", "2024"], ["p38", "words", "p38"],
    ])
      expect(understand(q), q).toMatchObject({ kind, value });
  });
  it("may be nothing, or too long", () => {
    expect(understand("  ")).toBeNull();
    expect(understand("“”")).toBeNull();
    expect(understand("a".repeat(500))?.q).toHaveLength(200);
  });
  it("is looked up in an organism the Clipper knows", () => {
    expect(speciesOf("mouse")).toBe("mouse");
    for (const s of ["constructor", "", null, 7]) expect(speciesOf(s)).toBe("human");
  });
});

describe("a gene, by any of its names", () => {
  /** @type {[string, any][]} */
  const ROUTES = [
    ["esearch db=gene", found(["29126"])], ["esummary db=gene", said({ 29126: CD274 })], ["uniprot.org", { results: [PROTEIN] }],
    ["chembl target.json", { targets: [{ target_chembl_id: "CHEMBL3580522", target_type: "SINGLE PROTEIN" }] }],
    ["chembl mechanism.json", { mechanisms: [{ molecule_chembl_id: "CHEMBL3301594", parent_molecule_chembl_id: "CHEMBL3301594", mechanism_of_action: "Programmed cell death 1 ligand 1 other", action_type: "OTHER", max_phase: 4 }] }],
    ["chembl molecule/search", { molecules: [] }], ["chembl molecule.json", { molecules: [{ molecule_chembl_id: "CHEMBL3301594", pref_name: "AVELUMAB", max_phase: "4.0", first_approval: 2017, molecule_type: "Antibody" }] }],
    ["esearch db=pubmed", found(["36306735"], 45887)], ["esummary db=pubmed", said({ 36306735: PAPER })],
    ["clinicaltrials.gov", { studies: [TRIAL], totalCount: 4372 }],
    ["esearch db=pcassay", found([])], ["esearch db=gds", found([])],
  ];
  it("answers with the gene, says why, and puts the drugs that act on it, papers and trials below", async () => {
    const { parts } = await answer("PD-L1", ROUTES);
    const [best] = parts.best.items;
    expect(best).toMatchObject({ kind: "target", title: "CD274", alias: "“PD-L1” is an alias. The official symbol is CD274.", text: "This gene encodes an immune inhibitory receptor ligand." });
    expect(best.facts).toEqual(["Human", "Chromosome 9p24.1", "290 amino acids", "2 3D structures"]);
    expect(best.links.map((l) => l.name)).toEqual(expect.arrayContaining(["NCBI Gene", "UniProt", "AlphaFold", "BLAST"]));
    expect(parts.drugs).toMatchObject({ of: "CD274", state: "done", items: [{ title: "Avelumab", by: "Programmed cell death 1 ligand 1" }] });
    expect(parts.papers).toMatchObject({ total: 45887, items: [{ title: "TREM2 drives microglia response to amyloid-β via SYK-dependent and -independent pathways" }] });
    expect(parts.trials).toMatchObject({ total: 4372, items: [{ facts: expect.arrayContaining(["Status unknown", "Phase 2", "55 participants"]) }] });
    expect(parts.assays).toMatchObject({ state: "done", items: [] });
  });
  it("names the genes that share a name, the likeliest first", async () => {
    const gene = (/** @type {string} */ uid, /** @type {string} */ symbol, /** @type {string} */ others) => ({ uid, nomenclaturesymbol: symbol, nomenclaturename: symbol, otheraliases: "p38", otherdesignations: others, organism: { taxid: 9606 } });
    const { parts } = await answer("p38", [["esearch db=gene", found(["5594", "1432"])], ["esummary db=gene", said({ 5594: gene("5594", "MAPK1", "ERK2"), 1432: gene("1432", "MAPK14", "p38 MAP kinase|p38alpha|MAP kinase p38 alpha") })]]);
    expect(parts.best.items[0]).toMatchObject({ title: "MAPK14", also: ["MAPK1"] });
  });
  const human = { scientificname: "Homo sapiens", commonname: "human", taxid: 9606 };
  const PTGS1 = { uid: "5742", name: "PTGS1", nomenclaturesymbol: "PTGS1", nomenclaturename: "prostaglandin-endoperoxide synthase 1", otheraliases: "COX1, PCOX1", genomicinfo: [{ chrloc: "9" }], organism: human };
  const MTCO1 = { uid: "4512", name: "COX1", description: "cytochrome c oxidase subunit I", nomenclaturesymbol: "MT-CO1", nomenclaturename: "mitochondrially encoded cytochrome c oxidase I", otheraliases: "COI, MTCO1", genomicinfo: [{ chrloc: "MT" }], organism: human };
  const proteinOf = (/** @type {string} */ primaryAccession, /** @type {string} */ symbol, /** @type {string[]} */ genes) => ({ ...PROTEIN, primaryAccession, genes: [{ geneName: { value: symbol } }], uniProtKBCrossReferences: genes.map((id) => ({ database: "GeneID", id })) });
  it("takes the protein by the gene's number, never by a name two genes share", async () => {
    // UniProt answers each question about its own gene, and COX1 by name with PTGS1's.
    const uniprot = (/** @type {URL} */ u) => {
      const asked = u.searchParams.get("query") ?? "";
      return { results: /geneid-5742\b/.test(asked) ? [proteinOf("P23219", "PTGS1", ["5742"])] : /geneid-4512\b/.test(asked) ? [proteinOf("P00395", "MT-CO1", ["4512"])] : /geneid-/.test(asked) ? [] : [proteinOf("P23219", "PTGS1", ["5742"])] };
    };
    const genes = (/** @type {any[]} */ ...all) => /** @type {[string, any][]} */ ([["esearch db=gene", found(all.map((g) => g.uid))], ["esummary db=gene", said(Object.fromEntries(all.map((g) => [g.uid, g])))], ["uniprot.org", uniprot]]);
    const { parts } = await answer("COX-1", genes(MTCO1, PTGS1));
    expect(parts.best.items[0]).toMatchObject({ title: "PTGS1", also: ["MT-CO1"], capture: { ids: { ncbigene: "5742", uniprot: "P23219" } } });
    const other = (await answer("MT-CO1", genes(MTCO1))).parts.best.items[0];
    expect(other).toMatchObject({ title: "MT-CO1", capture: { ids: { ncbigene: "4512", uniprot: "P00395" } } });
    // No protein by its number: the gene alone, and no drugs of another.
    const alone = await answer("COX1", genes({ ...MTCO1, uid: "1", nomenclaturesymbol: "" }));
    expect(alone.parts.best.items[0].capture.ids).toEqual({ ncbigene: "1" });
    expect(alone.parts.drugs).toBeUndefined();
  });
  it("asks for the person's organism alone, and leaves out a trait that isn't a gene", async () => {
    const trait = { uid: "260431", name: "COPD", description: "Pulmonary disease, chronic obstructive, severe early-onset", nomenclaturesymbol: "", otheraliases: "", genomicinfo: [], maplocation: "2q", organism: human };
    const { parts, asked } = await answer("COPD", [["esearch db=gene", found(["260431"])], ["esummary db=gene", said({ 260431: trait })], NOTHING]);
    expect(parts.best.items).toEqual([]);
    expect(asked.find((a) => a.url.searchParams.get("db") === "gene")?.url.searchParams.get("term")).toContain("txid9606[Organism:noexp]");
  });
  it("goes from a protein to its gene by number too, and says whose gene it is", async () => {
    const calm = (/** @type {string} */ uid, /** @type {string} */ symbol) => ({ uid, name: symbol, nomenclaturesymbol: symbol, nomenclaturename: symbol, organism: human });
    const P = "P0DP23";
    const { parts } = await answer(P, [["uniprot.org", { results: [proteinOf(P, "CALM2", ["801", "805"])] }], ["esummary db=gene", said({ 801: calm("801", "CALM1"), 805: calm("805", "CALM2") })]]);
    expect(parts.best.items[0]).toMatchObject({ title: "CALM2", capture: { ids: { ncbigene: "805", uniprot: P } } });
    const cow = await answer("https://www.ncbi.nlm.nih.gov/gene/280685", [["esummary db=gene", said({ 280685: { uid: "280685", name: "F2", description: "coagulation factor II", organism: { scientificname: "Bos taurus", commonname: "cattle", taxid: 9913 } } })], ["uniprot.org", { results: [] }]]);
    expect(cow.parts.best.items[0].facts).toEqual(["Cattle"]);
    expect(cow.parts.best.items[0].links.map((l) => l.name)).toEqual(["NCBI Gene"]);
  });
  it("holds up when a database fails: that part says so, the rest is there", async () => {
    const { parts } = await answer("PD-L1", ROUTES.map(([k, v]) => (k === "clinicaltrials.gov" ? [k, () => new Response("busy", { status: 503 })] : [k, v])));
    expect(parts.trials.state).toBe("failed");
    expect(parts.papers.state).toBe("done");
    expect(parts.best.items[0].title).toBe("CD274");
  });
  it("tells each part it's asking before it answers", async () => {
    const { order } = await answer("PD-L1", ROUTES);
    for (const key of ["best", "drugs", "papers", "trials", "assays", "datasets"]) expect(order.indexOf(`${key} asking`), key).toBeLessThan(order.indexOf(`${key} done`));
  });
});

const index = (/** @type {string} */ name, /** @type {(query: any) => object[]} */ rows) => ["get_es_data", (/** @type {URL} */ _u, /** @type {any} */ init) => {
  const body = /** @type {URLSearchParams} */ (init.body);
  const of = name.split(" ").includes(String(body.get("index_name")));
  const hits = of ? rows(JSON.parse(String(body.get("es_query")))) : [];
  return { es_response: { hits: { hits: hits.map((_source) => ({ _source })), total: { value: hits.length } } } };
}];
const IMATINIB = { molecule_chembl_id: "CHEMBL941", pref_name: "IMATINIB", max_phase: "4.0", first_approval: 2001, molecule_type: "Small molecule", molecule_synonyms: [{ molecule_synonym: "GLEEVEC" }, { molecule_synonym: "Gleevec" }, { molecule_synonym: "GLEEVEC,STI-571" }, { molecule_synonym: "GLIVEC" }], molecule_hierarchy: { parent_chembl_id: "CHEMBL941" } };
/** @type {[string, any]} */
const NOTHING = ["esearch", found([])];

describe("a drug, by any of its names", () => {
  it("comes from ChEMBL's quick index, with its other names once each", async () => {
    const { parts, asked } = await answer("Gleevec", [NOTHING, /** @type {any} */ (index("chembl_molecule", () => [IMATINIB]))]);
    expect(parts.best.items[0]).toMatchObject({ title: "Imatinib", kind: "drug", alias: "“Gleevec” is another name for Imatinib.", names: ["GLIVEC"] });
    expect(parts.best.missed).toBeUndefined();
    expect(asked.some((a) => a.url.pathname.includes("/api/data/"))).toBe(false);
  });
  it("finds what CFDE has under the drug's own name, as the same clip", async () => {
    const workbench = (/** @type {URL} */ u) => {
      const q = JSON.parse(u.searchParams.get("input") ?? "{}");
      if (q.search !== "Imatinib") return u.pathname.endsWith("types") ? new Response("{}", { status: 404 }) : { result: { data: { items: [] } } };
      return { result: { data: u.pathname.endsWith("types") ? { types: [{ key: "file", doc_count: 2 }], total: 2 } : { items: q.facet[0].includes("type:compound") ? [{ type: "compound", id: "c", a_label: "imatinib", a_pubchem: "PUBCHEM:5291" }] : [] } } };
    };
    const { parts } = await answer("Gleevec", [["cfde.cloud", workbench], NOTHING, /** @type {any} */ (index("chembl_molecule", () => [IMATINIB]))]);
    expect(parts.cfde).toMatchObject({ of: "Imatinib", total: 2, items: [{ title: "Imatinib", capture: { kind: "drug", ids: { chembl: "CHEMBL941" } } }] });
  });
  it("comes from ChEMBL's documented service when the index doesn't answer", async () => {
    const { parts } = await answer("Gleevec", [NOTHING, ["get_es_data", () => new Response("", { status: 503 })], ["molecule/search", { molecules: [IMATINIB] }], ["mechanism.json", { mechanisms: [{ parent_molecule_chembl_id: "CHEMBL941", mechanism_of_action: "Tyrosine-protein kinase ABL inhibitor" }] }]]);
    expect(parts.best.items[0]).toMatchObject({ title: "Imatinib", by: "Tyrosine-protein kinase ABL inhibitor" });
  });
  it("says so when neither answers, and doesn't pretend there is no such drug", async () => {
    const { parts } = await answer("Gleevec", [NOTHING, ["uniprot.org", { results: [] }], ["www.ebi.ac.uk", () => new Response("", { status: 504 })]]);
    expect(parts.best).toMatchObject({ state: "done", items: [], missed: "ChEMBL" });
  });
  it("says so when NCBI is the one that doesn't answer", async () => {
    const { parts } = await answer("Gleevec", [["esearch", () => new Response("", { status: 503 })], ["uniprot.org", { results: [] }], ["get_es_data", { es_response: { hits: { hits: [] } } }]]);
    expect(parts.best).toMatchObject({ state: "done", items: [], missed: "NCBI" });
  });
});

describe("a disease, by any of its names", () => {
  const ALS = { uid: "68000690", ds_meshterms: ["Amyotrophic Lateral Sclerosis", "Sclerosis, Amyotrophic Lateral", "Lou Gehrig Disease", "Lou Gehrig's Disease", "Charcot Disease"], ds_scopenote: "A degenerative disorder.", ds_idxlinks: [{ treenum: "C10.228.854.139" }] };
  const MEDGEN = { uid: "274", title: "Amyotrophic lateral sclerosis", semantictype: { value: "Disease or Syndrome" }, definition: { value: "It affects motor neurons.\\n\\nThere are types." }, conceptmeta: '<Names><Name SDUI="D000690" SAB="MSH" TTY="MH" type="syn">Amyotrophic Lateral Sclerosis</Name><Name SAB="GTR" TTY="ACR" type="syn">ALS</Name></Names>' };
  /** @type {any} */
  const DRUGS = index("chembl_drug_indication_by_parent chembl_mechanism_by_parent_target", (q) =>
    q.query.term?.["drug_indication.mesh_id"] === "D000690"
      ? [{ drug_indication: { max_phase_for_ind: "4.0" }, parent_molecule: { molecule_chembl_id: "CHEMBL744", pref_name: "RILUZOLE", max_phase: "4.0" } }, { drug_indication: { max_phase_for_ind: "3.0" }, parent_molecule: { ...IMATINIB } }]
      : q.query.terms ? [{ mechanism_of_action: { mechanism_of_action: "Sodium channel blocker" }, parent_molecule: { molecule_chembl_id: "CHEMBL744" } }, { mechanism_of_action: { mechanism_of_action: "Unknown" }, parent_molecule: { molecule_chembl_id: "CHEMBL941" } }] : []);
  it("answers with what it is, its other names, and how far each drug got for it", async () => {
    const { parts } = await answer("Lou Gehrig's disease", [["esearch db=mesh", found(["68000690"])], ["esummary db=mesh", said({ 68000690: ALS })], NOTHING, DRUGS]);
    expect(parts.best.items[0]).toMatchObject({ kind: "ontology_term", title: "Amyotrophic Lateral Sclerosis", names: ["Charcot Disease"], url: "https://meshb.nlm.nih.gov/record/ui?ui=D000690", capture: { ids: { mesh: "D000690" } } });
    expect(parts.drugs).toMatchObject({ against: "Amyotrophic Lateral Sclerosis", items: [{ title: "Riluzole", by: "Sodium channel blocker", facts: ["Approved for this disease", "Approved", ] }, { title: "Imatinib", by: "Small molecule", facts: ["Phase 3 for this disease", "Approved, first in 2001"] }] });
  });
  it("knows a short name from MedGen, before a gene that once had it", async () => {
    const SOD1 = { uid: "6647", nomenclaturesymbol: "SOD1", nomenclaturename: "superoxide dismutase 1", otheraliases: "ALS, ALS1", organism: { taxid: 9606 } };
    const { parts, asked } = await answer("ALS", [["esearch db=gene", found(["6647"])], ["esummary db=gene", said({ 6647: SOD1 })], ["esearch db=medgen", found(["274"])], ["esummary db=medgen", said({ 274: MEDGEN })], NOTHING, DRUGS]);
    expect(parts.best.items.map((f) => f.title)).toEqual(["Amyotrophic lateral sclerosis", "SOD1"]);
    expect(parts.best.items[0].text).toBe("It affects motor neurons. There are types.");
    expect(parts.drugs.items[0].title).toBe("Riluzole");
    expect(asked.find((a) => a.url.searchParams.get("db") === "pubmed" && !/hasabstract/.test(a.url.href))?.url.searchParams.get("term")).toBe("ALS");
  });
  it("doesn't wait for a slow ChEMBL to say what is known", async () => {
    const slow = () => new Promise((r) => setTimeout(() => r({ es_response: { hits: { hits: [{ _source: { ...IMATINIB, molecule_synonyms: [{ molecule_synonym: "ALS" }] } }] } } }), 1300));
    const { order, parts } = await answer("ALS", [["esearch db=medgen", found(["274"])], ["esummary db=medgen", said({ 274: MEDGEN })], NOTHING, ["get_es_data", slow]]);
    expect(order.filter((x) => x === "best done")).toHaveLength(2);
    expect(parts.best.items.map((f) => f.title)).toEqual(["Amyotrophic lateral sclerosis", "Imatinib"]);
  });
  it("isn't asked about when the words are a gene's own symbol, or found where MeSH has something else", async () => {
    const { asked } = await answer("CD274", [["esearch db=gene", found(["29126"])], ["esummary db=gene", said({ 29126: CD274 })], NOTHING]);
    expect(asked.some((a) => /^(mesh|medgen)$/.test(a.url.searchParams.get("db") ?? ""))).toBe(false);
    const { parts } = await answer("Charcot disease", [["esearch db=mesh", found(["1"])], ["esummary db=mesh", said({ 1: { ...ALS, uid: "1", ds_idxlinks: [{ treenum: "D12.776" }] } })], NOTHING]);
    expect(parts.best.items).toEqual([]);
  });
});

describe("other names, for the databases that don't know them", () => {
  it("looks for a gene's papers under both names", async () => {
    const { asked } = await answer("PD-L1", [["esearch db=gene", found(["29126"])], ["esummary db=gene", said({ 29126: CD274 })], NOTHING]);
    expect(asked.find((a) => a.url.searchParams.get("db") === "pubmed" && !/hasabstract/.test(a.url.href))?.url.searchParams.get("term")).toBe("(PD-L1) OR (CD274)");
  });
  it("finds a protein by the end of its name, but not by a word that ends many", async () => {
    const named = (/** @type {string} */ name, /** @type {string} */ gene) => ({ ...PROTEIN, proteinDescription: { recommendedName: { fullName: { value: name } } }, genes: [{ geneName: { value: gene } }] });
    const { parts } = await answer("survivin", [NOTHING, ["uniprot.org", { results: [named("Apoptosis inhibitor survivin", "BIRC5")] }]]);
    expect(parts.best.items[0]).toMatchObject({ title: "BIRC5", alias: "“survivin” is part of a name it has at UniProt." });
    const many = await answer("kinase", [NOTHING, ["uniprot.org", { results: Array.from({ length: 10 }, (_, i) => named(`Example ${i} kinase`, `EX${i}`)) }]]);
    expect(many.parts.best.items).toEqual([]);
  });
  it("finds a protein by a name only UniProt has", async () => {
    const p = { ...PROTEIN, proteinDescription: { ...PROTEIN.proteinDescription, alternativeNames: [{ fullName: { value: "Example ligand" }, shortNames: [{ value: "EXL" }] }] } };
    const { parts } = await answer("example ligand", [NOTHING, ["uniprot.org", { results: [p] }]]);
    expect(parts.best.items[0]).toMatchObject({ title: "CD274", source: "UniProt", alias: "“example ligand” is another name for it." });
  });
  it("doesn't take PubChem's answer to one word of a phrase it doesn't have", async () => {
    const { parts } = await answer("Nasu-Hakola disease", [["db=pcassay esearch", { esearchresult: { count: "145138", idlist: ["1"], warninglist: { quotedphrasesnotfound: ['"Nasu-Hakola disease"'] } } }], NOTHING]);
    expect(parts.assays).toMatchObject({ state: "done", total: 0, items: [] });
  });
});

describe("what a short name stands for", () => {
  it("is read from the words before it", () => {
    for (const [short, before, long] of [
      ["CKD", "In patients with chronic kidney disease", "chronic kidney disease"], ["MTX", "the efficacy of methotrexate", "methotrexate"], ["ATRA", "treated with all-trans retinoic acid", "all-trans retinoic acid"],
      ["NSCLC", "management of advanced non-small cell lung cancer", "non-small cell lung cancer"], ["CKD", "the usual care", ""], ["MS", "forms (mild) of the disease", ""],
    ])
      expect(longForm(short, before), short).toBe(long);
  });
  const text = (/** @type {string[]} */ ...said) => said.map((s, i) => `${i + 1}. J Example. 2026.\n\nA title.\n\n${s}`).join("\n\n\n");
  const KIDNEY = { uid: "68051436", ds_meshterms: ["Renal Insufficiency, Chronic", "Chronic Kidney Disease"], ds_scopenote: "The kidneys fail slowly.", ds_idxlinks: [{ treenum: "C12.050" }] };
  /** @type {any} */
  const PAPERS = ["esearch db=pubmed hasabstract", found(["1", "2", "3", "4"])];
  /** @type {any} */
  const EMPTY = ["esearch", found([])];
  /** @type {any} */
  const NONE = ["get_es_data", { es_response: { hits: { hits: [] } } }];
  const same = (/** @type {string} */ s) => text(...Array(4).fill(s));
  it("finds the disease that papers mean by it, and says why", async () => {
    const { parts } = await answer("CKD", [PAPERS, ["efetch", same("We studied chronic kidney\ndisease (CKD).")], ["esearch db=mesh chronic", found(["68051436"])], ["esummary db=mesh", said({ 68051436: KIDNEY })], EMPTY, NONE]);
    expect(parts.best.items[0]).toMatchObject({ title: "Renal Insufficiency, Chronic", alias: "“CKD” is often short for chronic kidney disease.", source: "MeSH" });
  });
  it("comes before a gene that only has it for an alias, which stays below", async () => {
    const MTX1 = { uid: "4580", name: "MTX1", nomenclaturesymbol: "MTX1", nomenclaturename: "metaxin 1", otheraliases: "MTX, MTXN", organism: { taxid: 9606 } };
    const drug = { molecule_chembl_id: "CHEMBL34259", pref_name: "METHOTREXATE", max_phase: "4.0", molecule_type: "Small molecule", molecule_synonyms: [{ molecule_synonym: "METHOTREXATE" }] };
    const { parts } = await answer("MTX", [["esearch db=gene MTX", found(["4580"])], ["esummary db=gene", said({ 4580: MTX1 })], PAPERS, ["efetch", same("Methotrexate (MTX) is a drug.")], EMPTY, ["uniprot.org", { results: [] }], ["get_es_data", { es_response: { hits: { hits: [{ _source: drug }] } } }]]);
    expect(parts.best.items.map((f) => f.title)).toEqual(["Methotrexate", "MTX1"]);
  });
  it("doesn't put a gene's old name before the drug sold by it", async () => {
    const AVIL = { uid: "10677", name: "AVIL", nomenclaturesymbol: "AVIL", nomenclaturename: "advillin", otheraliases: "ADVIL, DOC6", organism: { taxid: 9606 } };
    const drug = { molecule_chembl_id: "CHEMBL521", pref_name: "IBUPROFEN", max_phase: "4.0", molecule_type: "Small molecule", molecule_synonyms: [{ molecule_synonym: "Advil", syn_type: "TRADE_NAME" }] };
    const { parts } = await answer("Advil", [["esearch db=gene", found(["10677"])], ["esummary db=gene", said({ 10677: AVIL })], EMPTY, ["uniprot.org", { results: [] }], ["get_es_data", { es_response: { hits: { hits: [{ _source: drug }] } } }]]);
    expect(parts.best.items.map((f) => f.title)).toEqual(["Ibuprofen", "AVIL"]);
  });
  describe("when it's a gene's own symbol", () => {
    const CAD = { uid: "790", name: "CAD", nomenclaturesymbol: "CAD", nomenclaturename: "carbamoyl-phosphate synthetase 2", otheraliases: "", organism: { taxid: 9606 } };
    const CORONARY = { uid: "68003324", ds_meshterms: ["Coronary Artery Disease"], ds_scopenote: "The arteries narrow.", ds_idxlinks: [{ treenum: "C14.280" }] };
    /** @type {any[]} */
    const GENE = [["esearch db=gene CAD", found(["790"])], ["esummary db=gene", said({ 790: CAD })]];
    /** @type {any[]} */
    const REST = [["esearch db=mesh coronary", found(["68003324"])], ["esummary db=mesh", said({ 68003324: CORONARY })], EMPTY, ["uniprot.org", { results: [] }], NONE];
    it("gives the gene first, and the disease beside it", async () => {
      const { parts } = await answer("CAD", [...GENE, PAPERS, ["efetch", text("Coronary artery disease (CAD) is common.", ...Array(3).fill("A study of coronary artery disease (CAD)."))], ...REST]);
      expect(parts.best).toMatchObject({ state: "done", items: [{ title: "CAD" }, { title: "Coronary Artery Disease", alias: "“CAD” is also short for coronary artery disease." }] });
      expect(parts.best.missed).toBeUndefined();
    });
    it("gives the gene alone when papers mean the gene", async () => {
      const { parts, asked } = await answer("CAD", [...GENE, PAPERS, ["efetch", same("The carbamoyl-phosphate synthetase 2 aspartate dehydrogenase (CAD).")], ...REST]);
      expect(parts.best.items.map((f) => f.title)).toEqual(["CAD"]);
      expect(asked.some((a) => /coronary/i.test(a.url.href))).toBe(false);
    });
    it("still gives the gene when the papers can't be read, and says who didn't answer", async () => {
      const { parts } = await answer("CAD", [...GENE, PAPERS, ["efetch", () => new Response("", { status: 503 })], ...REST]);
      expect(parts.best).toMatchObject({ state: "done", items: [{ title: "CAD" }], missed: "NCBI" });
    });
  });
  it("needs more than two papers to say so", async () => {
    const { parts } = await answer("CKD", [PAPERS, ["efetch", text("Chronic kidney disease (CKD).", "Chronic kidney disease (CKD).")], ["esearch db=mesh chronic", found(["68051436"])], ["esummary db=mesh", said({ 68051436: KIDNEY })], EMPTY, ["uniprot.org", { results: [] }], NONE]);
    expect(parts.best.items).toEqual([]);
  });
});

describe("one thing, by its number", () => {
  it("a paper comes with its abstract and its citation", async () => {
    const xml = "<PubmedArticle><PMID Version=\"1\">36306735</PMID><Abstract><AbstractText Label=\"BACKGROUND\">Microglia &amp; plaques.</AbstractText><AbstractText Label=\"RESULTS\">TREM2 <i>signals</i>.</AbstractText></Abstract></PubmedArticle>";
    const { parts, asked } = await answer("36306735", [["esummary db=pubmed", said({ 36306735: PAPER })], ["efetch", xml]]);
    expect(Object.keys(parts)).toEqual(["best"]);
    expect(parts.best.items[0].text).toMatch(/Microglia & plaques\.[\s\S]*TREM2 signals\./);
    expect(asked).toHaveLength(2);
    expect(citation(/** @type {any} */ (parts.best.items[0].paper))).toBe("Wang S, Sudan R. TREM2 drives microglia response to amyloid-β via SYK-dependent and -independent pathways. Cell. 2022 Oct 27;185(22):4153-4169.e19. doi: 10.1016/j.cell.2022.09.033. PMID: 36306735; PMCID: PMC9625082.");
  });
  it("a DOI finds the same paper", async () => {
    const { parts, asked } = await answer("10.1016/j.cell.2022.09.033", [["esearch db=pubmed", found(["36306735"])], ["esummary db=pubmed", said({ 36306735: PAPER })], ["efetch", ""]]);
    expect(asked[0].url.searchParams.get("term")).toBe("10.1016/j.cell.2022.09.033[doi]");
    expect(parts.best.items[0].id).toBe("paper:36306735");
  });
  it("a variant is said the way people say it, and ClinVar's word isn't the last one", () => {
    const f = variantFinding({ genes: [{ name: "TREM2" }], chr: "6", clinical_significance: "likely-benign,uncertain-significance", global_mafs: [{ study: "ALFA", freq: "T=0.002216/237" }], docsum: "HGVS=NC_1:g.1C>T,NP_061838.1:p.Arg47Leu,NP_061838.1:p.Arg47His,NP_001258750.1:p.Arg60His" }, "rs75932628");
    expect(f.facts).toEqual(["R47L, R47H", "Chromosome 6", "T frequency 0.22%"]);
    expect(f.text).toBe("A variant in TREM2. ClinVar lists it as likely benign, uncertain significance. For links to common diseases, see the GWAS Catalog.");
    expect(variantFinding({}, "rs1").facts).toEqual([]);
  });
  it("one nobody has is nothing, not an error", async () => {
    const { parts } = await answer("999999999".slice(0, 8), [["esummary db=pubmed", { result: { uids: ["99999999"], 99999999: { uid: "99999999", error: "cannot get document summary" } } }]]);
    expect(parts.best).toMatchObject({ state: "done", items: [], total: 0 });
  });
});

describe("an assay", () => {
  const A = { aid: "1901234", assayname: "Binding affinity to TREM2", assaydescription: "Title: Small molecules at TREM2._||_Abstract: We made some.", currentsourcename: "ChEMBL", activesidcount: "4", totalsidcount: "1200" };
  it("says how many were active, and only when it's known", () => {
    expect(assayFinding(A)).toMatchObject({ by: "AID 1901234 · ChEMBL", text: "Small molecules at TREM2.\nWe made some.", facts: ["4 of 1,200 active"] });
    expect(assayFinding({ ...A, activesidcount: "" }).facts).toEqual(["1,200 tested"]);
    expect(assayFinding({ ...A, activesidcount: "0" }).facts).toEqual(["0 of 1,200 active"]);
  });
});

describe("where a result opens", () => {
  /** @type {[string, any][]} */
  const DRUG = [["mechanism.json", { mechanisms: [] }], ["molecule.json", { molecules: [{ molecule_chembl_id: "CHEMBL941", pref_name: "IMATINIB", max_phase: "4.0", first_approval: 2001, molecule_type: "Small molecule" }] }]];
  /** @type {[string, [string, any][], string][]} */
  const KINDS = [
    ["ENSG00000120217", [["esearch db=gene", found(["29126"])], ["esummary db=gene", said({ 29126: CD274 })], ["uniprot.org", { results: [PROTEIN] }]], "https://www.ncbi.nlm.nih.gov/gene/29126"],
    ["P0DTC2", [["uniprot.org", { results: [{ ...PROTEIN, primaryAccession: "P0DTC2", organism: { taxonId: 2697049 } }] }]], "https://www.uniprot.org/uniprotkb/P0DTC2"],
    ["CHEMBL941", DRUG, "https://www.ebi.ac.uk/chembl/explore/compound/CHEMBL941"],
    ["36306735", [["esummary db=pubmed", said({ 36306735: PAPER })], ["efetch", ""]], "https://pubmed.ncbi.nlm.nih.gov/36306735/"],
    ["NCT03951415", [["clinicaltrials.gov", TRIAL]], "https://clinicaltrials.gov/study/NCT03951415"],
    ["GSE98969", [["esearch db=gds", found(["200098969"])], ["esummary db=gds", said({ 200098969: { uid: "200098969", accession: "GSE98969", title: "Microglia" } })]], "https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE98969"],
    ["rs75932628", [["esummary db=snp", said({ 75932628: { uid: "75932628" } })]], "https://www.ncbi.nlm.nih.gov/snp/rs75932628"],
  ];
  it("is its own page at the public database that gave it, and no other", async () => {
    for (const [words, routes, page] of KINDS) {
      const [f] = (await answer(words, routes)).parts.best.items;
      expect(f.url, words).toBe(page);
      expect(f.links[0].url, words).toBe(page);
    }
    const a = assayFinding({ aid: "1901234", assayname: "An assay" });
    expect([a.url, a.links[0].url]).toEqual(Array(2).fill("https://pubchem.ncbi.nlm.nih.gov/bioassay/1901234"));
  });
});

describe("asking", () => {
  it("sends the words and nothing about the person: no cookies, no referrer", async () => {
    const { asked } = await answer("36306735", [["esummary db=pubmed", said({ 36306735: PAPER })], ["efetch", ""]]);
    for (const { init, url } of asked) {
      expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
      expect([...url.searchParams.keys()].sort().filter((k) => !["db", "id", "retmode", "tool", "email"].includes(k))).toEqual([]);
      expect(url.searchParams.get("email")).toBe(WHO.email); // the program's, never the person's
    }
  });
  it("puts the person's NCBI key in the body, for NCBI alone", async () => {
    /** @type {any[]} */
    const seen = [];
    const on = asker({ key: "k".repeat(36), gap: 0, fetch: /** @type {any} */ (async (/** @type {string} */ url, /** @type {any} */ init) => (seen.push([url, init]), ok(found([])))) });
    await on.search("gene", "TREM2", 1);
    await on.json(`${SOURCES.trials.at}/api/v2/studies`);
    expect(seen[0][0]).toBe(`${SOURCES.ncbi.at}/entrez/eutils/esearch.fcgi`);
    expect(seen[0][1].body.get("api_key")).toBe("k".repeat(36));
    expect(JSON.stringify([seen[1][0], seen[1][1].body ?? null])).not.toContain("kkkk");
  });
  it("waits its turn again when NCBI is busy, and gives up in the end", async () => {
    let n = 0;
    const busy = (/** @type {number} */ times) => asker({ gap: 0, fetch: /** @type {any} */ (async () => (n++ < times ? new Response("", { status: 429 }) : ok(found(["1"])))) });
    expect((await busy(2).search("pubmed", "x", 1)).ids).toEqual(["1"]);
    n = 0;
    await expect(busy(9).search("pubmed", "x", 1)).rejects.toThrow("429");
    expect(n).toBe(4);
  });
  it("tries again when all the browser says is that NCBI's request failed, but not when it's stopped", async () => {
    let n = 0;
    const lost = (/** @type {number} */ times, /** @type {() => Error} */ error) => asker({ gap: 0, fetch: /** @type {any} */ (async () => {
      if (n++ < times) throw error();
      return ok(found(["1"]));
    }) });
    expect((await lost(2, () => new TypeError("Failed to fetch")).search("pubmed", "x", 1)).ids).toEqual(["1"]);
    n = 0;
    await expect(lost(9, () => new TypeError("Failed to fetch")).search("pubmed", "x", 1)).rejects.toThrow("NCBI didn't answer");
    expect(n).toBe(4);
    n = 0;
    await expect(lost(9, () => new DOMException("stop", "AbortError")).search("pubmed", "x", 1)).rejects.toThrow("stop");
    expect(n).toBe(1);
  });
  it("keeps NCBI's gap between requests, also for askers that share a line", async () => {
    /** @type {number[]} */
    const at = [];
    const line = { turn: Promise.resolve(), last: 0 };
    const make = () => asker({ gap: 40, line, fetch: /** @type {any} */ (async () => (at.push(Date.now()), ok(found([])))) });
    await Promise.all([make().search("gene", "a", 1), make().search("gene", "b", 1), make().search("gene", "c", 1)]);
    expect(at[2] - at[0]).toBeGreaterThanOrEqual(75);
  });
  it("keeps the gap when it asks again, too", async () => {
    /** @type {number[]} */
    const at = [];
    const on = asker({ gap: 40, fetch: /** @type {any} */ (async () => {
      at.push(Date.now());
      if (at.length === 1) throw new TypeError("Failed to fetch");
      return ok(found([]));
    }) });
    await Promise.all(["a", "b", "c", "d"].map((w) => on.search("gene", w, 1)));
    expect(at).toHaveLength(5);
    expect(Math.min(...at.slice(1).map((t, i) => t - at[i]))).toBeGreaterThanOrEqual(35);
  });
  it("stops when something else is looked up", async () => {
    const stop = new AbortController();
    const on = asker({ gap: 30, signal: stop.signal, fetch: /** @type {any} */ (async () => ok(found([]))) });
    const first = on.search("gene", "a", 1);
    const second = on.search("gene", "b", 1);
    await first;
    stop.abort();
    await expect(second).rejects.toThrow();
  });
  it("goes only where the manifest lets it", () => {
    const { content_security_policy: csp } = JSON.parse(readFileSync(new URL("../src/manifest.json", import.meta.url), "utf8"));
    const connect = /connect-src ([^;]+)/.exec(csp.extension_pages)?.[1].split(" ") ?? [];
    expect(connect.sort()).toEqual(["'self'", ...Object.values(SOURCES).map((s) => s.at)].sort());
    expect(csp.extension_pages).toContain("script-src 'self';");
  });
});

describe("what's saved, and cited", () => {
  it("is the clip its own page would give", async () => {
    const op = await itemAddOp({ ...paperFinding(PAPER).capture, summary: "About plaques.", note: null }, { folder: null, installId: "i" });
    expect(op).toMatchObject({ op: "item.add", kind: "paper", ref: "doi:10.1016/j.cell.2022.09.033", url: "https://pubmed.ncbi.nlm.nih.gov/36306735/" });
    const assay = await itemAddOp({ ...assayFinding({ aid: "1901234", assayname: "An assay" }).capture, note: null }, { folder: null, installId: "i" });
    expect(assay).toMatchObject({ kind: "dataset", title: "An assay" });
    expect(assay.data?.ids).toEqual({ pubchem_aid: "1901234" });
  });
  it("opens in a reference manager", () => {
    const p = /** @type {any} */ (paperFinding(PAPER).paper);
    const text = ris([p, { ...p, people: [{ name: "Smith JA Jr", group: false }, { name: "TREM2 Consortium", group: true }], pages: "", issue: "" }]);
    const [a, b] = text.split(/ER  - \r\n/);
    expect(a.split("\r\n").slice(0, 5)).toEqual(["TY  - JOUR", "AU  - Wang, S.", "AU  - Sudan, R.", expect.stringMatching(/^TI  - TREM2 drives/), "T2  - Cell"]);
    expect(a).toContain("SP  - 4153\r\nEP  - 4169.e19\r\nDO  - 10.1016/j.cell.2022.09.033\r\nAN  - 36306735");
    expect(b).toContain("AU  - Smith, J.A., Jr\r\nAU  - TREM2 Consortium,");
    expect(b).not.toMatch(/SP  -|IS  -/);
  });
  it("names six authors, then the others together", () => {
    const p = /** @type {any} */ (paperFinding(PAPER).paper);
    expect(citation({ ...p, people: "ABCDEFGH".split("").map((c) => ({ name: `Lee ${c}`, group: false })) })).toMatch(/^Lee A, Lee B, Lee C, Lee D, Lee E, Lee F, et al\. TREM2/);
  });
  it("reads as people write: letters for codes, no marks for italics, and signs kept", () => {
    const title = (/** @type {string} */ t) => paperFinding({ ...PAPER, title: t }).title;
    expect(title("&lt;i&gt;TREM2&lt;/i&gt; &amp; <i>APOE</i>: CO<sub>2</sub> at p<0.05 and n>3")).toBe("TREM2 & APOE: CO2 at p<0.05 and n>3");
    expect(title("A &#0; &#99999999; b")).toBe("A &#0; &#99999999; b");
  });
  it("asks for several papers' abstracts at once, and gives each its own", async () => {
    const one = (/** @type {string} */ id, text = "") => `<PubmedArticle><MedlineCitation><PMID Version="1">${id}</PMID>${text && `<Abstract><AbstractText>${text}</AbstractText></Abstract>`}</MedlineCitation><ReferenceList><ArticleId IdType="pubmed">7</ArticleId></ReferenceList></PubmedArticle>`;
    const db = databases([["efetch", `<PubmedArticleSet>${one("1", "First.")}${one("2")}${one("3", "Third.")}</PubmedArticleSet>`]]);
    expect(await abstractsOf(db.on, ["1", "2", "3"])).toEqual({ 1: "First.", 2: "", 3: "Third." });
    expect(db.asked.map((a) => a.url.searchParams.get("id"))).toEqual(["1,2,3"]); // PubMed isn't told which was opened
  });
  it("leaves an abstract unknown when PubMed didn't answer, to ask again", async () => {
    const { parts } = await answer("36306735", [["esummary db=pubmed", said({ 36306735: PAPER })]]);
    expect(parts.best.items[0].text).toBeUndefined();
  });
});
