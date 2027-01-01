# Privacy

SDD Open Clipper is a free, open source browser extension. It looks up genes, drugs, papers and other research in
public databases when you ask, and saves things you choose in your own browser. You don't need an account. If you
sign in, it also puts a copy of what you save in your SDD Library, at the Smart Drug Discovery (SDD) Network. SDD
doesn't get what you look up.

This page is about the extension as SDD releases it. A copy built from the source code has no sign-in unless its
maker adds one. Someone else's version may do other things.

## What it reads

* Only the page you use it on, when you press its toolbar button, its keyboard shortcut or its right-click
  menu. It then shows you what it would save. It has no access to your other pages, and doesn't run in the
  background on the sites you visit. Your browser lists three sites it may reach. It needs `cfde.cloud` to get the
  CFDE Workbench's answers to your look-ups, and `auth.smartdrugdiscovery.org` and `console.smartdrugdiscovery.org` to
  sign you in and copy your clips if you choose to. It uses them for nothing else.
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

## If you sign in

* Signing in is your choice, and everything else works without it. You sign in on SDD's and ORCID's own pages, in their
  own window. The first time, SDD asks for your email address there, sends you a link, and asks you to accept its terms.
  SDD Open Clipper never sees your password, and doesn't get your email address.
* **When you sign in, what you have already saved in this browser is copied to your SDD Library**, not only what you save
  afterwards. If you share this browser, that includes what others saved in it.
* After that, each new clip is copied about a minute after you save it. If you take it back before then, it isn't sent.
* What is copied: the details above for each item, its type, your note, its folder, when you saved it, and a random number
  that marks this install, which keeps the same clip from being copied twice. SDD also gets what any website gets when your
  browser contacts it, such as your internet address.
* Another browser, or this one after you install the extension again, counts as a new install. What you save or read back
  in there is copied too, so your SDD Library can then have the same thing twice.
* It is a copy. If you change, move or remove something in the Clipper later, the copy in your SDD Library stays as it
  was. You can change or delete it there.
* It doesn't write to your public ORCID record.
* What is in your SDD account is handled under the SDD [Privacy Policy](https://www.smartdrugdiscovery.org/privacy). ORCID
  handles your sign-in there under its own.

## What it sends besides

* If you don't sign in: nothing. If you do: only what the section above says, to SDD. Either way, no browsing history, no
  analytics, no advertising, no selling or transferring data to anyone else.
* When you press Share to the CFDE channel on an event, it copies the event's link and opens the channel on SDD Public in
  a new tab. What you post there, you post yourself, under SDD Public's own privacy policy.
* Pictures it shows you (a cover picture, a site's icon) are loaded from the sites they are on, as your browser
  loads any picture. Those sites aren't told which page or extension asked for them.

## What it keeps, and where

* In this browser, and nowhere else unless you sign in or export: what you save, your folders and notes; your last eight look-ups and the
  organism you chose; your NCBI key, if you added one; that you agreed to what it does, and a random number that
  marks this install; and, until you close the browser and for at most 30 minutes, the last answer.
* If you sign in: your SDD name, your SDD account's number, a key that keeps you signed in, and a list of
  what has been copied.
* Signing out ends the sign-in and removes your name and the key. Your account's number and the list stay, so that
  signing in again doesn't copy everything twice. Your clips stay in this browser, and the copies stay in your SDD Library.
* It leaves the browser only when you export it to a file, or sign in.
* You can change or remove what you saved at any time. Removing the extension deletes everything it kept.
  Unless you signed in, there is no other copy, so export your library first if you want to keep it. Removing the
  extension doesn't delete what was copied to your SDD Library. Sign out first, to end the sign-in at SDD too.

## Limited use

SDD Open Clipper's use of information received from Google APIs adheres to the Chrome Web Store User Data
Policy, including the Limited Use requirements.

Questions: smartdrugdiscovery@gmail.com
