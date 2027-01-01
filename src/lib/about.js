// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// What this build calls itself, and who it says it is. A build of your own changes everything here, and the
// name, the icon and the description in the manifest: the name "SDD Open Clipper" isn't part of the license
// (README.md).

export const NAME = "SDD Open Clipper";

const REPO = "https://github.com/aimed-lab/sdd-open-clipper";

/** The Clippers share one page for help and support. The few things on it that are only for the official one: docs/HELP.md. */
const SITE = "https://clipper.smartdrugdiscovery.org/";

export const LINKS = Object.freeze({
  site: SITE,
  help: `${SITE}support`,
  source: REPO,
  privacy: `${REPO}/blob/main/PRIVACY.md`,
  issues: `${REPO}/issues`,
});

/** Whose it is, in one line. */
export const CREDIT = Object.freeze({ text: "© 2026 Smart Drug Discovery Network", url: "https://www.smartdrugdiscovery.org" });

/** Who made it, and that anyone can read, use and change it. */
export const MADE = Object.freeze({ text: "Open source, created by Dr. Jake Chen", url: REPO });

/**
 * Where a clipped event can be shared: the CFDE community's page on SDD Public. Its members add a link themselves, on the
 * page's Shelf; the Clipper only opens it. Nothing is sent there.
 */
export const CHANNEL = Object.freeze({ name: "CFDE channel", place: "SDD Public", url: "https://public.smartdrugdiscovery.org/c/cfde?tab=shelf", events: "https://public.smartdrugdiscovery.org/c/cfde?tab=manage&section=events" });

/**
 * The account the library can be copied to. None in this repository's build: docs/ACCOUNT.md says what turning it on takes.
 * @type {import("./account.js").AccountConfig | null}
 */
export const ACCOUNT = null;

/**
 * Who is asking, for NCBI: it wants every program to say its name and an address it can write to before it blocks
 * one that misbehaves (https://www.ncbi.nlm.nih.gov/books/NBK25497/). The same for everyone who uses this build,
 * and never the person's own. Put your own in a build that you give to others.
 */
export const WHO = Object.freeze({ tool: "sdd_open_clipper", email: "smartdrugdiscovery@gmail.com" });
