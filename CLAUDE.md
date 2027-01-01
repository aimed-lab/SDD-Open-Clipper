# SDD Open Clipper: for AI agents that work on it

Read [CONTRIBUTING.md](CONTRIBUTING.md) first: "What stays true" is the product's promise, and a change that breaks one of those
isn't taken in. [docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) is the way around the code.

* This repository is the source. Nothing in it is made from another one.
* No sync, SDD logo, secret or extension `key` comes in here, and a build of the source has no account. The one sign-in is
  `src/lib/account.js`, on only in `npm run release` (`account.json`, docs/ACCOUNT.md). `tests/open.test.js` checks what it can.
* No names of people, e-mail addresses other than the project's, or quotes from private conversations, in files or commits.
* A change to what is read, kept or sent also changes `PRIVACY.md`, the agreement in `src/ui/parts.js` and `TERMS` in
  `src/lib/consent.js`.
* What comes from a page, a database or an imported file goes on screen with `textContent` only.
* The version is in `src/manifest.json`, `package.json`, `package-lock.json` and `CITATION.cff`; a test compares them.
* Before a change is done: `npm run check`, and `npm run try` when people would see it.
