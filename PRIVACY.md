# Privacy

SDD Open Clipper is a free, open source browser extension. It looks up genes, drugs, papers and other research
in public databases when you ask, and saves things you choose in your own browser. It has no account and no
server: the people who make it don't get what you look up, what you save, or that you use it.

This page is about the extension as it is in this repository. Someone else's version may do other things.

## What it reads

* Only the page you use it on, when you press its toolbar button, its keyboard shortcut or its right-click
  menu. It then shows you what it would save. It has no access to your other pages, and doesn't run in the
  background on the sites you visit. Your browser lists one site it may read, `cfde.cloud`: it needs that to get the
  CFDE Workbench's answers to your look-ups, and uses it for nothing else.
* From that page: its address and title; the names of its authors, or of the person it is about; its publisher
  or producer and its dates; for an event, when and where it is; its abstract or description; the address of its cover picture; the figures it shows
  about itself (for example citations, views, or a trial's phase and status); identifiers such as a DOI; any
  skills for AI agents on it: their text (name, description, license, instructions) and addresses; and the text
  you highlighted or the link you chose, if any.
* When you choose Look up for words you highlighted, or press its shortcut: those words, and nothing else on the
  page.
* A file you choose to read back in: a library that a Clipper exported. It is read in this browser and sent nowhere.
* On LinkedIn it runs nothing in the page. It keeps the address and the tab's name, as a bookmark does.

## What it looks up, and who is asked

* When you press Enter or Go in Look up, or choose Look up for highlighted words, your browser sends those words
  straight to the public databases that can answer: the CFDE Workbench (`cfde.cloud`, data of the NIH Common Fund
  programs), NCBI (genes, diseases, PubMed, variants, GEO and PubChem, at the
  U.S. National Library of Medicine), UniProt, ChEMBL (at EMBL-EBI) and ClinicalTrials.gov. Nothing is sent while you
  type.
* When the CFDE Workbench has nothing by the name you typed, it is asked again with the name another database gives for
  it (imatinib for Gleevec).
* They get your words, the organism you chose, that SDD Open Clipper is asking, and what any website gets when
  your browser opens it, such as your internet address. NCBI also gets the contact address of the people who
  make this extension, never yours. Each handles what it gets under its own privacy policy.
* If you add your own NCBI key (optional, for faster answers), it stays in this browser and is sent only to
  NCBI. NCBI can tell whose key it is.
* So please don't look up anything that identifies a patient.

## What it sends besides

* When you press Share to the CFDE channel on an event, a form on SDD Public (public.smartdrugdiscovery.org) opens in a new
  tab, filled in. SDD Public gets the event's address, title, description, dates and place, and that it came from the
  Clipper. Codes in the address that say who opened the event's page, or from which mailing, are taken out first, and your note isn't
  included. A community gets the event only when you send the form there, signed in. Its moderators then see your SDD
  name. SDD Public's own privacy policy applies there.
* Nothing else. No browsing history, no analytics, no advertising, no selling or transferring data.
* Pictures it shows you (a cover picture, a site's icon) are loaded from the sites they are on, as your browser
  loads any picture. Those sites aren't told which page or extension asked for them.

## What it keeps, and where

* In this browser, and nowhere else: what you save, your folders and notes; your last eight look-ups and the
  organism you chose; your NCBI key, if you added one; that you agreed to what it does, and a random number that
  marks this install; and, until you close the browser and for at most 30 minutes, the last answer.
* It leaves the browser only when you export it to a file.
* You can change or remove what you saved at any time. Removing the extension deletes everything it kept.
  There is no other copy, so export your library first if you want to keep it.

## Limited use

SDD Open Clipper's use of information received from Google APIs adheres to the Chrome Web Store User Data
Policy, including the Limited Use requirements.

Questions: smartdrugdiscovery@gmail.com
