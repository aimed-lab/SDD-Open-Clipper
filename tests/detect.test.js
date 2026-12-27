// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { cleanTitle, detect, idRef, isSafeRef, isoDate, linkRef, looksLikeName, normalizeUrl, publicUrl, quoteRef, thingKeys } from "../src/lib/detect.js";
import { LIMITS } from "../src/lib/types.js";

const meta = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v : [v]]));

/** What nearly every news site puts on an article: its publisher and its author too, neither the subject. */
const AROUND = [{ types: ["WebPage"] }, { types: ["ImageObject"] }, { types: ["BreadcrumbList"] }, { types: ["WebSite"], name: "The Site" }, { types: ["Organization"], name: "The Site" }];
/** A news article, as its page describes itself. */
const EMJ = {
  title: "AI Speeds Cancer Drug Discovery, Trials Remain Hurdle - EMJ",
  h1: "AI for Cancer Research May Speed Drug Discovery, but Hurdles Remain",
  meta: meta({ "og:type": "article", "og:title": "AI for Cancer Research May Speed Drug Discovery, but Hurdles Remain", "og:site_name": "European Medical Journal", "article:published_time": "2026-12-20T08:00:00+00:00", author: "Morgan Mullings" }),
  jsonld: [{ types: ["Article"], name: "AI for Cancer Research May Speed Drug Discovery, but Hurdles Remain", datePublished: "2026-12-20" }, ...AROUND, { types: ["Person"], name: "Morgan Mullings" }],
};

/** [address, page metadata, kind, ref] for each kind of thing people collect. */
const CASES = [
  // Papers and preprints
  ["https://pubmed.ncbi.nlm.nih.gov/32015507/", {}, "paper", "pubmed:32015507"],
  ["https://doi.org/10.1038/s41586-020-2012-7", {}, "paper", "doi:10.1038/s41586-020-2012-7"],
  [
    "https://www.nature.com/articles/s41586-020-2012-7?utm_source=x",
    { meta: meta({ citation_doi: "10.1038/s41586-020-2012-7", citation_title: "A pneumonia outbreak", citation_author: ["Zhou, P.", "Yang, X."] }) },
    "paper",
    "doi:10.1038/s41586-020-2012-7",
  ],
  // A journal whose pages also carry og:type article and a news-like date is still a paper.
  [
    "https://www.cell.com/cell/fulltext/S0092-8674(20)30229-4",
    { meta: meta({ citation_doi: "10.1016/j.cell.2020.02.058", citation_title: "Structure of the spike", "og:type": "article", "article:published_time": "2020-03-09" }), jsonld: [{ types: ["Article"] }, ...AROUND] },
    "paper",
    "doi:10.1016/j.cell.2020.02.058",
  ],
  ["https://www.biorxiv.org/content/10.1101/2020.03.22.002386v3.full", {}, "preprint", "doi:10.1101/2020.03.22.002386"],
  ["https://arxiv.org/abs/2106.01345v2", {}, "preprint", "doi:10.48550/arxiv.2106.01345"],
  // Links and PDFs have no metadata to read: the address is all there is.
  ["https://www.nature.com/articles/s41586-020-2012-7.pdf", {}, "paper", "doi:10.1038/s41586-020-2012-7"],
  ["https://www.nature.com/articles/nature12373", {}, "paper", "doi:10.1038/nature12373"],
  ["https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0230000", {}, "paper", "doi:10.1371/journal.pone.0230000"],
  ["https://elifesciences.org/articles/54321", {}, "paper", "doi:10.7554/elife.54321"],
  ["https://www.biorxiv.org/content/biorxiv/early/2020/03/23/2020.03.22.002386.full.pdf", {}, "preprint", "doi:10.1101/2020.03.22.002386"],
  ["https://openreview.net/forum?id=YicbFdNTTy", {}, "paper", "openreview:YicbFdNTTy"],
  ["https://openreview.net/profile?id=~Ada_Lovelace1", {}, "expert", null],
  ["https://www.semanticscholar.org/paper/Attention-is-All-you-Need/204e3073870fae3d05bcbc2f6a8e263d9b72e776", {}, "paper", "semanticscholar:204e3073870fae3d05bcbc2f6a8e263d9b72e776"],
  ["https://www.sciencedirect.com/science/article/pii/S0092867420302294", {}, "paper", null],
  ["https://www.mdpi.com/1420-3049/25/1/1", {}, "paper", null],
  ["https://jamanetwork.com/journals/jama/fullarticle/2762130", {}, "paper", null],
  // As ICML's site describes a poster (22 Dec 2026).
  ["https://icml.cc/virtual/2024/poster/33000", { h1: "Structure-Aware E(3)-Invariant Molecular Conformer Aggregation Networks", jsonld: [{ types: ["CreativeWork"] }] }, "paper", null],
  ["https://neurips.cc/virtual/2024/invited-talk/101127", {}, "talk", null],
  ["https://neurips.cc/virtual/2024/workshop/84710", {}, "event", null],
  // News
  ["https://www.emjreviews.com/oncology/news/ai-for-cancer-research-may-speed-drug-discovery-but-hurdles-remain/", EMJ, "news", null],
  ["https://www.nature.com/articles/d41586-024-01234-5", { meta: meta({ citation_doi: "10.1038/d41586-024-01234-5", citation_title: "AI drug hits the clinic" }) }, "news", "doi:10.1038/d41586-024-01234-5"],
  ["https://www.statnews.com/2026/12/18/fda-approves-first-drug/", {}, "news", null],
  ["https://www.fda.gov/news-events/press-announcements/fda-approves-new-treatment", {}, "news", null],
  ["https://example.org/blog/notes-on-assays", {}, "news", null],
  // Trials, approvals, patents, grants
  ["https://clinicaltrials.gov/study/NCT04280705?tab=results", {}, "trial", "clinicaltrials:NCT04280705"],
  ["https://www.isrctn.com/ISRCTN83971151", {}, "trial", "isrctn:ISRCTN83971151"],
  ["https://www.accessdata.fda.gov/scripts/cder/daf/index.cfm?event=overview.process&ApplNo=214187", {}, "approval", "fda_appl:214187"],
  ["https://www.ema.europa.eu/en/medicines/human/EPAR/keytruda", {}, "approval", null],
  ["https://patents.google.com/patent/US10202342B2/en", {}, "patent", "patent:US10202342"],
  ["https://patents.google.com/patent/WO2020123456A1/en", {}, "patent", "patent:WO2020123456A1"],
  ["https://patentscope.wipo.int/search/en/detail.jsf?docId=WO2020123456", {}, "patent", "patent:WO2020123456"],
  ["https://ppubs.uspto.gov/pubwebapp/external.html?q=11111111.pn.", {}, "patent", "patent:US11111111"],
  ["https://reporter.nih.gov/project-details/11345095", { title: "RePORT ⟩ RePORTER", heading: "Targeting KRAS" }, "grant", "nih_appl:11345095"],
  ["https://www.grants.gov/search-results-detail/357955", { title: "Search Results Detail | Grants.gov", h1: "VIEW GRANT OPPORTUNITY" }, "grant", "grants_gov:357955"],
  ["https://www.nsf.gov/awardsearch/showAward?AWD_ID=2239103", {}, "grant", "nsf:2239103"],
  ["https://cordis.europa.eu/project/id/101057404", {}, "grant", "cordis:101057404"],
  ["https://www.michaeljfox.org/grant/targeting-lrrk2", { h1: "Targeting LRRK2 grant" }, "grant", null],
  ["https://www.michaeljfox.org/funding-opportunities", { title: "Funding Opportunities | Parkinson's Disease" }, "grant", null],
  // Drugs, compounds, targets, gene sets, terms
  ["https://go.drugbank.com/drugs/DB00945", {}, "drug", "drugbank:DB00945"],
  ["https://www.ebi.ac.uk/chembl/explore/compound/CHEMBL25", {}, "compound", "chembl:CHEMBL25"],
  ["https://pubchem.ncbi.nlm.nih.gov/compound/2244", {}, "compound", "pubchem:2244"],
  ["https://www.genome.jp/pathway/hsa04012", {}, "target", "kegg_pathway:hsa04012"],
  ["https://www.ebi.ac.uk/chembl/explore/target/CHEMBL203", {}, "target", "chembl:CHEMBL203"],
  ["https://www.uniprot.org/uniprotkb/P00533/entry", {}, "target", "uniprot:P00533"],
  ["https://www.ncbi.nlm.nih.gov/gene/1956", {}, "target", "ncbigene:1956"],
  ["https://www.rcsb.org/structure/1M17", {}, "target", "pdb:1M17"],
  ["https://www.gsea-msigdb.org/gsea/msigdb/human/geneset/HALLMARK_HYPOXIA.html", {}, "geneset", "msigdb:HALLMARK_HYPOXIA"],
  [
    "https://www.ebi.ac.uk/ols4/ontologies/mondo/classes/http%253A%252F%252Fpurl.obolibrary.org%252Fobo%252FMONDO_0005148",
    {},
    "ontology_term",
    "mondo:0005148",
  ],
  ["http://purl.obolibrary.org/obo/GO_0008150", {}, "ontology_term", "go:0008150"],
  // People, organizations, talks, events
  ["https://orcid.org/0000-0002-1825-0097", {}, "expert", "orcid:0000-0002-1825-0097"],
  ["https://scholar.google.com/citations?user=abcDEF12345&hl=en", {}, "expert", "gscholar:abcDEF12345"],
  ["https://www.linkedin.com/in/ada-lovelace/", {}, "expert", null],
  ["https://medicine.example.edu/faculty/ada-lovelace/", { h1: "Ada Lovelace, PhD", jsonld: AROUND }, "expert", null],
  ["https://medicine.example.edu/faculty/research-centers/", { h1: "Research Centers" }, "webpage", null],
  // As MIT Biology's site describes a professor's page: og:type article, and a page date (22 Dec 2026).
  [
    "https://biology.mit.edu/profile/angelika-amon/",
    { title: "Angelika Amon - MIT Department of Biology", h1: "Angelika Amon", meta: meta({ "og:type": "article", "og:title": "Angelika Amon - MIT Department of Biology" }), jsonld: [{ types: ["WebPage"], datePublished: "2017-11-20" }, { types: ["WebSite"], name: "MIT Department of Biology" }] },
    "expert",
    null,
  ],
  ["https://scholars.example.edu/37361-ada-lovelace", { h1: "Ada Lovelace" }, "expert", null],
  ["https://scholars.example.edu/", { h1: "Scholars at Example" }, "organization", null],
  ["https://ror.org/008s83205", {}, "organization", "ror:008s83205"],
  ["https://www.example-institute.org/", { jsonld: [{ types: ["Organization"], name: "Example Institute" }, { types: ["WebSite"] }] }, "organization", null],
  ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", {}, "talk", "youtube:dQw4w9WgXcQ"],
  ["https://www.eventbrite.com/e/ai-in-drug-discovery-tickets-123", {}, "event", null],
  ["https://www.example.org/meetings/attis-2027", { jsonld: [{ types: ["Event"], name: "ATTIS 2027" }, ...AROUND] }, "event", null],
  ["https://www.meetup.com/find/?keywords=drug%20discovery", {}, "webpage", null],
  // Data and tools
  ["https://www.ncbi.nlm.nih.gov/geo/query/acc.cgi?acc=GSE183947", {}, "dataset", "geo:GSE183947"],
  ["https://zenodo.org/records/7614589", { jsonld: [{ types: ["Dataset"], name: "Cell atlas" }] }, "dataset", "zenodo:7614589"],
  ["https://www.synapse.org/#!Synapse:syn2580853", {}, "dataset", "synapse:syn2580853"],
  ["https://huggingface.co/datasets/owner/cell-images", {}, "dataset", "huggingface_dataset:owner/cell-images"],
  ["https://github.com/nf-core/rnaseq/tree/master", {}, "tool", "github:nf-core/rnaseq"],
  ["https://nf-co.re/rnaseq/3.14.0", {}, "tool", "nfcore:rnaseq"],
  ["https://pypi.org/project/RDKit/", {}, "tool", "pypi:rdkit"],
  ["https://bioconductor.org/packages/release/bioc/html/DESeq2.html", {}, "tool", "bioconductor:DESeq2"],
  // Projects
  ["https://www.kaggle.com/competitions/stanford-covid-vaccine", {}, "project", "kaggle_competition:stanford-covid-vaccine"],
  // Vendors and instruments
  ["https://www.sigmaaldrich.com/US/en/product/sigma/a5376", {}, "vendor", null],
  ["https://www.illumina.com/systems/sequencing-platforms/novaseq-x.html", {}, "instrument", null],
  ["https://shop.example-labs.com/p/benchtop-centrifuge", { h1: "Benchtop centrifuge 5430", jsonld: [{ types: ["Product"], name: "Benchtop centrifuge 5430" }] }, "instrument", null],
  // Recordings, wherever they're kept; a page that only shows one keeps its own kind.
  ["https://www.broad.example.org/seminars/network-medicine", { meta: meta({ "og:type": "video.other" }) }, "talk", null],
  ["https://show.example.org/42-kinases", { jsonld: [{ types: ["PodcastEpisode"], name: "Kinases" }] }, "talk", null],
  ["https://lab.example.edu/webinars/7", { jsonld: [{ types: ["VideoObject"], name: "Assay design" }] }, "talk", null],
  ["https://lab.example.edu/protocols/lysis", { jsonld: [{ types: ["VideoObject"], name: "How to lyse" }] }, "webpage", null],
  // Anything else
  ["https://en.wikipedia.org/wiki/Kinase", { jsonld: [{ types: ["Article"], name: "Kinase", datePublished: "2003-01-01" }] }, "webpage", null],
  ["https://lab.example.edu/protocols/western-blot", { title: "Western blot" }, "webpage", null],
];

describe("detect", () => {
  it.each(CASES)("%s is a %s", (url, page, kind, ref) => {
    const d = detect({ url, page });
    expect(d.kind).toBe(kind);
    expect(idRef(d.kind, d.ids)).toBe(ref);
    if (ref) expect(isSafeRef(ref, url)).toBe(true);
  });

  it("reads the article's own title, authors and journal", () => {
    const d = detect({
      url: "https://www.nature.com/articles/s41586-020-2012-7",
      page: {
        title: "A pneumonia outbreak associated with a new coronavirus | Nature",
        meta: meta({
          citation_title: "A pneumonia outbreak associated with a new coronavirus of probable bat origin",
          citation_author: ["Zhou, Peng", "Yang, Xing-Lou"],
          citation_journal_title: "Nature",
          citation_publication_date: "2020/03/12",
          "og:description": "  An outbreak \n of pneumonia  ",
        }),
      },
    });
    expect(d.title).toBe("A pneumonia outbreak associated with a new coronavirus of probable bat origin");
    expect(d.authors).toEqual(["Zhou, Peng", "Yang, Xing-Lou"]);
    expect(d.journal).toBe("Nature");
    expect(d.published).toBe("2020/03/12");
    expect(d.summary).toBe("An outbreak of pneumonia");
    expect(d.site).toBe("nature.com");
  });

  it("falls back to schema.org types when the address says nothing", () => {
    expect(detect({ url: "https://lab.example.edu/tools/x", page: { jsonld: [{ types: ["SoftwareApplication"] }] } }).kind).toBe("tool");
    expect(detect({ url: "https://lab.example.edu/p/1", page: { jsonld: [{ types: ["ScholarlyArticle"] }] } }).kind).toBe("paper");
    expect(detect({ url: "https://lab.example.edu/people/ann", page: { jsonld: [{ types: ["Person"] }] } }).kind).toBe("expert");
  });

  it("reads a news article: its headline, where it ran, who wrote it and when", () => {
    const d = detect({ url: "https://www.emjreviews.com/oncology/news/ai-for-cancer-research-may-speed-drug-discovery-but-hurdles-remain/", page: EMJ });
    expect(d).toMatchObject({
      kind: "news",
      title: "AI for Cancer Research May Speed Drug Discovery, but Hurdles Remain",
      journal: "European Medical Journal",
      authors: ["Morgan Mullings"],
      published: "2026-12-20T08:00:00+00:00",
    });
  });

  it("doesn't take the author or publisher every article lists for its subject", () => {
    const page = { h1: "A story", jsonld: [{ types: ["BlogPosting"], name: "A story", datePublished: "2026-01-02" }, ...AROUND, { types: ["Person"], name: "Ada Lovelace" }] };
    expect(detect({ url: "https://www.example.org/2026/a-story", page }).kind).toBe("news");
  });

  it("uses the page's own title where a registry shares one title on every page", () => {
    expect(detect({ url: "https://reporter.nih.gov/project-details/11345095", page: { title: "RePORT ⟩ RePORTER", heading: "Targeting KRAS in lung cancer" } }).title).toBe("Targeting KRAS in lung cancer");
    // One og:title on every profile: the page's own h1 and title agree on the name.
    expect(detect({ url: "https://experts.example.org/experts/ada-lovelace", page: { title: "Ada Lovelace · Example Experts", h1: "Ada Lovelace", meta: meta({ "og:title": "Example Experts · Find an expert" }) } })).toMatchObject({ kind: "expert", title: "Ada Lovelace" });
  });

  it("takes the title from a long one that lists the site's sections too", () => {
    const long = "Inspection Services for Zero Waste | ZDZW | Project | Fact Sheet | HORIZON | CORDIS | European Commission";
    expect(detect({ url: "https://cordis.europa.eu/project/id/101057404", page: { title: long, h1: "Inspection Services for Zero Waste", meta: meta({ "og:title": long }) } }).title).toBe("Inspection Services for Zero Waste");
  });

  it("reads a patent's inventors, and the date it was granted, not filed", () => {
    const d = detect({
      url: "https://patents.google.com/patent/US10202342B2/en",
      page: { title: "US10202342B2 - Targeted delivery - Google Patents", h1: "Patents", meta: { "dc.title": ["Targeted delivery of imaging probes"], "dc.date": ["2010-12-22", "2019-02-12"], "dc.contributor": ["Ada Lovelace", "Example University"] } },
    });
    expect(d).toMatchObject({ kind: "patent", title: "Targeted delivery of imaging probes", published: "2019-02-12", authors: ["Ada Lovelace", "Example University"] });
  });

  it("finds a trial number in a paper's title without calling the paper a trial", () => {
    const d = detect({ url: "https://journal.example.com/article/1", page: { meta: meta({ citation_title: "Results of NCT01234567", citation_doi: "10.1000/xyz" }) } });
    expect(d.kind).toBe("paper");
    expect(d.ids.nct).toBe("NCT01234567");
  });

  it("drops a site's name from the page title", () => {
    expect(cleanTitle("EGFR inhibitors in NSCLC - PubMed", "pubmed.ncbi.nlm.nih.gov", null)).toBe("EGFR inhibitors in NSCLC");
    expect(cleanTitle("Aspirin | DrugBank Online", "go.drugbank.com", null)).toBe("Aspirin");
    expect(cleanTitle("Kinase assays: a primer", "example.org", null)).toBe("Kinase assays: a primer");
  });
});

it("knows WIPO's and Google's names for one application as the same patent", () => {
  const a = thingKeys({ kind: "patent", url: "https://patentscope.wipo.int/search/en/detail.jsf?docId=WO2020123456" });
  const b = thingKeys({ kind: "patent", url: "https://patents.google.com/patent/WO2020123456A1/en" });
  expect([...a].some((k) => b.has(k))).toBe(true);
});

describe("publicUrl", () => {
  it.each([
    ["https://pubmed-ncbi-nlm-nih-gov.example.idm.oclc.org/41825226/", "https://pubmed.ncbi.nlm.nih.gov/41825226/"],
    ["https://www-sciencedirect-com.ezproxy.lib.example.edu/science/article/pii/S0092867420302294?via=ihub", "https://www.sciencedirect.com/science/article/pii/S0092867420302294?via=ihub"],
    ["https://www.nature.com.proxy.library.example.edu/articles/x", "https://www.nature.com/articles/x"],
    ["https://www-gsea-msigdb-org.example.idm.oclc.org/gsea/", "https://www.gsea-msigdb.org/gsea/"],
    ["https://example.idm.oclc.org/login?url=https://doi.org/10.1038/x", "https://doi.org/10.1038/x"],
    // Not a proxied page: as it is.
    ["https://example.idm.oclc.org/login", "https://example.idm.oclc.org/login"],
    ["https://proxy.example.com/guide", "https://proxy.example.com/guide"],
    ["https://docs.nginx-proxy-manager.example.com/setup", "https://docs.nginx-proxy-manager.example.com/setup"],
    ["https://www.nature.com/articles/x", "https://www.nature.com/articles/x"],
  ])("%s is %s", (from, to) => expect(publicUrl(from)).toBe(to));

  it("makes a paper opened through a library the same paper", () => {
    const d = detect({ url: publicUrl("https://pubmed-ncbi-nlm-nih-gov.example.idm.oclc.org/41825226/") });
    expect([d.kind, idRef(d.kind, d.ids)]).toEqual(["paper", "pubmed:41825226"]);
  });
});

describe("looksLikeName", () => {
  it.each(["Ada Lovelace", "Dr. Jan van der Berg", "Jean-Luc O’Neil, MD, PhD", "Xiu-Ying Wang (she/her)"])("%s is a person's name", (s) => expect(looksLikeName(s)).toBe(true));
  it.each(["Our Team", "Research Centers", "Kinase", "Department of Medicine", "Ada", "Top 10 Drugs", "Western blot protocol"])("%s isn't", (s) => expect(looksLikeName(s)).toBe(false));
});

describe("isoDate", () => {
  it.each([
    ["2020/03/12", "2020-03-12"],
    ["2026-12-20T08:00:00+00:00", "2026-12-20"],
    ["2024-3", "2024-03"],
    ["2019", "2019"],
    ["December 20, 2026", "2026-12-20"],
    ["20 Dec 2026", "2026-12-20"],
    ["Winter issue", null],
    ["", null],
    [null, null],
  ])("%s is %s", (raw, iso) => expect(isoDate(raw)).toBe(iso));
});

describe("thingKeys", () => {
  const share = (a, b) => [...thingKeys(a)].some((k) => thingKeys(b).has(k));

  it("knows one paper by its DOI, its PubMed number and its page", () => {
    const clip = { kind: "paper", ref: "doi:10.1038/s41586-020-2012-7", url: "https://www.nature.com/articles/s41586-020-2012-7", ids: { doi: "10.1038/s41586-020-2012-7", pmid: "32015507" } };
    expect(share(clip, { kind: "paper", ref: "openalex:W3001118548", url: "https://doi.org/10.1038/S41586-020-2012-7" })).toBe(true); // as another program names it
    expect(share(clip, { kind: "paper", ref: "pubmed:32015507" })).toBe(true);
    expect(share(clip, { kind: "paper", ref: "pmid:32015507" })).toBe(true); // another name for the same number
    expect(share(clip, { kind: "paper", ref: "doi:10.1038/other", url: "https://doi.org/10.1038/other" })).toBe(false);
  });

  it("keeps a passage apart from the page it's on", () => {
    const url = "https://example.org/paper";
    expect(share({ kind: "webpage", ref: "quote:abc", url }, { kind: "webpage", ref: "link:def", url })).toBe(false);
  });
});

describe("refs", () => {
  it("never use file: as a source, and keep to one pattern", () => {
    expect(isSafeRef("file:abc")).toBe(false);
    expect(isSafeRef("doi:10.1/a b")).toBe(false);
    expect(isSafeRef("Doi:10.1/ab")).toBe(false);
    expect(isSafeRef("doi:10.1/ab")).toBe(true);
  });

  it("gives the same page the same link ref however it was reached", async () => {
    const a = await linkRef("https://www.example.org/a/b/?utm_source=x&z=2&a=1#top");
    const b = await linkRef("http://example.org/a/b?a=1&z=2&fbclid=123");
    expect(a).toBe(b);
    expect(a).toMatch(/^link:[0-9a-f]{40}$/);
    expect(LIMITS.REF_RE.test(a)).toBe(true);
    expect(await linkRef("https://example.org/a/c")).not.toBe(a);
  });

  it("normalizes addresses", () => {
    expect(normalizeUrl("https://WWW.Example.org:443//x//y/?b=2&utm_medium=m&a=1#f")).toBe("example.org/x/y?a=1&b=2");
    expect(normalizeUrl("http://example.org:8080/")).toBe("example.org:8080/");
  });

  it("keeps an address that lives in the fragment", () => {
    expect(normalizeUrl("https://www.synapse.org/#!Synapse:syn2580853")).toBe("synapse.org/#!Synapse:syn2580853");
  });

  it("gives each passage its own quote ref, ignoring case and spacing", async () => {
    const p = "https://example.org/paper";
    const q1 = await quoteRef(p, "EGFR  is\nmutated");
    expect(q1).toBe(await quoteRef(`${p}#sec2`, "egfr is mutated"));
    expect(q1).not.toBe(await quoteRef(p, "KRAS is mutated"));
    expect(q1).toMatch(/^quote:[0-9a-f]{40}$/);
  });
});
