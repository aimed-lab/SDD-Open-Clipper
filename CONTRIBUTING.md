# Contributing

Thank you for helping. Small, clear changes are the easiest to take in.

## Before you start

* A page that is read wrongly: open an issue with its address, what the Clipper said, and what it should say.
* Something bigger, such as a new database or a new screen: open an issue first, so that nobody works for
  nothing.
* A security problem: don't open an issue. See [SECURITY.md](SECURITY.md).

## A change

1. Fork the repository and make a branch.
2. Make the change, with a test beside it in `tests/`.
3. Run `npm run check`. When it changes what people see, run `npm run try` and look at the pictures in
   `dist/screenshots/`.
4. Open a pull request that says what is different for the person who uses it.

What you send is under this repository's licenses: the Apache License 2.0 for code (its section 5 says so), and CC BY 4.0
for `README.md` and `docs/`. Send only
what is yours to give: if your employer or university owns what you write, ask them first.

## What stays true

These are what people rely on. A change that breaks one won't be taken in.

* **It reads a page only when the person asks.** No content script that runs by itself, no permission to read
  sites, but for the one database that only answers an extension that has it (`cfde.cloud`).
* **It asks only the five public databases.** Another source needs a line in `SOURCES`, the manifest's
  `connect-src`, the "Before you start" step (`src/ui/parts.js`) and [PRIVACY.md](PRIVACY.md), and a higher
  `TERMS` in `src/lib/consent.js`, so that everyone is asked again.
* **Facts come from the databases, with a link.** Never from an AI model.
* **It runs nothing inside LinkedIn.** LinkedIn's terms rule out software that reads its pages, and members'
  accounts can be restricted for it. The Clipper keeps only the address and the tab's name there.
* **Nothing is installed at run time.** No dependencies in the extension, and no code from elsewhere.
* **Text from web pages is text.** Put it on screen with `textContent`, never as HTML.
* **It says what it does in plain words**, short, in full sentences.

## Where changes go

This repository is the home of the open code: changes to it are made here and nowhere else. The version in the browser stores adds
SDD's own sign-in and sync, which are not public, to exact copies of these files. This repository has no account, and a test
keeps it so. What is accepted here goes into that version too, under the same license.

What is pushed here is public at once. `npm ci` turns on a check that runs before each push (`scripts/leaks.mjs`) and stops keys,
private addresses and e-mail addresses. It runs on every pull request too.

Start a new file with the two `SPDX` lines the others have, with your own name in the first if you wrote it.
