# User guide

How to install SDD Open Clipper, look things up, save them, and take them with you. For a question, see the [FAQ](FAQ.md).

This guide is for version 1.0.1, the one in this repository. The pictures show sample data.

* [Install it](#install-it), [update it](#update-it), [remove it](#remove-it)
* [Look something up](#look-something-up)
* [Save a page](#save-a-page)
* [Use your library](#use-your-library)
* [Share an event with the CFDE community](#share-an-event-with-the-cfde-community)
* [Take your library with you](#take-your-library-with-you)
* [Use the keyboard and the right-click menu](#use-the-keyboard-and-the-right-click-menu)

## Install it

You need Chrome, Edge or another Chromium browser, version 116 or later, on a computer.

This guide is about the open build, version 1.0.1, which you load from a folder. The [Chrome Web Store](https://chromewebstore.google.com/detail/jnmekldebipfihephlppbohmpjdgpmcd)
and [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/sdd-clipper/hfcchhcddaoakhkgdnkeiimfknpddkke)
have an earlier version, still named SDD Clipper.

### Install it in Google Chrome

1. **[Download the zip](https://github.com/aimed-lab/SDD-Open-Clipper/releases/download/v1.0.1/sdd-open-clipper-1.0.1-open.zip)**, `sdd-open-clipper-1.0.1-open.zip`.
2. **Unpack it.** Windows: right-click it and choose **Extract All**. Mac: double-click it. Put the folder where it can stay,
   such as Documents. If you move, rename or delete it later, the Clipper stops working.
3. **Open the extensions page.** Type `chrome://extensions` in the address bar and press <kbd>Enter</kbd>.
4. **Turn on Developer mode**, a switch on that page. Google Chrome asks for it when an extension doesn't come from a store. Leave it on
   while you use the Clipper. Load only extensions from people you trust.
5. **Press Load unpacked** and choose the folder from step 2. It is the one with a file called `manifest.json` in it.
6. A welcome page opens. Read **Before you start**, then press **Agree and start** if you agree. Until you do, it reads nothing.
7. **Pin it.** Press the puzzle piece at the top of the browser, then the pin beside SDD Open Clipper.

### Install it in Microsoft Edge

1. **[Download the zip](https://github.com/aimed-lab/SDD-Open-Clipper/releases/download/v1.0.1/sdd-open-clipper-1.0.1-open.zip)**, `sdd-open-clipper-1.0.1-open.zip`.
2. **Unpack it.** Windows: right-click it and choose **Extract All**. Mac: double-click it. Put the folder where it can stay,
   such as Documents. If you move, rename or delete it later, the Clipper stops working.
3. **Open the extensions page.** Type `edge://extensions` in the address bar and press <kbd>Enter</kbd>.
4. **Turn on Developer mode**, a switch on that page. Microsoft Edge asks for it when an extension doesn't come from a store. Leave it on
   while you use the Clipper. Load only extensions from people you trust.
5. **Press Load unpacked** and choose the folder from step 2. It is the one with a file called `manifest.json` in it.
6. A welcome page opens. Read **Before you start**, then press **Agree and start** if you agree. Until you do, it reads nothing.
7. **Pin it.** Press the puzzle piece at the top of the browser, then the pin, which can look like an eye, beside SDD Open Clipper.

The same zip works in both. Every version is on the [Releases page](https://github.com/aimed-lab/sdd-open-clipper/releases). The
"Source code" files there are for programmers. In the zip, `LICENSE` and `NOTICE` say what you may do with it, and who to credit.

### From the source

You need [Node.js](https://nodejs.org/) 22.12 or later. In a copy of this repository:

```sh
npm ci
npm run build
```

Then follow the steps for your browser from step 3, and choose the folder `dist/unpacked`.

## Update it

It doesn't update by itself when it's loaded from a folder.

> **Keep using the same folder.** The browser knows an extension loaded this way by where its folder is. Load a new version from another
> folder and the browser takes it for another extension, with an empty library.

1. Export your library first: **Library**, **Export**, **Everything, to keep**.
2. Empty the Clipper's folder and put the new version's files in it. If you build from the source, run `git pull`, `npm ci` and
   `npm run build` in the same place.
3. On the extensions page, press the round arrow on the Clipper's card.

Your library is still there. If what the Clipper reads or sends has changed, it asks you to agree again.

Did you load it from another folder already? The old one is often still in the list on the extensions page. Put its folder back where it was
if you moved it, export the library from it, and [read the file in](#take-your-library-with-you) in the new one. Then remove the old one.

## Remove it

Export your library first if you want to keep it. **Removing the Clipper deletes everything you saved in it.** Then press **Remove** on its
card on the extensions page, and delete its folder. Turn off Developer mode if nothing else needs it.

## Look something up

<img src="images/look-up.png" width="360" alt="Look up, with TREM2 typed: what the CFDE has comes first, with counts of projects, files, biosamples and gene sets">

Press the Clipper's button, choose **Look up**, type, and press **Go**. Or highlight words on a page, right-click and choose **Look up**.
Nothing is sent while you type.

| Type | Such as | You get |
| --- | --- | --- |
| A gene or protein, by any of its names | `STAT3`, `HER2` | what it is, its other names, drugs that act on it, papers, trials, assays, data sets |
| A disease | `type 2 diabetes`, `ALS` | what it is, drugs approved or tested for it, and the same |
| A drug, by any of its names | `Gleevec` | what it is and acts on, and the same |
| A variant, by its rs number | `rs75932628` | the variant in dbSNP, and papers |
| A topic | `TREM2 microglia` | CFDE resources, papers, trials, assays and data sets |
| An identifier, or a link that holds one | a PMID, PMCID, DOI, NCT, UniProt, Ensembl gene, GEO series (GSE) or ChEMBL number | that one thing, and for most of them what goes with it |

A paper is looked up in PubMed, so a DOI that isn't there finds nothing.

**CFDE resources** come first: what the NIH Common Fund programs have, from the [CFDE Workbench](https://cfde.cloud/). Each number opens
that list there. Then come the answer itself and the other databases. Each part shows the first few, and **See all** opens the rest at
the source.

On each result:

* Its title opens its page at the database it came from.
* The arrow opens it in place. A paper's abstract is there, with **Citation** to copy and **RIS file** for a reference manager.
* The bookmark saves it to your library.

**Another organism.** Press **Human** at the top. You can choose mouse, rat, zebrafish, fruit fly, roundworm or baker's yeast, for genes
and proteins. Your choice is kept.

**Faster answers.** NCBI answers a limited number of questions a second from one network, and a campus can share that limit. With an NCBI API key
of your own it goes faster. Make one in your NCBI account, under API Key Management, and paste it in the same place. It is optional.

The last answer is kept for half an hour, so you can open a result, come back and go on. Your last eight look-ups are under **Lately**,
where **Clear** removes them.

## Save a page

<img src="images/save.png" width="360" alt="The Save screen on a paper's page: its type, title, authors, journal and abstract, and the folder Research, Papers">

1. Open the page and press the Clipper's button. It shows what it found: the type, the title, who made it and when.
2. Change what isn't right. Press the type to choose another. You can also edit the title and choose the folder.
3. Add a note if you like, of at most 100 characters.
4. Press **Save**. **Undo** takes it back.

It puts each type in a folder of its own, and makes the folder the first time:

| Folder | Collections in it | Kept in the folder itself |
| --- | --- | --- |
| Research | Papers, Preprints, News, Clinical trials, Drug approvals, Patents, Grants, Data sets, Gene sets, Ontology terms, Web pages | |
| Drugs | | drugs, compounds |
| Targets | | targets (genes, proteins, pathways) |
| People | Organizations, Talks, Events | experts |
| Suppliers | Vendors, Instruments | |
| Projects | | projects |
| Tools | | AI skills, tools and workflows |

* **A passage.** Highlight it first, then press the button. The passage is saved with a link to its page.
* **A link.** Right-click it and choose **Save link to your library**. The Clipper doesn't open the page behind it, so you get the
  link's name and address.
* **A person.** Choose the type **Expert**. They are saved by name, and the page is kept as evidence. Save them again from another page
  and that page joins the evidence.
* **Skills for AI agents.** On a page that lists several, tick the ones to keep.
* **One project, one place.** Choose a collection, then turn on **Keep saving here, whatever the type**. To stop, choose **By its type**
  as the folder.

## Use your library

Press **Library**. It is one list, by time, type or title. The search box looks in titles, types, authors, sources, notes, web
addresses and folder names, but not in abstracts.

Press an item to see all that's kept about it. There you can change its note, open its page, copy its link, move it to another
folder or a new collection, or remove it. **Undo** is offered for a few seconds after you remove something.

There are two levels: folders, and collections in them. You can make a new one when you save or move an item. You can't rename or
delete one in the Clipper.

## Share an event with the CFDE community

<img src="images/share-event.png" width="360" alt="An event's page in the Clipper, with the button Share to the CFDE channel">

1. Open the event's page and press the Clipper's button.
2. Press **Share to the CFDE channel**. You don't have to save the event first, and you can also do it later, on the event in your library.
3. A form opens on SDD Public, filled in, with the [CFDE channel](https://public.smartdrugdiscovery.org/c/cfde) chosen. Sign in if it asks
   you to (your ORCID iD works).
4. Check the details and press **Send for approval**. The channel's moderators approve it, and then it is on the channel's calendar.

You can choose another community in the form. If you moderate the community, the event is published at once.

Some pages, such as Zoom's sign-up pages, don't give their dates or place in a form the Clipper can read. Fill in what is missing.

Nothing is sent until you press the button, and your note isn't included. For an email or another calendar, **Copy the details as
text** gives you the name, dates, place, link and description. It is there once you have saved the event.

## Take your library with you

<img src="images/export.png" width="360" alt="Your library as a file: for a reference manager, for a spreadsheet, or everything to keep, and Read a copy back in">

In **Library**, press **Export**. Each choice saves your whole library to your downloads.

| Choose | You get | For |
| --- | --- | --- |
| For a reference manager | RIS | Zotero, EndNote, Mendeley |
| For a spreadsheet | CSV | Excel, Numbers, Google Sheets |
| Everything, to keep | JSON | a backup, another browser, another computer |

**To Zotero.** Choose File, Import, and the file. Preprints arrive there as journal articles.

**To EndNote.** Choose File, Import, File, with the import option Reference Manager (RIS). We haven't been able to test this one.

**To another browser or computer.**

1. Choose **Everything, to keep** and take the file to the other computer.
2. Install the Clipper there and open **Library**.
3. Press **Import**. When something is there already, the button says **Export**.
4. Choose **Read a copy back in**, and the file.

What is there already stays as it is, and nothing is saved twice. The two libraries don't follow each other afterwards: do it again when
you want them to match. An item you changed or removed on one side isn't changed or removed on the other.

## Use the keyboard and the right-click menu

| Press | To |
| --- | --- |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> | open the Clipper on this page |
| <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>L</kbd> | look up the words you highlighted |
| `clip`, then <kbd>Space</kbd>, in the address bar | look up what you type next |

On a Mac, Alt is the Option key. To change these, open the menu (three dots) and choose **Keyboard shortcuts**. There you can also give
a key to "Save this page at once", which has none at first.

Right-click a page, a link or highlighted words to look them up or save them. **Quick save as** saves at once, as the type you choose.
