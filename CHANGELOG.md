# Changelog

## Next

* **Share an event in one press.** Share to the CFDE channel opens SDD Public's form for an event, filled in with its title, description, dates and place. You check it and send it, and the channel's moderators approve it. You can choose another community there. It is offered before you save, after, and in your library.
* Everyone is asked to agree again, because pressing it gives SDD Public the event's details.
* A page that lists several events no longer gives the dates of the first one.

## 1.0.1

* When NCBI says it has too many requests, Look up waits its turn before it asks again, so it doesn't add to them.
* The window for sharing an event has room around its text.
* The code for signing in to an account, which was switched off, is gone. The Clipper works as before, without an account.
* The open build says "open build" in the browser's list of extensions and in its menu, so it can be told from the one in the stores.

## 1.0.0

* Look up searches the CFDE Workbench first: what the NIH Common Fund programs have on a gene, a disease, a drug or a topic. This needs a permission for cfde.cloud, and everyone is asked to agree again.
* Events are saved with their dates and place, also from Zoom, Cvent, Teams and organizations' own pages, and can be shared to the CFDE channel on SDD Public.
* Pages of the CFDE Workbench are known for what they are: genes, diseases, compounds, gene sets and projects.
* The Clipper says who created it, Dr. Jake Chen, and that it is open source.
* A user guide and an FAQ, in `docs/`.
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
