// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// What one edition of the Clipper does differently from another, in one place: with about.js, a build of your own
// changes this file, and the rest of src/lib can stay as it is here. So an edition takes in what's improved here
// without merging anything.

/** Which build this is, for whoever has more than one: the menu says it, and the manifest's name does in short. */
export const BUILD = "This is the open build: everything is in its public repository, and it has no SDD sign-in.";

/** Written in every item, as what saved it. */
export const VIA = "clipper";

/**
 * Raise it when what's read, kept or sent changes: everyone is told, and asked, again (consent.js).
 * 1: what the agreement in ui/parts.js says.
 * 2: what's looked up is asked of the CFDE Workbench as well.
 * 3: sharing an event opens SDD Public with the event's details.
 */
export const TERMS = 3;

/** The place outside every folder. */
export const NO_FOLDER = "Your library";

/**
 * The folders clips go in, and the colour of each (HUES in ui/look.js). People may rename theirs.
 * @type {Readonly<Record<string, { folder: string, hue: string, app?: string }>>}
 *   app: what the menus call the group, when that isn't the folder's name
 */
export const HOMES = Object.freeze({
  research: { folder: "Research", hue: "green" },
  drugs: { folder: "Drugs", hue: "jade" },
  targets: { folder: "Targets", hue: "sky" },
  people: { folder: "People", hue: "plum" },
  suppliers: { folder: "Suppliers", hue: "violet" },
  projects: { folder: "Projects", hue: "moss" },
  tools: { folder: "Tools", hue: "indigo" },
});

/** Which of those each part of the types goes in (types.js). */
export const PLACES = Object.freeze({ research: "research", drugs: "drugs", targets: "targets", people: "people", suppliers: "suppliers", projects: "projects", tools: "tools" });

/** More words for the same kinds, where items come from somewhere else too. @type {Readonly<Record<string, string>>} */
export const MORE_KINDS = Object.freeze({});

/** More shapes for ui/icons.js. @type {Readonly<Record<string, readonly string[]>>} */
export const MORE_ICONS = Object.freeze({});

/** What a folder in an exported file is called here, when its name there was another one (in lower case). @type {Readonly<Record<string, string>>} */
export const FOLDER_NAMES = Object.freeze({});

/**
 * An edition made by people with sites of their own can know those sites' pages for what they are: detect.js asks it
 * first, and the id it gives (`ids.own`, a ref) names the thing. None here.
 * @type {null | {
 *   name: string,
 *   at: (host: string) => boolean,
 *   ids: (host: string, path: string, cleanDoi: (s: string) => string) => Record<string, string>,
 *   kind: (host: string, path: string, ids: Record<string, string>) => { kind: string, reason: string } | null,
 *   accepts: (ref: string, url?: string) => boolean,
 *   titled: (lastPart: string) => boolean,
 * }}
 *   accepts: whether an item may have this ref; titled: whether the last part of a page's title is the site's name
 */
export const OWN = null;
