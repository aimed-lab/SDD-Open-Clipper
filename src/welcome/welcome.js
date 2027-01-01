// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The page that opens once, when the Clipper is added: pin it, press it, find it again.

import { CREDIT, LINKS, MADE } from "../lib/about.js";
import { TYPES, homePath } from "../lib/types.js";
import { icon } from "../ui/icons.js";
import { agreement, h, pinIcon, typeTile } from "../ui/parts.js";

const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const ask = (/** @type {string} */ type) => chrome.runtime.sendMessage({ type });

/** What the board at the top shows: one for each folder, so the sorting is seen at a glance. */
const SHOWN = ["paper", "trial", "expert", "patent", "vendor", "dataset"];

function fill() {
  $("board").append(
    ...SHOWN.map((kind, i) => {
      const t = TYPES.find((x) => x.kind === kind);
      if (!t) return "";
      const row = h("div", {}, [typeTile(kind, 20), h("b", { text: t.label }), h("span", { class: "to" }, [icon("folder", 16), h("span", { text: homePath(kind) })])]);
      row.style.animationDelay = `${0.15 + i * 0.09}s`;
      return row;
    }),
  );
  $("kinds").append(...TYPES.map((t) => h("div", {}, [typeTile(t.kind, 20), h("span", {}, [h("strong", { text: t.label }), h("small", { text: homePath(t.kind) })])])));
  $("pic-puzzle").append(icon("puzzle", 19));
  $("pic-pin").append(icon("pin", 17));
  $("pic-look").append(icon("search", 19));
  $("ready-tick").append(icon("check", 17));
  $("promise-icon").append(icon("check", 22));
  $("help").href = LINKS.help;
  $("privacy").href = LINKS.privacy;
  $("credit").href = CREDIT.url;
  $("credit").textContent = CREDIT.text;
  $("made").href = MADE.url;
  $("made").textContent = MADE.text;
  for (const [kind, w] of /** @type {[string, string][]} */ ([["paper", "78%"], ["expert", "52%"], ["trial", "66%"]])) {
    const bar = h("i");
    bar.style.width = w;
    $("pic-lines").append(h("span", {}, [typeTile(kind, 14), bar]));
  }
}

/** The first step ticks itself once the button is on the toolbar. */
async function pinned() {
  const s = await chrome.action.getUserSettings?.().catch(() => null);
  const on = s?.isOnToolbar === true;
  $("step-pin").classList.toggle("done-step", on);
  $("pin-text").textContent = on
    ? "Done. The Clipper is on your toolbar."
    : `Press the puzzle piece at the top of the window, then ${pinIcon()} beside SDD Open Clipper.`;
  $("pic-pin").replaceChildren(icon(on ? "check" : "pin", 17));
  return on;
}

async function keys() {
  const all = await chrome.commands.getAll().catch(() => []);
  const set = all.find((c) => c.name === "_execute_action")?.shortcut ?? "";
  // "Alt+Shift+S" in Windows and Linux, "⌥⇧S" on a Mac.
  const caps = set.includes("+") ? set.split("+") : [...set];
  if (caps.length) $("keys").replaceChildren(...caps.map((c) => h("kbd", { text: c })));
  else {
    const img = h("img", { src: "../icons/icon128.png", alt: "", width: 56, height: 56 });
    img.style.borderRadius = "14px";
    $("keys").replaceChildren(img);
  }
  $("press-text").textContent = caps.length ? "Press its button or these keys. Or right-click a page, a link or a highlighted passage." : "Or right-click a page, a link or a highlighted passage.";
}

async function render() {
  const st = await ask("state");
  // First what it reads, keeps and sends.
  $("agree").hidden = st.agreed;
  $("ready").hidden = !st.agreed;
  if (!st.agreed && !$("agree").children.length) $("agree").append(agreement(LINKS, () => ask("agree").then(render), st.agreedBefore));
}

fill();
await Promise.all([render(), pinned(), keys()]);
// They may have agreed in the popup meanwhile.
document.addEventListener("visibilitychange", () => void (document.hidden || render()));
const watch = setInterval(async () => {
  if (!document.hidden && (await pinned())) clearInterval(watch);
}, 1500);
