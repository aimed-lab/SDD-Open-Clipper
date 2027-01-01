# SDD Open Clipper

**Open source, created by Dr. Jake Chen.**

A browser extension for biomedical research, for Chrome, Edge and other Chromium browsers. Search the data of the NIH
Common Fund Data Ecosystem (CFDE). Look up a gene,
protein, drug, disease, variant, assay, paper or trial without leaving the page you're on, save what you find, and
take it with you to Zotero, EndNote or a spreadsheet.

Version 1.0.1 has no account, no server and no tracking. What you save stays in your browser.

[![Get it for Google Chrome](assets/get-chrome.svg)](https://chromewebstore.google.com/detail/jnmekldebipfihephlppbohmpjdgpmcd)
[![Get it for Microsoft Edge](assets/get-edge.svg)](https://microsoftedge.microsoft.com/addons/detail/sdd-clipper/hfcchhcddaoakhkgdnkeiimfknpddkke)

The buttons open the browsers' stores. There it still has its earlier name, SDD Clipper, and an earlier version: 0.5.2 for Chrome and
0.5.1 for Edge. That version has an optional SDD account and [its own privacy notice](https://clipper.smartdrugdiscovery.org/privacy).
This page is about the open build, version 1.0.1, which you [load from a folder](docs/USER_GUIDE.md#install-it).

© 2026 [Smart Drug Discovery Network](https://www.smartdrugdiscovery.org). The code here: [Apache License 2.0](LICENSE), with the credit in
[NOTICE](NOTICE). This page and the guides: [CC BY 4.0](docs/LICENSE). [What you may do, and what to keep](#license).

## What it does

**Look up.** Type a word, or highlight one on a page and press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd>.
Your browser asks the public databases itself and shows one answer: what it is, what it acts on, its papers,
trials, assays and data sets, each with a link to its source. What the Common Fund programs have comes
first: files, biosamples, projects and gene sets, and the page each is on. Any of its names will do: `HER2` finds ERBB2, and
`Gleevec` finds imatinib. Nothing is made up by an AI, and nothing is sent
while you type.

| It asks | For |
| --- | --- |
| [CFDE Workbench](https://cfde.cloud/) | data of the NIH Common Fund programs: files, biosamples, projects, gene sets |
| [NCBI](https://www.ncbi.nlm.nih.gov/) | genes, diseases, papers in PubMed, variants, data sets in GEO, assays in PubChem |
| [UniProt](https://www.uniprot.org/) | proteins |
| [ChEMBL](https://www.ebi.ac.uk/chembl/) | drugs, and what they act on |
| [ClinicalTrials.gov](https://clinicaltrials.gov/) | clinical trials |

**Save.** Press the button on any page. The Clipper knows 23 kinds of things (papers, preprints, trials,
patents, grants, data sets, compounds, targets, experts, vendors, skills for AI agents and more) and about 90
identifiers, from DOI and PMID to UniProt, ChEMBL and ORCID. So the same paper from PubMed and from its journal
is one item, and it goes in the right folder by itself.

**Events.** A workshop, webinar or meeting is saved with its dates and place. **Share to the CFDE channel** opens a
form on SDD Public, filled in, for the [CFDE channel](https://public.smartdrugdiscovery.org/c/cfde) or another community. You sign
in there, with your ORCID iD if you like, check it and send it, and the moderators approve it.

**Export.** Your whole library as RIS (Zotero, EndNote, Mendeley), CSV (Excel, Google Sheets) or JSON
(everything, with your folders). The JSON file can be read back in, in another browser or after a new install, and
nothing is saved twice.

## Install

The stores have an earlier version, under its earlier name: [Chrome Web Store](https://chromewebstore.google.com/detail/jnmekldebipfihephlppbohmpjdgpmcd),
[Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/sdd-clipper/hfcchhcddaoakhkgdnkeiimfknpddkke).

For the open build, version 1.0.1, take the zip, with the steps for [Google Chrome](docs/USER_GUIDE.md#install-it-in-google-chrome) or
[Microsoft Edge](docs/USER_GUIDE.md#install-it-in-microsoft-edge).

From the source:

```sh
npm ci
npm run build
```

Open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**, press **Load unpacked** and
choose `dist/unpacked`. You need Node.js 22.12 or later to build it.

The [user guide](docs/USER_GUIDE.md#update-it) also says how to update without losing your library.

## Help

* **[User guide](docs/USER_GUIDE.md):** install it, look things up, save, share an event, export.
* **[FAQ](docs/FAQ.md):** where your things are kept, accounts and ORCID, privacy, and what to do when something doesn't work.

The Help button in the Clipper opens [a page it shares with the official one](https://clipper.smartdrugdiscovery.org/support).
[What differs](docs/HELP.md) is short.

## What it can see

It reads a page only when you press its button, its shortcut or its right-click menu. This isn't only a
promise: the browser won't let the extension ask anyone but those five databases, and the only site it has a
permission for is one of them, `cfde.cloud`, which doesn't answer an extension without it. The browser words that permission as
"Read and change your data on cfde.cloud"; the Clipper uses it for the answers alone. Both are in [`src/manifest.json`](src/manifest.json). Pictures it shows come from the
sites they are on. [PRIVACY.md](PRIVACY.md) says the rest.

Please don't look up anything that identifies a patient: your words go to public databases.

## Work on it

```sh
npm run check   # types, tests, build
npm run try     # the built extension in a real browser, with sample answers (CHROME=/path/to/chromium)
```

Plain JavaScript modules, no framework, nothing bundled and nothing installed at run time: what you read is
what runs. [How it works](docs/HOW_IT_WORKS.md) shows the way around, and
[CONTRIBUTING.md](CONTRIBUTING.md) says how to send a change. Good first ones: a kind of thing it doesn't know,
an identifier it misses, a page it reads badly.

## License

The code is under the [Apache License 2.0](LICENSE). You may use, change and share it, also in a product you
sell. In what you pass on, keep the copyright lines, the license and the credit in [NOTICE](NOTICE), and say in
the files you changed that you changed them.

This page and the texts in [`docs/`](docs) are under [Creative Commons Attribution 4.0](docs/LICENSE) (CC BY 4.0): use them
as you like, with credit to "SDD Open Clipper, by Dr. Jake Chen, Smart Drug Discovery Network" and a link to this repository. Code shown in them is
under the Apache License too.

If it helped a study, please cite it: [CITATION.cff](CITATION.cff), or "Cite this repository" on GitHub.

The names "SDD", "SDD Clipper", "SDD Open Clipper" and "Smart Drug Discovery Network", and their logos and icons,
aren't part of that. You may say that your work is based on SDD Open Clipper. If you give others a version you
changed, first change its name, description and icons (`src/manifest.json`, `src/icons/`) and what
`src/lib/about.js` and `src/lib/edition.js` say, above all the name and address NCBI is given.

The answers belong to the databases they come from, under their own terms. None of their data is in this
repository. SDD Open Clipper isn't made or endorsed by the NIH, the CFDE or any of those databases.

Google Chrome is a trademark of Google LLC, and Microsoft Edge of the Microsoft group of companies. Neither company made or
endorsed SDD Open Clipper.

The copyright in the code is held by Medeolinx, LLC ([NOTICE](NOTICE)).

© 2026 [Smart Drug Discovery Network](https://www.smartdrugdiscovery.org). Created by Dr. Jake Chen.
Questions: smartdrugdiscovery@gmail.com
