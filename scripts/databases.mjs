// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// What the public databases answer in the end-to-end run and in the store's pictures: their shapes,
// written here, so neither asks the real ones. The gene's record is NCBI's own (in the public domain);
// the papers, data set and assay are made up, by people and journals that don't exist.

/** @type {Record<string, string[]>} */
const FOUND = { gene: ["54209"], pubmed: ["90000001", "90000002"], gds: ["200000001"], pcassay: ["9000001"] };
const paper = (/** @type {string} */ uid, /** @type {string} */ title) => ({ uid, title, authors: [{ name: "Rivera A", authtype: "Author" }, { name: "Okafor D", authtype: "Author" }], source: "Example J Neuroimmunol", fulljournalname: "Example Journal of Neuroimmunology", pubdate: "2026 Dec 1", sortpubdate: "2026/12/01 00:00", volume: "1", issue: "2", pages: "3-9", pubtype: ["Journal Article"], articleids: [{ idtype: "doi", value: `10.5555/${uid}` }] });
/** @type {Record<string, object>} */
const RECORDS = {
  54209: { uid: "54209", name: "TREM2", nomenclaturesymbol: "TREM2", nomenclaturename: "triggering receptor expressed on myeloid cells 2", otheraliases: "AD17, PLOSL2, TREM-2, Trem2a, Trem2b, Trem2c", otherdesignations: "", chromosome: "6", maplocation: "6p21.1", summary: "This gene encodes a membrane protein that forms a receptor signaling complex with the TYRO protein tyrosine kinase binding protein. The encoded protein functions in immune response and may be involved in chronic inflammation by triggering the production of constitutive inflammatory cytokines. [provided by RefSeq, Nov 2012]", organism: { scientificname: "Homo sapiens", taxid: 9606 } },
  90000001: paper("90000001", "How microglia find plaques"),
  90000002: paper("90000002", "A second paper about microglia"),
  200000001: { uid: "200000001", accession: "GSE000001", title: "Microglia with and without the receptor", summary: "Single cells.", taxon: "Mus musculus", n_samples: "12", pdat: "2026/11/01", gdstype: "Expression profiling by high throughput sequencing", entrytype: "GSE" },
  9000001: { uid: "9000001", aid: "9000001", assayname: "Binding to the receptor", assaydescription: "", currentsourcename: "ChEMBL", activesidcount: "4", totalsidcount: "12" },
};

/** The CFDE Workbench's: the gene is real, the project and the gene set are made up. */
const WORKBENCH = [
  { type: "gene", id: "g1", slug: "ENSG00000095970", a_label: "TREM2", a_description: "triggering receptor expressed on myeloid cells 2", a_synonyms: '["TREM-2"]', a_entrez: "54209", a_ensembl: "ENSG00000095970" },
  { type: "project", id: "p1", slug: "p1", a_label: "EX000001", a_description: "Lipids of microglia with and without the receptor. Samples were taken at three ages.", m2o_dcc: { a_label: "Metabolomics" } },
  { type: "gene_set", id: "s1", slug: "s1", a_label: "EXAMPLE_TREM2_knockdown_up", m2o_dcc: { a_label: "LINCS" } },
];

/** @param {string} address @param {{ down?: string[], total?: { pubmed?: string, trials?: number } }} [as]  hosts that don't answer, and how many are found */
function answer(address, { down = [], total = {} } = {}) {
  const u = new URL(address);
  if (down.includes(u.host)) return null;
  if (u.host === "cfde.cloud") {
    const asks = JSON.parse(u.searchParams.get("input") ?? "{}");
    const facet = String(asks.facet?.[0] ?? "");
    const data = u.pathname.endsWith("/types") ? { types: [["project", 3], ["file", 6], ["biosample", 344], ["gene_set", 41], ["gene", 900]].map(([key, doc_count]) => ({ key, doc_count })), total: 1294 } : { items: WORKBENCH.filter((d) => facet.split(" OR ").includes(`type:${d.type}`)) };
    return { result: { data } };
  }
  const db = u.searchParams.get("db") ?? "";
  if (u.pathname.endsWith("esearch.fcgi")) return { esearchresult: { count: db === "pubmed" ? total.pubmed ?? "3367" : String(FOUND[db]?.length ?? 0), idlist: FOUND[db] ?? [] } };
  if (u.pathname.endsWith("efetch.fcgi")) return (u.searchParams.get("id") ?? "").split(",").map((id) => `<PubmedArticle><PMID Version="1">${id}</PMID><Abstract><AbstractText Label="BACKGROUND">Microglia gather around plaques.</AbstractText><AbstractText Label="RESULTS">They need the receptor to do so.</AbstractText></Abstract></PubmedArticle>`).join("");
  if (u.pathname.endsWith("esummary.fcgi")) {
    const ids = (u.searchParams.get("id") ?? "").split(",").filter((i) => RECORDS[i]);
    return { result: { uids: ids, ...Object.fromEntries(ids.map((i) => [i, RECORDS[i]])) } };
  }
  if (u.host === "rest.uniprot.org") return { results: [{ primaryAccession: "Q9NZC2", proteinDescription: { recommendedName: { fullName: { value: "Triggering receptor expressed on myeloid cells 2" } } }, genes: [{ geneName: { value: "TREM2" } }], organism: { commonName: "Human", taxonId: 9606 }, sequence: { length: 230 }, comments: [], uniProtKBCrossReferences: [] }] };
  if (u.host === "clinicaltrials.gov") return { studies: [], totalCount: total.trials ?? 0 };
  if (u.pathname.endsWith("get_es_data")) return { es_response: { hits: { hits: [], total: { value: 0 } } } };
  return { targets: [], mechanisms: [], molecules: [] };
}

export const isDatabase = (/** @type {string} */ address) => /^https:\/\/(cfde\.cloud|eutils\.ncbi\.nlm\.nih\.gov|rest\.uniprot\.org|www\.ebi\.ac\.uk|clinicaltrials\.gov)\//.test(address);

/** Answer the popup's own request. @param {import("puppeteer-core").HTTPRequest} q @param {Parameters<typeof answer>[1]} [as] */
export function reply(q, as) {
  // With the person's own key, NCBI's questions are in the body.
  const asked = q.method() === "POST" ? `${q.url()}?${q.postData() ?? ""}` : q.url();
  const body = answer(asked, as);
  const headers = { "access-control-allow-origin": "*" };
  return body === null ? q.respond({ status: 503, headers }) : q.respond({ status: 200, headers, contentType: "application/json", body: typeof body === "string" ? body : JSON.stringify(body) });
}
