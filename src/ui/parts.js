// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Pieces the popup and the welcome page both show.

import { icon } from "./icons.js";
import { lookOf, paint } from "./look.js";

/**
 * A small element builder: never innerHTML, so nothing from a page is run.
 * @param {string} tag @param {Record<string, any>} [props] @param {(Node | string | null | false | undefined | 0)[]} [kids]
 * @returns {HTMLElement}
 */
export function h(tag, props = {}, kids = []) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of kids) if (c) el.append(c);
  return el;
}

/** The tile that marks a type, or a folder, in its colour. @param {import("./look.js").Hue} hue @param {string} name @param {number} [size] */
export const tile = (hue, name, size = 20) => paint(h("span", { class: "tile", "aria-hidden": "true" }, [icon(name, size)]), hue);
export const typeTile = (/** @type {string} */ kind, size = 20) => tile(lookOf(kind), lookOf(kind).icon, size);

/** What's new for whoever agreed to an earlier version. */
export const NEWS = { title: "Share an event in one press", text: "Press “Share to the CFDE channel” on an event, and a form on SDD Public opens with the event’s details filled in. Everything the Clipper does is below." };

/**
 * What the Clipper reads, keeps and sends, said before it does any of it, with the button that agrees.
 * Shown once by the welcome page and by the popup, whichever comes first (lib/consent.js). When this
 * changes, so must PRIVACY.md and TERMS.
 * @param {{ privacy: string }} links @param {() => void} onAgree
 * @param {boolean} [again]  they agreed before this version, which does one thing more
 */
export function agreement(links, onAgree, again = false) {
  const line = (/** @type {string} */ art, /** @type {string} */ title, /** @type {string} */ text) => h("li", {}, [h("span", { class: "tile", "aria-hidden": "true" }, [icon(art, 20)]), h("p", {}, [h("strong", { text: title }), h("span", { text })])]);
  return h("section", { class: "agree", "aria-labelledby": "agree-title" }, [
    h("h2", { id: "agree-title", text: again ? NEWS.title : "Before you start" }),
    again && h("p", { class: "agree-new", text: NEWS.text }),
    h("ul", {}, [
      line("paper", "It reads a page only when you ask.", "The page’s address, title, people, dates, abstract, picture and figures, any skills for AI agents on it, and any words you highlight."),
      line("library", "It keeps what you clip in this browser.", "There’s no account and no server. Export your library to a file whenever you like."),
      line("search", "It asks public databases what you look up.", "Your browser asks the CFDE Workbench, NCBI, UniProt, ChEMBL and ClinicalTrials.gov directly. Nobody else sees it. Your browser may say that the Clipper can read cfde.cloud: that is for these answers."),
      line("open", "It opens SDD Public to share an event, if you press that.", "The event’s address, title, description, dates and place go along. A community gets it only when you send it there."),
      line("check", "It sends nothing else.", "No browsing history, tracking, ads or selling."),
    ]),
    h("button", { type: "button", class: "btn solid wide", "data-act": "agree", text: again ? "Agree and continue" : "Agree and start", onclick: onAgree }),
    h("p", { class: "fine" }, ["Remove your clips, or the Clipper, at any time. ", h("a", { href: links.privacy, target: "_blank", rel: "noopener", text: "Privacy Policy" })]),
  ]);
}

/** What keeps the button on the toolbar: Chrome shows a pin beside each extension; Edge an eye, or a pin. */
export const pinIcon = () => (/** @type {any} */ (navigator).userAgentData?.brands?.some((/** @type {{ brand: string }} */ b) => b.brand === "Microsoft Edge") ? "the eye or pin" : "the pin");
