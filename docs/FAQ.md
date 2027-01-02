# Frequently asked questions

Short answers about SDD Open Clipper 1.0.1, the version in this repository. For steps and pictures, see the [user guide](USER_GUIDE.md).

* [About it](#about-it): cost, browsers, who makes it, the other Clipper
* [Where your things are](#where-your-things-are): finding them again, other computers, backups, limits and storage
* [Accounts and ORCID](#accounts-and-orcid)
* [Privacy](#privacy)
* [Looking things up](#looking-things-up)
* [Saving](#saving)
* [CFDE and events](#cfde-and-events)
* [When something doesn't work](#when-something-doesnt-work)
* [Using, citing and changing it](#using-citing-and-changing-it)

## About it

### What is it for?

Two things, without leaving the page you're on. You can look up a gene, disease, drug, paper or trial in public databases, starting with the
data of the NIH Common Fund programs. And you can save what you find, sorted, and export it to Zotero, EndNote or a
spreadsheet.

### What does it cost?

Nothing. It is free and open source, and no part of it is for paying users only.

### Which browsers does it work in?

Chrome, Edge and other Chromium browsers, version 116 or later, on a computer. It isn't made for Firefox, Safari or phones.

### Is it in the Chrome or Edge store?

Yes, in a version with an optional SDD account: [Chrome Web Store](https://chromewebstore.google.com/detail/jnmekldebipfihephlppbohmpjdgpmcd),
[Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/sdd-clipper/hfcchhcddaoakhkgdnkeiimfknpddkke)
(still version 0.5.1, named SDD Clipper). The open build, version 1.0.1, is one that you [load from a folder](USER_GUIDE.md#install-it).

### How does the open build differ from the one in the stores?

The one in the stores lets you sign in to an SDD account, which syncs your library between computers. The open build has no
account and keeps everything in your browser. They don't share a library. If you have both, only one can have each keyboard shortcut, and
you choose which in the browser's shortcut settings.

### Which version do I have?

Type `chrome://extensions` or `edge://extensions` in the address bar, press <kbd>Enter</kbd>, and choose **Details** on the Clipper. It shows
the version number. What it can do depends on that number, and on where it came from:

| | From a store, 0.5.1 or 0.5.2 | From a store, 1.0.1 | The open build, 1.0.1 |
| --- | --- | --- | --- |
| Look up, and save without an account | yes | yes | yes |
| Search the CFDE Workbench | no | yes, once you turn it on | yes |
| Save an event with its dates, and share it to the CFDE channel | no | yes | yes |
| Export your library, and read it back in | no | yes | yes |
| Sign in to an SDD account, to have your library on other computers | yes | yes | no |
| Gets new versions | by itself | by itself | [when you load them](USER_GUIDE.md#update-it) |

Since January 2, 2027, Chrome's store has 1.0.1. Edge's still has 0.5.1, and gets 1.0.1 next. If yours came from
a store, you don't have to do anything: the browser updates it after the store approves the new version.

### Who makes it?

It was created by Dr. Jake Chen. © 2026 Smart Drug Discovery Network.

### Is it an official NIH or CFDE tool?

No. It uses what they and other public databases offer to everyone. It isn't made or endorsed by the NIH, the CFDE or any of those databases.

## Where your things are

### Can I save things and come back to them later, without signing in?

Yes. Everything you save stays in that browser, and it's there when you open the Clipper again, also after you restart the computer. Press
**Library** to see it.

### What could make me lose them?

| What you do | Your library |
| --- | --- |
| Close the browser, or restart the computer | stays |
| Clear your browsing history or cache | stays ([Chrome's documentation](https://developer.chrome.com/docs/extensions/reference/api/storage)) |
| Update the Clipper in the same folder | stays |
| Load a new version from another folder | **looks empty**: the browser takes it for another extension. [What to do](USER_GUIDE.md#update-it) |
| Remove the Clipper from the browser | **is deleted** |
| Delete your browser profile, or lose the computer | **is lost** |

There is no other copy, and nobody can get it back for you. Export **Everything, to keep** now and then, and always before you update or
remove the Clipper.

### Can I see them on another computer?

Not by themselves. Export the library on one and [read the file in on the other](USER_GUIDE.md#take-your-library-with-you). Signing in to
Chrome or Edge doesn't carry it over.

### Why is my library empty? I saved things yesterday.

Most often it's another library. Each browser has its own, and so does each profile in a browser. A copy of the Clipper loaded from another
folder has its own too. Look in the browser and profile you used yesterday, then on the extensions page for a second SDD Open Clipper.

### Can someone else who uses this computer see what I saved?

Yes, if they use the same browser profile. The library has no password of its own. On a shared computer, use your own account on that computer or your
own browser profile.

### Can I share my library with a colleague?

There is no shared library. Send them an exported file, and they can read it into their Clipper, or into Zotero or a spreadsheet. The file
holds everything you saved, with your notes, so look through it first.

### Is there a limit?

In the open build, none that the Clipper sets on how much you save. It reads back files of up to 30 MB. A note has at most 100 characters.

With the version from a store and an SDD account, your library is also kept on SDD's servers. These limits are the same for everyone there:

| What | Limit |
| --- | --- |
| Items | 50,000 |
| Folders and collections, together | 2,000 |
| Details kept with one item | 16 KB |

### How much storage do I get?

It depends on whether you have an SDD account, which only the version from a store can sign in to:

| You | SDD storage for files |
| --- | --- |
| Use the open build, or don't sign in | none: what you save stays in your browser |
| Sign in with a free SDD account | 5 GB |
| Have an SDD Pro plan | 100, 250 or 500 GB, depending on the plan |

**What you save with the Clipper doesn't use any of it.** The storage is for files that you upload to SDD, and uploading isn't available
yet, so **Storage for files** on your SDD Library page shows 0 B used. You don't need a
plan to save more with the Clipper.

## Accounts and ORCID

### Is there an account?

No. This version has no sign-in, and you don't need one for anything it does.

### Do I get an SDD account by using it?

No. Installing or using it makes no account anywhere, and the Smart Drug Discovery (SDD) Network doesn't learn that you use it.

### Then why does it mention ORCID?

For one thing only. When you [share an event](USER_GUIDE.md#share-an-event-with-the-cfde-community), you post it yourself on SDD Public, a
website. You sign in there, and your ORCID iD is one way to. The Clipper isn't told.

### Does it add anything to my ORCID record?

No, it never writes to one. An ORCID record is a public list of a researcher's own work, such as their papers, data sets and
clinical studies ([what it can hold](https://info.orcid.org/faq/what-work-types-does-orcid-support)). Your library is different: a gene, an
event or someone else's paper is at home in it.

## Privacy

[PRIVACY.md](../PRIVACY.md) is the full text, and it counts where this page is shorter.

### Does the SDD Network's privacy policy apply?

Not to what the Clipper does: it has [its own](../PRIVACY.md). The websites it links to have theirs. That matters when you
share an event, because what you post on SDD Public is under SDD Public's policy.

### What does SDD get from me?

From the Clipper, nothing: not what you look up, not what you save, not that you use it. If you open an SDD website from it,
such as its help page or the CFDE channel, that site sees your visit as any website does.

### Does anything else leave my browser?

Only requests for pictures. A cover picture or a site's icon is loaded from the site it's on, as your browser loads any picture, and that site
isn't told which page or extension asked. Your library leaves only when you export it.

### Who sees what I look up?

The databases that can answer: the CFDE Workbench, NCBI, UniProt, ChEMBL and ClinicalTrials.gov. Your browser asks them directly, when you press
Go or choose **Look up**, never while you type. They get your words, the organism you chose, that SDD Open Clipper is asking, and your internet
address, as any website does.

### Can I look up a patient?

Please don't. Your words go to public databases, so leave out names, record numbers and anything else that identifies a person.

### Does it watch the pages I visit?

No. It reads a page only when you press its button, its shortcut or its right-click menu there. It keeps no browsing history.

### Why does the browser say it can "read and change" data on cfde.cloud?

The CFDE Workbench answers an extension only when it has that permission, and those are the browser's words for it. The Clipper uses it to get
answers to your look-ups. It changes nothing there, and it has such a permission for no other site. You may not see the message when you load the Clipper from a
folder.

### Does it work in Incognito or InPrivate windows?

Only if you allow it on the extensions page. What you save there goes in your normal library and **stays after you close the window**.

### What about LinkedIn?

LinkedIn's terms don't allow software that copies its pages. There the Clipper reads nothing in the page and keeps only the address and the
tab's name.

## Looking things up

### Are the answers made by AI?

No. Facts come from the databases, each with a link to its source. Which result fits your words is decided by fixed rules that anyone can
read in [the code](../src/lib/lookup.js).

### Which names does it know?

Any name a gene, protein, drug or disease goes by in those databases: `HER2` finds ERBB2, `Gleevec` finds imatinib, and `ALS` finds
amyotrophic lateral sclerosis. Capitals, spaces and dashes don't matter.

### How does it know what a short name means?

A short name that isn't in those lists, such as `CKD`, is read from papers at PubMed that spell it out. That takes a few seconds longer,
and the answer says what it took the name to stand for. When a gene's own symbol is also short for a disease, as with `CAD`, you get both.

### It gave me the wrong thing. What now?

Write the name out in full, or use a number, such as a UniProt or ChEMBL number. Many short names mean several things, and the Clipper picks the one
that fits best, not always the one you mean. So look at the full name before you use an answer. If it's plainly wrong, please
[tell us](#i-found-a-mistake-who-do-i-tell).

### Can I look up a variant such as BRAF V600E?

You get papers, trials, assays and data sets that mention it, but no record of the variant itself. For that, use its rs number.

### Can I use it for decisions about care?

It is a research aid, not medical advice. Check what you rely on at its source.

### Does it work without the internet?

Your library does. Look up doesn't, and pictures may be missing.

## Saving

### What exactly is kept?

The title, address, authors, dates, source, abstract or description, identifiers and figures that the page shows, with your note. It
doesn't keep the page itself, an article's full text or its PDF. For a skill for AI agents it keeps the instructions, as far as the page shows
them and they fit.

### Can I save a PDF?

Yes, but the Clipper can't read inside it. You get the tab's title and the address, and for some publishers the DOI. The article's own page
gives much more, so save that one when you can.

### Does it work on articles behind a paywall, or through my library's proxy?

It saves what the page shows you, and doesn't open anything you couldn't open yourself. For common library proxies it keeps the publisher's own
address, so the link works elsewhere too.

### Will I get the same paper twice?

Not when the Clipper can tell. A paper from PubMed and from its journal is one item, because both give its PubMed number or DOI. If a page gives
neither, it can't know.

### Why does an item have no link?

Its page has an old `http://` address. The Clipper makes links only for secure `https://` ones. The address itself is in the JSON export.

### Can I edit what I saved?

You can change its note and its folder. Its title you can change only before you save. To correct one, remove the item and save it again.

### Can I rename or delete a folder?

No. You can make new ones and move things between them.

## CFDE and events

### What are the CFDE and its ICC?

The [Common Fund Data Ecosystem](https://www.nih.gov/commonfund/programs/cfde) brings together data and tools from many NIH Common Fund
programs, so that more people can find and use them. Its Integration and Coordination Center (ICC) is there for
[integration and coordination](https://commonfund.nih.gov/dataecosystem/faqs) across its centers and the programs that take part.

### How does the Clipper help with that?

One look-up covers the data of many Common Fund programs at once, next to other public databases. And a meeting, webinar or workshop that
one person finds can reach the rest of the community through the CFDE channel.

### What do the numbers under "CFDE resources" mean?

How many projects, files, biosamples, subjects and gene sets the [CFDE Workbench](https://cfde.cloud/) finds for what you typed. Most are found because
they mention the word, so open the list before you count on a number.

### Does sharing an event post it for me?

No. The Clipper copies the link and opens the channel. You sign in there and post it. So nothing is shared by accident, and nobody
posts in your name.

### Does a shared event go on the CFDE's calendar?

No. It goes on the channel's Shelf, where members keep links and files. Only the channel's moderators can add it to the channel's events.

### The date or place of an event is missing. Why?

The page doesn't give it in a form the Clipper can read. Times are shown as the page gives them, in the event's own time zone, so check
them before you share.

## When something doesn't work

### The Clipper disappeared

Press the puzzle piece at the top of the browser. It is in that list, and the pin beside it keeps it in sight. If it isn't there, open the
extensions page. Developer mode may be off, or the Clipper's folder may have been moved or deleted. Put the folder back where it was. Don't
press **Remove**, because that deletes your library.

### My computer won't let me install it

Your university or company may decide which extensions its browsers accept, or block Developer mode. Ask its IT help desk, or use a computer of
your own.

### It says "This page can't be saved"

Browsers keep extensions away from their own pages, such as settings and new tabs. Files on your computer can't be saved either. When
a web page lets the Clipper in only partly, you get its title and address.

### It says that a database didn't answer

Databases have busy moments. Wait a little and press **Try again**. If it's often NCBI, [your own key](USER_GUIDE.md#look-something-up)
helps. The other databases' answers still count.

### The keyboard shortcut does nothing

Another extension may have it. Open the Clipper's menu (three dots), choose **Keyboard shortcuts**, and pick another.

### It won't read my file back in

It reads only the JSON file, from **Everything, to keep**. The RIS and CSV files are for other programs.

### The Help button opens a page about another Clipper

Both Clippers share that page. [What differs](HELP.md) lists what isn't the same here.

### I found a mistake. Who do I tell?

* **Something on a page or in an answer is wrong:** [open an issue](https://github.com/aimed-lab/sdd-open-clipper/issues) with the page's address or the
  words you typed, what it said, and what it should say. Issues are public.
* **You'd rather write:** smartdrugdiscovery@gmail.com, with your browser, the version number and the words of any message you saw.
* **A security problem:** write, and don't open an issue. See [SECURITY.md](../SECURITY.md).

## Using, citing and changing it

### How do I cite it?

Press "Cite this repository" on its GitHub page, or use [CITATION.cff](../CITATION.cff). For the facts you found, cite the database or
paper they came from.

### May I use it in my lab, course or company?

Yes, also in a product you sell. The code is under the [Apache License 2.0](../LICENSE), and this guide and FAQ are under
[CC BY 4.0](LICENSE). The README says [what to keep](../README.md#license) when you pass it on.

### May I make my own version?

Yes. Give it its own name, description and icons, and your own contact address for NCBI. [How it works](HOW_IT_WORKS.md) shows the way
around the code.

### Can I ask for a feature, or add one?

Yes. Open an issue first if it's bigger than a small fix. [CONTRIBUTING.md](../CONTRIBUTING.md) has the steps, and what won't change: for example,
that it reads a page only when you ask.
