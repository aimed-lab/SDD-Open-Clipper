// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Reading the page the person chose (popup opened, right-click menu, keyboard shortcut) into a
// suggestion: what it is, its identifiers, a title and a summary, and its card (cover, who made it,
// when, its numbers), and the skills for AI agents on it. Pages the extension may not read (the browser's own pages, the web store, a
// PDF viewer) still give their address and title. A link is named by the page it's on; the page it
// opens isn't read.

import { detect, normalizeUrl, publicUrl } from "./detect.js";
import { extractPage, linkWords } from "./extract.js";
import { cardOf } from "./card.js";
import { peopleOf } from "./people.js";
import { asSkill, skillAt, skillIn, skillsOn } from "./skills.js";
import { bookmarkOnly } from "./bookmark.js";
import { eventOn } from "./event.js";

/**
 * @typedef {object} Suggestion
 * @property {"page" | "selection" | "link"} mode
 * @property {string} url
 * @property {string} pageUrl
 * @property {string} kind
 * @property {string} reason
 * @property {import("./detect.js").Ids} ids
 * @property {string} title
 * @property {string | null} summary
 * @property {string[]} authors
 * @property {string | null} journal
 * @property {string | null} published
 * @property {string} site
 * @property {string | null} media      the form it's in, when the type doesn't say it ("Video", "PDF")
 * @property {string | null} cover      its picture's address
 * @property {string | null} producer   who put it out: the journal, channel, outlet, sponsor or owner
 * @property {Record<string, number>} stats   views, citations, stars, … as the page shows them
 * @property {Record<string, string>} facts   a trial's phase, status and enrollment
 * @property {number | null} seconds    how long it lasts
 * @property {import("./people.js").Person[]} people  who the page names, for saving one of them as an expert
 * @property {import("./skills.js").Skill | null} skill     the skill for AI agents this is, once it's the skill and not its page
 * @property {import("./skills.js").Skill[]} skills   the skills on the page, for picking the ones to save
 * @property {Suggestion} [own]     the skill that the page, or the highlighted text, is (subjectOf says when it's what is saved)
 * @property {import("./event.js").EventParts | null} [event]   when and where the page's event is, in parts: for sharing it, never saved
 * @property {string} quote        the highlighted text ("" when none)
 * @property {string} linkText
 * @property {string} [favicon]
 * @property {boolean} readable     whether the page itself could be read
 * @property {number} tabId
 * @property {number} at
 */

/** Addresses the Clipper can save at all (web pages). */
export const savable = (href) => /^https?:\/\//i.test(href ?? "");

/**
 * @param {chrome.tabs.Tab} tab
 * @param {{ mode?: "page" | "selection" | "link", selectionText?: string, linkUrl?: string, linkText?: string }} [hint]
 * @returns {Promise<Suggestion | null>}
 */
export async function captureTab(tab, hint = {}) {
  const tabUrl = tab.url ?? "";
  // Nothing in the page is read or kept there, highlighted words included: only the address and the tab's name.
  const closed = bookmarkOnly(tabUrl);
  if (closed) hint = { mode: hint.mode === "selection" ? "page" : hint.mode, linkUrl: hint.linkUrl };
  const read = (/** @type {any} */ how) => (closed ? Promise.reject(new Error("bookmark only")) : chrome.scripting.executeScript(how));
  if (!tab.id || !savable(tabUrl)) return null;
  // Opened through a university library's proxy: the page's own address is the one to keep.
  const pageUrl = publicUrl(tabUrl);
  const linkUrl = hint.linkUrl ? publicUrl(hint.linkUrl) : undefined;
  if ((hint.mode ?? "link") === "link" && hint.linkUrl && linkUrl && savable(linkUrl)) {
    // A link: what it points to, from its own address (the target page isn't open to read), and its
    // name, from the page it's on.
    let words = null;
    try {
      const [r] = await read({ target: { tabId: tab.id }, func: linkWords, args: [hint.linkUrl] });
      words = r?.result ?? "";
    } catch {
      words = null; // a page that can't be read: the address only
    }
    const d = detect({ url: linkUrl, page: {} });
    const { abstract: _a, ...card } = cardOf({}, linkUrl, d);
    const linkText = (words || hint.linkText || "").replace(/\s+/g, " ").trim();
    const common = { mode: /** @type {"link"} */ ("link"), pageUrl, quote: "", linkText, favicon: tab.favIconUrl, readable: words !== null, tabId: tab.id, at: Date.now() };
    const skill = d.kind === "skill" ? skillAt(linkUrl) : null;
    // A link to a skill: the skill has a name of its own, whatever the link says ("View source").
    if (skill) return { ...asSkill({ ...d, ...card, ...common, url: linkUrl, title: "", summary: null, people: [], skill, skills: [] }, skill), ...common };
    return {
      ...d,
      ...card,
      ...common,
      url: linkUrl,
      // Without a name, its address says more than its site alone would.
      title: linkText || normalizeUrl(linkUrl).slice(0, 120),
      summary: null,
      people: peopleOf({ title: linkText }, d),
      skill: null,
      skills: [],
    };
  }
  let page = null;
  try {
    const [r] = await read({ target: { tabId: tab.id }, func: extractPage });
    page = r?.result ?? null;
  } catch {
    page = null; // the browser's own pages, the web store, file:// without access: address and title only
  }
  const mode = hint.mode ?? (page?.selection || hint.selectionText ? "selection" : "page");
  const quote = (page?.selection || hint.selectionText || "").trim();
  const key = normalizeUrl(pageUrl);
  // A skill in the highlighted words is the one that's meant; else the page may be one, or list some.
  const picked = mode === "selection" ? skillIn(page?.skills?.selected ?? "", pageUrl, key) : null;
  const on = page?.skills ? skillsOn(page.skills, pageUrl, { heading: page.h1, key }) : { self: skillAt(pageUrl), list: [], listing: false, not: false };
  const d = detect({ url: pageUrl, skill: on.self ? on.self.id : on.not ? null : undefined, page: page ? { meta: page.meta, jsonld: page.jsonld, canonical: page.canonical && publicUrl(page.canonical), title: page.title || tab.title, h1: page.h1, heading: page.heading } : { title: tab.title } });
  const { abstract, ...card } = cardOf(page ?? {}, pageUrl, d);
  const event = eventOn(page?.jsonld, d.title);
  /** @type {Suggestion} */
  const s = {
    ...d,
    ...card,
    summary: abstract ?? d.summary,
    people: peopleOf(page ?? { title: tab.title }, { ...d, quote: mode === "selection" ? quote : "" }),
    mode: mode === "link" ? "page" : mode,
    url: pageUrl,
    pageUrl,
    quote: mode === "selection" ? quote : "",
    linkText: "",
    favicon: tab.favIconUrl,
    readable: !!page,
    tabId: tab.id,
    at: Date.now(),
    skill: null,
    skills: on.list,
    event: event ? { ...event.event, starts: event.start, ends: event.end } : null,
  };
  const { reason } = d.kind === "skill" ? d : { reason: "Skill for AI agents" };
  const own = d.ids.own ? null : on.self;
  const same = !!picked && !!own && picked.name === own.name;
  // A whole skill highlighted is the skill, not a passage.
  if (picked) return { ...s, mode: "page", quote: "", kind: "skill", reason, own: asSkill(s, same ? own : picked) };
  if (own) return { ...s, kind: "skill", reason, own: asSkill(s, own) };
  if (on.listing && s.mode === "page") return { ...s, kind: "skill", reason: "A list of AI skills" };
  return s;
}

/**
 * What saving this as a type saves: on a skill's page the skill itself, unless a passage from it is
 * what's kept; as any other type, the page.
 * @param {Suggestion} s @param {string} kind @param {boolean} [passage] @returns {Suggestion}
 */
export const subjectOf = (s, kind, passage = s.mode === "selection" && !!s.quote) => (kind === "skill" && s.own && !passage ? s.own : s);

/** What the background needs of it to save it. @param {Suggestion} s */
export function lean(s) {
  const { own: _o, skills: _s, event: _e, ...rest } = s;
  return rest;
}
