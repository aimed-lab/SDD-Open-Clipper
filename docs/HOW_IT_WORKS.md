# How it works

A Manifest V3 extension in plain JavaScript modules. There is no framework and no bundler: `npm run build`
copies `src/` to `dist/unpacked/` and packs it. Types are in JSDoc comments and checked by TypeScript.

## From a page to the library

1. The person presses the button, a shortcut or the right-click menu. Only then does the browser let the
   extension into that one tab (`activeTab`).
2. `lib/capture.js` runs `lib/extract.js` in the page, once. It returns what the page says about itself: its
   meta tags, structured data, headings, the highlighted words.
3. `lib/detect.js` works out what it is from the address and those facts, and finds its identifiers. It is all
   plain functions, with no browser in them, and most of the tests are about it.
4. `lib/people.js` finds the people on it, and `lib/skills.js` the skills for AI agents.
5. The popup (`popup/popup.js`) shows it. The person may change the type, the title, the folder.
6. `lib/filing.js` finds the folder for its type and whether the same thing is there already, and
   `lib/item.js` makes the item. Its name (`ref`) comes from its best identifier, such as
   `doi:10.1038/s41586-020-2012-7`, or from its address when it has none.
7. `background.js` writes it to the browser's storage, and is the only one that does.

## Events

`extract.js` reads an event's start, end and place from its structured data, and `lib/event.js` puts them in words, as the page gives
them. Sharing one is an ordinary link to SDD Public's form (`CHANNEL` in `lib/about.js`), which `shareLink` fills in through its address. The
names in that address belong to the form, so they change only when the form's do. The place in parts (`Suggestion.event`) is for this link
alone: a saved event keeps its dates and its place in words. A page that lists several events gives none of them.

## The library

The library is a list of entries in `chrome.storage.local`, oldest first (`lib/queue.js`). Each is one of two:

* `folder.create`: a folder, or a collection in a folder. There are no deeper levels.
* `item.add`: a saved thing, with its `kind`, `ref`, `title`, `summary`, `note`, `url` and `data`.

`lib/library.js` turns the list into folders and items for the popup. Moving an item or changing its note
changes its entry in place. `lib/export.js` turns the list into RIS, CSV or JSON, and
`lib/import.js` reads the JSON back in. A file can come from anyone, so each value in it is checked and cut as if it were
being saved then, and only `https` addresses are kept.

Every entry has a key of its own and says one whole change, so a version that syncs a library somewhere can send
them in order and know which ones arrived.

## Looking up

`lib/lookup.js` first works out what was typed: an identifier (a variant's is its rs number), a link that holds one, or words.
Then it asks the databases that can answer, and gives each part of the answer to the popup as it comes. The
addresses are in `SOURCES`, and the manifest's `connect-src` holds the same list, so the browser refuses any
other. A test compares the two.

NCBI allows three requests a second, or ten with a person's own key, and `asker()` keeps to that. NCBI also
asks every program for a name and an address to write to: they are in `lib/about.js`. **Change them in a
version of your own.** Otherwise a mistake in yours could get everyone's blocked.

A gene, a protein, a drug or a disease is found by any of its names, and only when a name is the same but for case,
spaces and dashes. Genes' names come from NCBI Gene (and UniProt), drugs' from ChEMBL, and diseases' from MeSH and
MedGen at NCBI. MedGen knows short names such as `ALS`, and gives the MeSH term that ChEMBL lists drugs under.

Many short names, such as `CKD` or `MTX`, are in none of those lists, or are there only as an old name of some gene.
So for a short name that isn't a gene's symbol, `spelledOut()` reads the abstracts of up to 60 papers at PubMed that
use it, and counts what they write before it in brackets: "chronic kidney disease (CKD)". Three papers have to agree.
Those words are then looked up, and that answer comes first and says why. PubMed only says what people mean by it:
what it is still comes from the database for that kind of thing.

A gene's own symbol, such as `CAD`, gives the gene first. When most of those papers mean a disease by it, here coronary
artery disease, the disease joins it a few seconds later.

The CFDE Workbench is asked first, by what its own search page asks itself. That isn't documented and may change; when it fails, that
part of the answer says so and the rest goes on. `commonFund()` asks four things at once: how much there is of each type, the things
by that name, projects, and gene sets. The Workbench puts the most connected things first, so only a thing whose name or synonym
is what was typed is shown as its page. When it has none, the best answer's own name is tried too, which is how `Gleevec` finds
imatinib there. It sends no CORS header, so the browser lets the extension read its answers only with the host permission below.

ChEMBL is asked in two ways. The search index behind its own website answers in about a second, but isn't documented
and may change. Its documented service can take half a minute or give up. So the index is asked first, and the
service when the index fails. When neither answers, the popup says so.

## Editions

What one version of the Clipper does differently from another is in two files: `lib/about.js` (its name, its links, who made it)
and `lib/edition.js` (its folders, what it writes in an item, which agreement people pressed, and how to know pages of sites of
its own). A version of yours that changes only those two can copy the rest of `src/lib/` from here again at any time. Keep what is particular to
one edition out of the other files.

## To add

* **A kind of thing:** a line in `TYPES` (`lib/types.js`), a shape in `ui/icons.js`, a colour in `ui/look.js`,
  and how to know it in `inferKind()` (`lib/detect.js`).
* **An identifier:** a pattern in `collectIds()`, a label in `ID_LABELS`, and its place in `idRef()`, all in
  `lib/detect.js`.
* **An organism:** a line in `SPECIES` (`lib/lookup.js`).
* **An export format:** a line in `FORMATS` and a function in `lib/export.js`.
* **A database:** see [CONTRIBUTING.md](../CONTRIBUTING.md) first, since people are promised which ones are asked.

## Permissions

| Permission | Why |
| --- | --- |
| `activeTab` | Read the page the person uses the extension on, only after they ask. |
| `scripting` | Run the one-time reader in that page, and show the "Saved" note with Undo. |
| `contextMenus` | "Look up", "Save page", "Save link", "Save highlighted text" and "Quick save". |
| `storage`, `unlimitedStorage` | Keep the library, which can pass the usual 10 MB. |
| `alarms` | Forget the last look-up answer after half an hour. |
| `https://cfde.cloud/*` (host) | Read the CFDE Workbench's answers to a look-up. No script runs in its pages because of it. |

That is the only host permission, so it can't read any other site by itself.

## Tests

`npm test` runs the unit tests without a browser. `npm run try` builds the extension and goes through it in a
real one, with sample answers from `scripts/databases.mjs`: no test asks the real databases.

## Releases

Each version has two zips with the same number. The open one is built from this repository alone and is on its releases page:
`sdd-open-clipper-<version>-open.zip`. The one in the Chrome and Edge stores is the same open code with SDD's sign-in and sync
added, which are not public. The open one says "open build" in the browser's list of extensions and in its menu.

A merge to `main` that raises the version is the release: `.github/workflows/release.yml` tests it, tags it and puts the zip on the page.
