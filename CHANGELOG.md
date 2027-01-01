# Changelog

## Not released yet

* Short names that no database lists, such as CKD, NSCLC and MTX, are read from the papers that spell them out.
* A gene's symbol that is also short for a disease, such as CAD, PAH and DMD, gives both, the gene first.
* A name that ends a protein's longer name, such as survivin, finds that protein.
* A drug's trade name comes before a gene that only has it as an alias.
* When NCBI or UniProt doesn't answer, it says so instead of "Nothing found".

## 0.5.1

The first version of SDD Open Clipper as a project of its own.

* Look up genes, proteins, drugs and diseases by any of their names, and variants, trials, papers and topics in NCBI, UniProt, ChEMBL and ClinicalTrials.gov.
* Save 23 kinds of things from any page, filed by kind, with no account.
* Export the library as RIS, CSV or JSON, and read the JSON file back in.
