// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The Clipper's popup: save this page (or link, or passage) with one press, see where it went, and look
// through what's kept, as one list. Every change goes through the background, which owns the library.

import { CHANNEL, CREDIT, LINKS, MADE } from "../lib/about.js";
import { eventText, whenOf } from "../lib/event.js";
import { FORMATS } from "../lib/export.js";
import { FILE_MAX } from "../lib/import.js";
import { NO_FOLDER, TYPES, TYPE_GROUPS, canonicalKind, labelOf } from "../lib/types.js";
import { ID_LABELS, INTERNAL_IDS, idRef, isoDate } from "../lib/detect.js";
import { NOTE_MAX, evidenceFor, refFor } from "../lib/item.js";
import { filedAlready, samePerson, sameThing } from "../lib/filing.js";
import { looksLikeName, nameKey, tidyName } from "../lib/people.js";
import { byWho, day, figures, typeLine } from "../lib/card.js";
import { bookmarkOnly } from "../lib/bookmark.js";
import { captureTab, lean, subjectOf } from "../lib/capture.js";
import { asSkill, fits } from "../lib/skills.js";
import { formatTime, dayOf } from "../lib/time.js";
import { icon } from "../ui/icons.js";
import { HUES, folderLook, lookOf, paint } from "../ui/look.js";
import { mountLookup } from "./lookup.js";
import { NEWS, agreement, h, pinIcon, tile, typeTile } from "../ui/parts.js";

const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const isWindow = new URLSearchParams(location.search).has("window");
if (isWindow) document.body.classList.add("window");

/** @param {string} type @param {Record<string, unknown>} [extra] */
const ask = (type, extra = {}) => chrome.runtime.sendMessage({ type, ...extra });

const count = (/** @type {number} */ n, /** @type {string} */ one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** Identifiers that only repeat the page's address or title: not worth showing. */
const IN_ADDRESS = new Set(["youtube", "vimeo", "github", "gitlab", "kaggle", "kaggle_competition", "huggingface", "huggingface_dataset", "huggingface_space", "pypi", "cran", "bioconda", "bioconductor", "nfcore", "agent_skill"]);

const AUTO = "__auto";
const NEW = "__new";

/** @type {any} */
let st = null; // the background's state
/** @type {import("../lib/capture.js").Suggestion | null} */
let capture = null;
let kind = "webpage"; // the type in the form
/** The title field holds the page's title, a skill's name or, for an expert, the person's: each keeps its own words. */
const titles = { page: "", skill: "", who: "" };
/** The skills ticked on a page that has several, by id. */
const picked = new Set();
/** The person wants the page kept as a skill, not the skills on it. */
let whole = false;
/** @type {string | null} the folder the person picked while the popup is open; null until they do */
let chosen = null;
/** @type {{ name: string, parent: string | null } | null} the collection to make with the next save */
let fresh = null;
/** @type {any} what was just saved, while its screen shows */
let saved = null;
let tab = "save";

const folderOf = (/** @type {string | null | undefined} */ id) => (id ? st.folders.find((f) => f.id === id) ?? null : null);
const topOf = (/** @type {any} */ f) => (f?.parent ? folderOf(f.parent) ?? f : f);
const pathIn = (/** @type {string | null} */ id) => folderOf(id)?.path ?? NO_FOLDER;
const hostOf = (/** @type {string | null} */ url) => {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "";
  } catch {
    return "";
  }
};
const isExpert = () => kind === "expert";
/** Whether the page is the person's own profile (and so not evidence about them). */
const isProfile = () => capture?.kind === "expert";
/** What the form is about: the page, or the skill that it is. */
const subject = () => /** @type {import("../lib/capture.js").Suggestion} */ (capture && subjectOf(capture, kind, !!capture.quote && $("use-quote").checked));
/** Whether the person is choosing among the skills on the page. */
const picking = () => kind === "skill" && !!capture?.skills?.length && !capture.own && !capture.skill && !whole;
const titleKey = () => (isExpert() ? "who" : subject() !== capture ? "skill" : "page");

// ---------------------------------------------------------------------------
// The band, and which screen shows
// ---------------------------------------------------------------------------

/** @param {import("../ui/look.js").Hue} hue @param {string} art */
function dress(hue, art) {
  paint(document.body, hue);
  const box = $("art");
  if (box.dataset.art === art) return;
  box.dataset.art = art;
  box.replaceChildren(icon(art, 168));
  box.classList.remove("in");
  void box.offsetWidth; // so the movement plays again for the new picture
  box.classList.add("in");
}

function render() {
  renderDestination();
  renderLibrary();
  if (saved) renderDone();
  show();
}

function show() {
  document.body.dataset.view = tab;
  for (const id of ["save", "lookup", "library"]) $(id).hidden = id !== tab;
  for (const b of document.querySelectorAll("#tabs [role=tab]")) {
    const on = b.getAttribute("aria-controls") === tab;
    b.setAttribute("aria-selected", String(on));
    b.setAttribute("tabindex", on ? "0" : "-1");
  }
  const form = tab === "save" && !!capture && !saved;
  $("hero-save").hidden = !form;
  $("hero-done").hidden = !(tab === "save" && saved);
  $("hero-library").hidden = tab !== "library";
  $("hero-lookup").hidden = tab !== "lookup";
  $("save-form").hidden = !form;
  $("done").hidden = !saved;
  $("cannot").hidden = tab !== "save" || !!capture || !!saved;
  const look = tab === "lookup" ? lookup?.look() : tab === "save" && (saved || capture) ? lookOf(saved?.kind ?? kind) : null;
  dress(look ?? HUES.green, look?.icon ?? { library: "library", lookup: "search" }[tab] ?? "bookmark");
  fitAbstract();
}

/** @param {string} id */
function showTab(id) {
  tab = id;
  if (id === "save" && !read) void readPage();
  if (id === "lookup") lookup?.draw();
  show();
  $("main").scrollTop = 0;
  if (id === "lookup") return lookup?.focus();
  $("tabs").querySelector('[aria-selected="true"]')?.focus();
}

/** @type {ReturnType<typeof mountLookup> | null} Look up, once the popup knows whose it is */
let lookup = null;

// ---------------------------------------------------------------------------
// Save
// ---------------------------------------------------------------------------

/** Where the type in the form goes. */
const autoPlace = () => st.places?.[kind] ?? { folder: null, make: [], path: NO_FOLDER };

/** The folder choice in force: the person's, else the one they keep saving to, else the type's own. */
function choice() {
  if (chosen === NEW && fresh) return NEW;
  if (chosen !== null && (chosen === "" || chosen === AUTO || folderOf(chosen))) return chosen;
  return st.pinned ?? AUTO;
}

/** Why it was taken for this type, in a few words. */
function whyText() {
  if (!capture) return "";
  if (bookmarkOnly(capture.pageUrl)) return "On LinkedIn, only the link and the name are kept";
  if (!capture.readable) return "This page couldn't be read, so check the title.";
  if (isExpert() && !isProfile()) return "Saved by name, with this page as evidence";
  if (picking()) return "Pick the ones to keep";
  if (kind !== capture.kind) return "The type you chose";
  if (kind === "webpage") return "Something more specific? Press to choose.";
  const r = capture.reason;
  if (/^The page says/.test(r)) return r;
  return /^(DOI|Patent number)$/.test(r) ? `Recognized by its ${r === "DOI" ? r : r.toLowerCase()}` : `Recognized: ${/^[A-Z][a-z]/.test(r) && !/^(Google|Nature|LinkedIn|Semantic|Scopus)/.test(r) ? r.charAt(0).toLowerCase() + r.slice(1) : r}`;
}

function renderKind() {
  const words = picking() && (capture?.skills.length ?? 0) > 1 ? "AI skills" : typeLine(kind, capture && canonicalKind(capture.kind) === kind ? subject().media : null);
  $("kind-label").textContent = words;
  $("kind").dataset.kind = kind;
  $("kind").setAttribute("aria-label", `Type: ${words}. Change it`);
  $("reason").textContent = whyText();
}

/** A picture from the page's own site: asked for without saying where from, and gone if it can't be had. @param {HTMLImageElement} img @param {string | null | undefined} src */
function picture(img, src) {
  img.hidden = true;
  if (!src) return void img.removeAttribute("src");
  img.onload = () => {
    img.hidden = img.naturalWidth < 80 || img.naturalHeight < 60;
    fitAbstract();
  };
  img.onerror = () => (img.hidden = true);
  img.src = src;
}

const figureChips = (/** @type {any} */ c) => figures(c).map((f) => h("span", { class: `figure${f.key === "status" || f.key === "phase" ? " fact" : ""}`, title: f.title }, [h("b", { text: f.value }), f.label && ` ${f.label}`]));

/** The page, put in the form. */
function fillCapture() {
  if (!capture) return;
  const as = /** @type {any} */ (capture).as;
  capture = { ...capture, kind: canonicalKind(capture.kind) };
  kind = as ?? capture.kind;
  titles.page = capture.title;
  titles.skill = capture.own?.title ?? "";
  picked.clear();
  whole = false;
  if (capture.skills?.length === 1) picked.add(capture.skills[0].id);
  // On a profile, whose it is; on a page about one person only, that one. Otherwise the person says.
  const people = capture.people ?? [];
  titles.who = isProfile() ? people[0]?.name ?? (looksLikeName(capture.title) ? tidyName(capture.title) : "") : people.length === 1 || looksLikeName(capture.quote) ? people[0]?.name ?? "" : "";
  $("site").textContent = capture.mode === "link" ? `Link on ${capture.site}` : capture.site;
  const fav = $("favicon");
  fav.hidden = !(capture.favicon && /^https:/.test(capture.favicon));
  if (!fav.hidden) fav.src = capture.favicon;
  $("quote").textContent = capture.quote.length > 600 ? `${capture.quote.slice(0, 600)}…` : capture.quote;
  $("use-quote").checked = capture.mode === "selection" && !!capture.quote;
  $("people").replaceChildren(
    ...people.slice(0, 8).map((p) =>
      h("button", { type: "button", class: "chip person", "data-name": p.name, title: p.role ?? p.name, onclick: () => {
        $("title").value = titles.who = p.name;
        renderPeople();
        void checkAlready();
        $("save-btn").focus();
      } }, [h("span", { text: p.name })]),
    ),
  );
  const look = lookOf(capture.kind);
  $("evidence-icon").replaceChildren(typeTile(capture.kind, 18));
  paint($("evidence-box"), look);
  $("evidence-title").textContent = titles.page || capture.site;
  $("evidence-meta").textContent = [typeLine(capture.kind, capture.media), day(isoDate(capture.published ?? null)), capture.producer ?? capture.site].filter(Boolean).join(" · ");
  fillKind();
  if (st) renderDestination();
}

/** The card of what's being saved: the page's, or the skill's. */
function fillCard() {
  const s = subject();
  picture($("cover"), s.cover);
  $("abstract").textContent = s.summary ?? "";
  $("abstract").classList.remove("open");
  $("figures").replaceChildren(...figureChips(s));
  // Its own number, beside the reason: seen to be right, and one press to copy.
  const [idName, idValue] = Object.entries(s.ids).find(([k]) => !INTERNAL_IDS.has(k) && ID_LABELS[k] && !IN_ADDRESS.has(k)) ?? [];
  $("id-chip").dataset.id = idValue ?? "";
  $("id-chip").firstElementChild.textContent = idValue ?? "";
  $("id-chip").title = idValue ? `Copy ${ID_LABELS[idName ?? ""]} ${idValue}` : "";
  $("id-chip").onclick = () => copy(idValue ?? "", `${ID_LABELS[idName ?? ""]} copied`);
}

/** How much of a skill is kept, said before it's saved. @param {import("../lib/skills.js").Skill | null} skill */
function keptText(skill) {
  if (!skill) return "Saved as a title and a link. This page shows no skill file.";
  if (skill.pack) return "Saved as one item for the whole set, with its link.";
  if (skill.text) return fits(skill) ? `Saved with its instructions, ${count(skill.lines ?? 1, "line")}.` : "Saved with the first part of its instructions. The rest stays at its source.";
  return "Saved as a name and a link. This page doesn't show its instructions.";
}

/** What the form shows for the type in it: a page and its card, a person and the evidence, or the skills to pick from. */
function fillKind() {
  if (!capture) return;
  const who = isExpert();
  const found = who && !isProfile();
  const s = subject();
  const pick = picking();
  $("picker").hidden = !pick;
  $("card").hidden = pick;
  $("pick-page").hidden = !pick;
  if (pick) drawSkills();
  fillCard();
  const title = $("title");
  title.value = titles[titleKey()];
  title.placeholder = who ? "Whose name?" : "Title";
  $("title-name").textContent = who ? "The expert's name" : "Title";
  const authors = s.authors ?? [];
  const person = who ? (capture.people ?? []).find((p) => nameKey(p.name) === nameKey(titles.who)) : null;
  const by = who
    ? [person?.role, isProfile() ? capture.site : ""]
    : [byWho(authors), s.producer && s.producer !== authors[0] ? s.producer : "", day(isoDate(s.published ?? null))];
  $("byline").textContent = by.filter(Boolean).join(" · ");
  $("byline").hidden = !by.some(Boolean);
  $("cover").classList.toggle("off", found);
  $("id-chip").hidden = found || pick || !$("id-chip").dataset.id;
  $("who-box").hidden = !found || !$("people").children.length;
  $("evidence-box").hidden = !found;
  $("abstract-box").hidden = found || !s.summary;
  $("figures").hidden = found || !$("figures").children.length;
  $("quote-box").hidden = who || !capture.quote;
  $("kept").hidden = kind !== "skill" || (s === capture && !!capture.quote && $("use-quote").checked);
  $("kept-text").textContent = keptText(s.skill);
  // On GitHub, a skill's folder names its file and shows nothing of it.
  const file = s.skill && !s.skill.text && /^https:\/\/github\.com\/.+\/tree\//.test(s.skill.url) ? `${s.skill.url.replace("/tree/", "/blob/")}/SKILL.md` : "";
  $("kept-file").hidden = !file;
  if (file) $("kept-file").href = file;
  renderMoreSkills();
  renderKind();
  renderPeople();
}

/** On a tool's or a paper's page: the skills there are on it, one press away. */
function renderMoreSkills() {
  const all = capture?.skills ?? [];
  const each = all.filter((x) => !x.pack);
  $("more-skills").hidden = isExpert() || picking() || (kind === "skill" ? !whole : !capture?.own && !all.length);
  $("more-skills-title").textContent = capture?.own ? "This page is an AI skill" : each.length ? `${count(each.length, "AI skill")} on this page` : "AI skills to keep";
  $("more-skills-names").textContent = capture?.own ? capture.own.title : (each.length ? each : all).map((x) => x.name).slice(0, 6).join(", ");
}

/** What the person has of a skill on the page already, where it would go now. @param {import("../lib/skills.js").Skill} x */
function haveSkill(x) {
  const ids = { agent_skill: x.id };
  const same = sameThing(st.items.filter((/** @type {any} */ i) => canonicalKind(i.kind) === "skill"), { kind: "skill", ref: idRef("skill", ids) ?? "", ids });
  const had = foundAt(same, "skill");
  return had && !(x.text && had.skill?.lines === 0) ? had : null;
}

/** The skills on the page that match what's typed, each with its tick. */
function drawSkills() {
  const all = capture?.skills ?? [];
  $("pick-find-box").hidden = all.length < 9;
  const q = $("pick-find-box").hidden ? "" : $("pick-find").value.trim().toLowerCase();
  const list = $("skills");
  const at = list.scrollTop;
  const rows = all.filter((x) => !q || `${x.name} ${x.description} ${x.repo}`.toLowerCase().includes(q));
  const one = new Set(all.map((x) => x.repo)).size === 1;
  list.replaceChildren(
    ...rows.map((x) => {
      const had = haveSkill(x);
      if (had) picked.delete(x.id);
      const says = had ? `In ${pathIn(had.folder)} already` : x.pack ? "One item for the whole set, with its link" : x.description || (one ? "" : x.repo) || hostOf(x.url);
      return h("li", {}, [
        h("label", { title: x.description || x.name }, [
          h("input", { type: "checkbox", value: x.id, disabled: !!had, onchange: (/** @type {any} */ e) => {
            if (e.target.checked) picked.add(x.id);
            else picked.delete(x.id);
            renderPicked();
          } }),
          h("span", { class: "words" }, [h("span", { class: "t", text: x.name }), says && h("span", { class: "m", text: says })]),
        ]),
      ]);
    }),
    ...(rows.length ? [] : [h("li", { class: "none", text: "No skill by that name here." })]),
  );
  list.scrollTop = at;
  const each = all.filter((x) => !x.pack).length;
  $("picker-title").textContent = each ? `${count(each, "skill")} on this page` : "Skills for AI agents";
  renderPicked();
}

/** The ticks, the button that ticks them all, and what saving would save. */
function renderPicked() {
  const boxes = /** @type {HTMLInputElement[]} */ ([...$("skills").querySelectorAll("input")]);
  for (const b of boxes) b.checked = b.disabled || picked.has(b.value); // what's kept already is ticked, and stays so
  const free = freeBoxes();
  $("pick-all").hidden = free.length < 2;
  $("pick-all").textContent = free.every((b) => b.checked) ? "Choose none" : "Choose all";
  $("save-btn").disabled = !picked.size;
  $("save-btn").classList.toggle("idle", !picked.size);
  $("save-label").textContent = picked.size ? `Save ${count(picked.size, "skill")}` : "Pick a skill to save";
  $("note").placeholder = picked.size > 1 ? "Add a short note to each" : "Add a short note";
}

/** The rows "Choose all" is about: each skill that isn't kept yet, and not the item for the whole set. */
const freeBoxes = () => /** @type {HTMLInputElement[]} */ ([...$("skills").querySelectorAll("input:not(:disabled)")]).filter((b) => !capture?.skills.find((x) => x.id === b.value)?.pack);

function renderPeople() {
  const key = nameKey($("title").value);
  for (const b of $("people").children) b.setAttribute("aria-pressed", String(!!key && nameKey(b.dataset.name) === key));
}

/**
 * The abstract takes the lines the window has to spare (two at least), so the folder and the note
 * are in sight without scrolling; the button shows the rest, when there is any.
 */
function fitAbstract() {
  const p = $("abstract");
  if ($("abstract-box").hidden || $("save-form").hidden || tab !== "save") return;
  const open = p.classList.contains("open");
  const more = $("abstract-more");
  if (!open) {
    p.style.setProperty("--lines", "2");
    more.hidden = p.scrollHeight <= p.clientHeight + 2;
    if (!more.hidden) {
      // What's empty between the last field and the button.
      const last = [...$("save-form").children].filter((e) => !e.hidden && !e.classList.contains("dock")).pop();
      const spare = $("save-form").querySelector(".dock").getBoundingClientRect().top - (last?.getBoundingClientRect().bottom ?? 0);
      p.style.setProperty("--lines", String(Math.min(9, 2 + Math.max(0, Math.floor(spare / 19.5)))));
      more.hidden = p.scrollHeight <= p.clientHeight + 2;
    }
  }
  more.textContent = open ? "Show less" : "Show all";
  more.setAttribute("aria-expanded", String(open));
}

/** Where the clip goes, on the form. */
function renderDestination() {
  if (!capture) return;
  const c = choice();
  const place = autoPlace();
  let path = pathIn(c);
  let look = folderLook(topOf(folderOf(c)));
  let tag = "";
  if (c === AUTO) {
    path = place.path;
    look = folderLook(topOf(folderOf(place.folder ?? place.make[0]?.parent)) ?? { name: place.make[0]?.name ?? "" });
    tag = "Automatic";
  } else if (c === NEW && fresh) {
    path = fresh.parent ? `${pathIn(fresh.parent)} › ${fresh.name}` : fresh.name;
    look = folderLook(topOf(folderOf(fresh.parent)));
    tag = "New";
  } else if (c === "") path = `${NO_FOLDER}, in no folder`;
  $("folder").dataset.value = c;
  $("folder-path").textContent = path;
  $("folder").setAttribute("aria-label", `Goes to ${path}. Change it`);
  $("folder-tag").hidden = !tag;
  $("folder-tag").replaceChildren(...(tag === "Automatic" ? [icon("spark", 12), tag] : [tag]));
  paint($("folder"), look);
  const own = ![AUTO, NEW, ""].includes(c);
  $("pin-row").hidden = !own;
  $("pin").checked = own && st.pinned === c;
  void checkAlready();
}

/** What would be saved, as the form says now. */
function currentCapture() {
  if (!capture) return null;
  const s = subject();
  const useQuote = s === capture && !!capture.quote && $("use-quote").checked;
  const base = { ...lean(s), note: $("note").value };
  if (isExpert()) return { ...base, kind, title: tidyName($("title").value), pageKind: capture.kind, pageTitle: titles.page, apart: !$("apart-row").hidden && $("apart").checked };
  return {
    ...base,
    mode: useQuote ? "selection" : s.mode === "selection" ? "page" : s.mode,
    kind,
    title: $("title").value,
    quote: useQuote ? capture.quote : null,
  };
}

let alreadySeq = 0;
/** @type {any} the item it already is, when saving again would add nothing */
let there = null;
/**
 * The one of them that saving here would only repeat: the background's own rule, so the button never
 * promises what won't happen.
 * @param {any[]} same what the person has of it @param {string} k
 */
function foundAt(same, k) {
  const at = choice();
  const m = { folders: Object.fromEntries(st.folders.map((/** @type {any} */ f) => [f.id, f])) };
  return (at === NEW ? null : at === AUTO ? filedAlready(/** @type {any} */ (m), same, k, autoPlace().folder) : same.find((i) => (i.folder ?? "") === at)) ?? null;
}

/** "Already in …": the person has this thing, by any of its names (its DOI, its PubMed number, its page). */
async function checkAlready() {
  const seq = ++alreadySeq;
  const c = /** @type {any} */ (currentCapture());
  if (!c || !st) return;
  if (picking()) {
    showAlready(null, null);
    $("apart-row").hidden = true;
    return drawSkills();
  }
  $("save-btn").disabled = false;
  $("save-btn").classList.remove("idle");
  const own = isProfile();
  if (isExpert() && !c.title) return showAlready(null, null);
  const ref = await refFor(c);
  if (isExpert()) {
    const orcid = (c.people ?? []).find((/** @type {any} */ p) => nameKey(p.name) === nameKey(c.title))?.orcid;
    const who = { ref, name: c.title, url: own ? c.url : null, ids: own ? c.ids : {}, orcid };
    const had = samePerson(st.items, who);
    const page = had && (await evidenceFor(c));
    const known = had && page ? ((await ask("item", { id: had.id }))?.item?.evidence ?? []).some((/** @type {any} */ e) => e.ref === page.ref || (e.url && e.url === page.url)) : !!had;
    if (seq !== alreadySeq) return;
    // A name can be shared; an ORCID iD or a profile can't.
    $("apart-row").hidden = !had || known || had.ref === ref && !ref.startsWith("person:");
    if (!$("apart-row").hidden && $("apart").checked) return showAlready(null, null);
    return showAlready(had, known ? had : null, had && !known ? `${had.title} is in your library${had.evidence ? ` with ${count(had.evidence, "page")} of evidence` : ""}` : "", "This page joins the evidence.");
  }
  if (seq !== alreadySeq) return;
  $("apart-row").hidden = true;
  const same = sameThing(st.items, { kind: c.kind, ref, url: c.url, ids: c.ids });
  const found = ref.startsWith("quote:") ? null : foundAt(same, c.kind);
  const first = found ?? same[0];
  const places = [...new Set([first, ...same].filter(Boolean).map((i) => pathIn(/** @type {any} */ (i).folder)))];
  // Saved from a list before, as a name and a link: this page has the rest.
  if (found?.skill?.lines === 0 && c.skill?.text) {
    showAlready(found, null, `Already in ${pathIn(found.folder)}`, "Without its instructions. This page has them.");
    $("save-label").textContent = "Add its instructions";
    return;
  }
  showAlready(first, found, `Already in ${places.slice(0, 2).join(" and ")}`, found ? "Choose another folder to keep it there too." : "Saving it keeps it here too.");
}

/** @param {any} had @param {any} same @param {string} [text] @param {string} [hint] */
function showAlready(had, same, text = "", hint = "") {
  there = same;
  if (!had) $("apart-row").hidden = $("apart-row").hidden || !$("apart").checked;
  $("already").hidden = !had;
  $("already-text").textContent = text || (had ? `${had.title} is in your library` : "");
  $("already-hint").textContent = text ? hint : "Nothing new to add from this page.";
  $("save-label").textContent = same ? "Show in your library" : had && isExpert() ? "Add as evidence" : "Save";
}

function saveError(/** @type {string} */ text) {
  $("save-error").textContent = text;
  $("save-error").hidden = !text;
}

/** Ask the background to save, with the button saying so. @param {string} type @param {any} what */
async function sendSave(type, what) {
  const at = choice();
  const btn = $("save-btn");
  btn.disabled = true;
  const label = $("save-label").textContent;
  $("save-label").textContent = "Saving";
  btn.querySelector("svg")?.replaceWith(icon("sync", 18, "spin"));
  const r = await ask(type, { ...what, auto: at === AUTO, folder: at === AUTO || at === NEW ? null : at || null, newFolder: at === NEW ? fresh : null }).catch(() => null);
  btn.disabled = false;
  $("save-label").textContent = label;
  btn.querySelector("svg")?.replaceWith(icon("bookmark", 18));
  if (!r?.ok) {
    saveError(r?.message ?? "That didn't save. Try again.");
    await refresh();
    return null;
  }
  // What's saved next while the popup is open goes in the new collection too.
  if (at === NEW) chosen = r.folder ?? AUTO;
  fresh = null;
  if (!r.already) {
    $("note").value = "";
    noteLeft($("note"), $("note-left"));
  }
  return r;
}

/** The skills that are ticked. */
async function savePicked() {
  if (!capture) return;
  const page = capture;
  const some = page.skills.filter((x) => picked.has(x.id));
  const r = await sendSave("saveMany", { captures: some.map((x) => ({ ...lean(asSkill(page, x)), note: $("note").value })) });
  if (!r) return;
  const names = some.map((x) => x.name);
  const from = [...new Set(some.map((x) => x.repo || page.site))];
  saved = { ...r, kind: "skill", many: some.length, title: names.length > 3 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.join(", "), cover: null, line: [some.length > 1 ? "AI skills" : "AI skill", from.length === 1 ? from[0] : page.site].join(" · ") };
  picked.clear();
}

async function onSave(ev) {
  ev.preventDefault();
  const c = /** @type {any} */ (currentCapture());
  if (!c || $("save-btn").disabled) return;
  if (picking()) {
    saveError("");
    await savePicked();
    return saved && showSaved();
  }
  if (there) {
    const i = there;
    showTab("library");
    return itemSheet(i);
  }
  saveError("");
  if (!c.title.trim()) {
    saveError(isExpert() ? "An expert is saved by name. Write who it is, or press one of the names." : "Give it a title first.");
    return $("title").focus();
  }
  const r = await sendSave("save", { capture: c });
  if (!r) return;
  const found = isExpert() && !isProfile();
  saved = { ...r, kind, ids: c.ids, url: c.url, facts: c.facts, summary: c.summary, title: c.title.trim(), cover: found ? null : c.cover, line: found ? `Expert · ${titles.page || c.site}` : [typeLine(kind, kind === capture?.kind ? c.media : null), (kind === "event" && whenOf(c.facts?.start, c.facts?.end)) || (c.producer ?? c.site)].filter(Boolean).join(" · ") };
  await showSaved();
}

async function showSaved() {
  await refresh();
  $("main").scrollTop = 0;
  $("done-title").focus();
  void pinTip();
  if (isWindow) setTimeout(() => !document.body.matches(":hover") && window.close(), 4500);
}

/** What was saved, and where it is. */
function renderDone() {
  if (!saved) return;
  const { where, already, evidence, completed, many = 0, had = 0 } = saved;
  $("done-title").textContent = already ? `You have ${many > 1 ? "them" : "it"} already` : completed ? "Instructions added" : evidence ? "Evidence added" : many > 1 ? `Saved ${count(many - had, "skill")}` : "Saved";
  const also = had && !already ? ` You had ${had === 1 ? "one" : had} already.` : "";
  $("save-status").textContent = already ? `${many > 1 ? "They're" : "It's"} in ${where}, so nothing was added.` : `In ${where}, in this browser`;
  if (also) $("save-status").textContent += `${$("save-status").textContent.endsWith(".") ? "" : "."}${also}`;
  $("tick").replaceChildren(icon("check", 30));
  const pic = /** @type {HTMLImageElement} */ (h("img", { class: "cover small", alt: "", referrerpolicy: "no-referrer" }));
  picture(pic, saved.cover);
  $("done-thing").replaceChildren(typeTile(saved.kind, 22), h("div", { class: "card-words" }, [h("div", { class: "t", text: saved.title }), h("div", { class: "byline", text: saved.line })]), pic);
  $("done-thing").querySelector(".tile").classList.add("solid");
  $("undo").hidden = already || completed;
  const event = saved.kind === "event" && saved.url ? saved : null;
  $("share-done").hidden = !event;
  void accountBox($("account-done"));
  $("share-done").onclick = () => shareSheet(event);
}

/**
 * The account, in a build that has one: sign in, or what's copied there. Hidden in this repository's build.
 * @param {HTMLElement} box
 */
async function accountBox(box) {
  /** @type {import("../lib/account.js").AccountState} */
  const a = await ask("account").catch(() => ({ on: false }));
  box.hidden = !a.on;
  if (!a.on) return;
  const again = () => accountBox(box);
  const act = (/** @type {string} */ type, /** @type {string} */ text, look = "line") => h("button", { type: "button", class: `btn ${look}`, text, onclick: async (/** @type {Event} */ e) => {
    /** @type {HTMLButtonElement} */ (e.currentTarget).disabled = true;
    const r = await ask(type).catch(() => null);
    if (!r || r.ok === false || r.error) snack("That didn't work. Your clips are safe in this browser.");
    await again();
  } });
  if (!a.who) return box.replaceChildren(h("p", { text: a.ended ? `You were signed out of ${a.name}. Your clips are safe in this browser.` : `Keep a copy in ${a.name}, and open it from any computer.` }), act("accountIn", a.signIn ?? "Sign in", "solid wide"), h("p", { class: "fine", text: a.first ?? "" }));
  box.replaceChildren(
    h("p", { role: "status", text: a.problem ?? (a.waiting ? `New clips go to ${a.name} in a minute. Signed in as ${a.who}.` : `Copied to ${a.name}. Signed in as ${a.who}.`) }),
    h("div", { class: "pair" }, [h("a", { class: "btn line", href: a.open, target: "_blank", rel: "noopener noreferrer", text: `Open ${a.name}` }), a.waiting ? act("accountSend", a.problem ? "Try again" : "Copy now") : act("accountOut", "Sign out")]),
  );
}

/**
 * An event for the CFDE community. SDD Public takes it from the person, signed in there: no address fills its form in.
 * @param {{ title: string, url?: string | null, summary?: string | null, facts?: Record<string, unknown> | null } | null} e
 */
function shareSheet(e) {
  if (!e?.url) return;
  const url = e.url;
  $("share-name").textContent = e.title;
  $("share-when").textContent = [whenOf(e.facts?.start, e.facts?.end), e.facts?.where].filter(Boolean).join(" · ");
  $("share-events").href = CHANNEL.events;
  $("share-go").onclick = async () => {
    // Copied first: the popup closes when the other tab opens.
    await copy(url, "Link copied");
    void chrome.tabs.create({ url: CHANNEL.url });
  };
  $("share-text").onclick = () => {
    $("share-sheet").close();
    void copy(eventText(e), "Details copied");
  };
  openSheet($("share-sheet"));
}

async function undoSave() {
  if (!saved) return;
  $("undo").disabled = true;
  const { evidence } = saved;
  const r = await ask("undo", { id: saved.itemId, ids: saved.itemIds, evidence, title: saved.title }).catch(() => null);
  $("undo").disabled = false;
  if (!r?.ok) return snack("That didn't work. Try again.");
  saved = null;
  await refresh();
  $("save-btn").focus();
  snack(evidence ? "Taken back. The evidence is as it was." : "Taken back. Nothing was saved.");
}

/** Chrome hides a new extension behind the puzzle piece: say how to keep it in the toolbar, until it is. */
async function pinTip() {
  const { tip_pin: seen } = await chrome.storage.local.get("tip_pin");
  const s = await chrome.action.getUserSettings?.().catch(() => null);
  $("tip").hidden = !!seen || !s || s.isOnToolbar !== false;
}

/** How many characters a note has left, once it's being written. @param {HTMLInputElement} input @param {HTMLElement} out */
function noteLeft(input, out) {
  const n = Array.from(input.value).length;
  out.hidden = !n;
  out.textContent = `${n}/${NOTE_MAX}`;
  out.classList.toggle("full", n >= NOTE_MAX);
}

// ---------------------------------------------------------------------------
// Library: one list, by time, by type or by title
// ---------------------------------------------------------------------------

/** @type {"time" | "type" | "title"} */
let by = "time";
const STEP = 60;
let showing = STEP;
/** @type {{ head: string | null, items: any[] }[]} */
let groups = [];

const savedAt = (/** @type {any} */ i) => String(i.created_at || "");
const newest = (/** @type {any[]} */ items) => [...items].sort((a, b) => savedAt(b).localeCompare(savedAt(a)) || String(a.id).localeCompare(String(b.id)));
const byTitle = new Intl.Collator("en", { numeric: true, sensitivity: "base" });
const lead = (/** @type {string} */ t) => t.replace(/^[^\p{L}\p{N}]+/u, "").replace(/^(?:the|a|an)\s+/i, "");

/** "Today", "Yesterday", "Earlier this week", "December", "2025": the day it was saved, in the person's time zone. */
function when(/** @type {string} */ iso) {
  const then = dayOf(iso);
  const today = dayOf(new Date().toISOString());
  if (!then || !today) return "Earlier";
  const days = Math.round((Date.parse(today) - Date.parse(then)) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Earlier this week";
  if (then.slice(0, 7) === today.slice(0, 7)) return "Earlier this month";
  const month = new Date(`${then.slice(0, 7)}-15T12:00:00Z`).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  return then.slice(0, 4) === today.slice(0, 4) ? month : `${month} ${then.slice(0, 4)}`;
}

/** @param {any[]} items */
function grouped(items) {
  if (by === "title") return [{ head: null, items: [...items].sort((a, b) => byTitle.compare(lead(a.title), lead(b.title))) }];
  /** @type {Map<string, any[]>} */
  const m = new Map();
  const key = by === "time" ? (/** @type {any} */ i) => when(savedAt(i)) : (/** @type {any} */ i) => canonicalKind(i.kind);
  for (const i of newest(items)) {
    const k = key(i);
    const list = m.get(k);
    if (list) list.push(i);
    else m.set(k, [i]);
  }
  if (by === "time") return [...m].map(([head, list]) => ({ head, items: list }));
  const order = TYPES.map((t) => t.kind);
  const at = (/** @type {string} */ k) => (order.includes(k) ? order.indexOf(k) : order.length);
  return [...m].sort((a, b) => at(a[0]) - at(b[0])).map(([k, list]) => ({ head: `${labelOf(k)} · ${list.length}`, items: list }));
}

function renderLibrary() {
  void accountBox($("account-library"));
  const items = st.items;
  $("list-bar").hidden = $("export-part").hidden = !items.length;
  $("export").lastElementChild.textContent = items.length ? "Export" : "Import";
  $("export-text").textContent = `${count(items.length, "item")}, all in this browser. Keep a copy in case you change browsers or remove the Clipper.`;
  $("list-empty").hidden = items.length > 0;
  drawList();
}

/** The list as it's asked for: every word searched for has to be somewhere in the item. */
function drawList() {
  const words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean);
  const found = !words.length
    ? st.items
    : st.items.filter((/** @type {any} */ i) => {
        const text = `${i.title} ${labelOf(i.kind)} ${i.media ?? ""} ${i.by ?? ""} ${i.source ?? ""} ${i.note ?? ""} ${hostOf(i.url)} ${pathIn(i.folder)} ${i.ref}`.toLowerCase();
        return words.every((w) => text.includes(w));
      });
  $("results-title").hidden = !words.length || !st.items.length;
  $("results-title").textContent = found.length ? count(found.length, "match", "matches") : `Nothing for “${$("search").value.trim()}”`;
  for (const b of document.querySelectorAll("[data-by]")) b.setAttribute("aria-checked", String(b.getAttribute("data-by") === by));
  groups = grouped(found);
  drawRows(words);
}

function drawRows(/** @type {string[]} */ words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean)) {
  let left = showing;
  const out = [];
  for (const g of groups) {
    if (left <= 0) break;
    const part = g.items.slice(0, left);
    left -= part.length;
    if (g.head) out.push(h("h2", { class: "group-head", text: g.head }));
    out.push(h("ul", { class: "items" }, part.map((i) => itemRow(i, words))));
  }
  $("list").replaceChildren(...out);
}

/** The title with what was searched for marked. @param {string} text @param {string[]} words */
function marked(text, words) {
  const w = words.filter((x) => x.length > 1).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!w.length) return [text];
  return text.split(new RegExp(`(${w.join("|")})`, "gi")).map((p, n) => (n % 2 ? h("mark", { text: p }) : p));
}

/** @param {any} i @param {string[]} [words] what was searched for */
function itemRow(i, words = []) {
  const expert = canonicalKind(i.kind) === "expert";
  const facts = expert
    ? ["Expert", i.evidence ? count(i.evidence, "page of evidence", "pages of evidence") : hostOf(i.url)]
    : [typeLine(i.kind, i.media), day(i.date), i.source ?? i.by ?? hostOf(i.url)];
  return h("li", {}, [
    typeTile(i.kind),
    h("button", { type: "button", class: "words", "aria-haspopup": "dialog", onclick: () => itemSheet(i) }, [
      h("span", { class: "t", title: i.title }, marked(i.title, words)),
      h("span", { class: "m", text: facts.filter(Boolean).join(" · ") }),
      i.note && h("span", { class: "n" }, [icon("note", 13), h("span", {}, marked(i.note, words))]),
    ]),
    i.url && h("a", { class: "icon-btn", href: i.url, target: "_blank", rel: "noopener noreferrer", title: "Open the page", "aria-label": `Open “${i.title}”` }, [icon("open", 17)]),
  ]);
}

/** All that's kept about an item, and what to do with it. @param {any} row */
async function itemSheet(row) {
  const r = await ask("item", { id: row.id }).catch(() => null);
  const i = r?.item ?? row;
  const expert = canonicalKind(i.kind) === "expert";
  $("item-sheet-title").textContent = i.title;
  const pic = /** @type {HTMLImageElement} */ (h("img", { class: "cover", alt: "", referrerpolicy: "no-referrer" }));
  picture(pic, i.cover);
  const lines = (expert ? [i.role ?? ""] : [i.by, [i.source ?? hostOf(i.url), day(i.date)].filter(Boolean).join(" · ")]).filter(Boolean);
  const nums = figureChips(i);
  const evidence = i.evidence?.length ? i.evidence : [];
  $("item-about").replaceChildren(
    ...[
      h("div", { class: "card-top" }, [
        h("div", { class: "card-words" }, [paint(h("div", { class: "kind-line" }, [icon(lookOf(i.kind).icon, 16), typeLine(i.kind, i.media)]), lookOf(i.kind)), ...lines.map((text) => h("p", { class: "byline", text }))]),
        pic,
      ]),
      nums.length ? h("div", { class: "figures" }, nums) : null,
      i.summary ? h("p", { class: "summary", text: i.summary }) : null,
      i.skill ? h("p", { class: "kept" }, [icon("skill", 16), h("span", { text: !i.skill.lines ? "Its name and link are kept. Clip its own page to add its instructions." : i.skill.cut ? "The first part of its instructions is kept with it." : `Its instructions are kept with it, ${count(i.skill.lines, "line")}.` })]) : null,
      evidence.length
        ? h("div", { class: "evidence-list" }, [
            h("div", { class: "label", text: `Evidence · ${evidence.length}` }),
            h("ul", { class: "items" }, [...evidence].reverse().map((e) => h("li", {}, [
              typeTile(e.kind, 18),
              h("div", { class: "words" }, [
                h(e.url ? "a" : "span", { class: "t", title: e.title, ...(e.url ? { href: e.url, target: "_blank", rel: "noopener noreferrer" } : {}) }, [e.title]),
                h("span", { class: "m", text: [labelOf(e.kind), day(e.date), e.site].filter(Boolean).join(" · ") }),
              ]),
            ]))),
          ])
        : null,
      h("p", { class: "fine", text: `Saved ${formatTime(savedAt(i), "date")}${i.path ? ` in ${i.path}` : ""}` }),
    ].filter((x) => x !== null),
  );
  // The note, changed in place.
  const note = $("item-note");
  note.value = i.note ?? "";
  noteLeft(note, $("item-note-left"));
  const keep = async () => {
    const now = note.value.replace(/\s+/g, " ").trim();
    if (now === (i.note ?? "")) return;
    i.note = now;
    await ask("setNote", { id: i.id, note: now, title: i.title });
    await refresh();
  };
  note.onchange = keep;
  note.onkeydown = (/** @type {KeyboardEvent} */ e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    void keep().then(() => snack(note.value.trim() ? "Note kept" : "Note removed"));
    $("item-sheet").close();
  };
  $("item-open").hidden = !i.url;
  if (i.url) $("item-open").href = i.url;
  $("item-open").lastChild.textContent = expert && !i.ref.startsWith("orcid:") && evidence.some((/** @type {any} */ e) => e.url === i.url) ? "Evidence" : "Open page";
  $("item-copy").hidden = !i.url;
  $("item-copy").onclick = () => {
    $("item-sheet").close();
    void copy(i.url, "Link copied");
  };
  $("item-share").hidden = canonicalKind(i.kind) !== "event" || !i.url;
  $("item-share").onclick = () => {
    $("item-sheet").close();
    shareSheet(i);
  };
  $("item-move").onclick = () => {
    $("item-sheet").close();
    const done = async (/** @type {any} */ extra, /** @type {string} */ where) => {
      await ask("moveItem", { id: i.id, title: i.title, ...extra });
      await refresh();
      snack(`Moved to ${where}`);
    };
    openPlaces({
      title: "Move it to",
      current: i.folder ?? "",
      onPick: (id) => done({ folder: id || null }, pathIn(id)),
      onNew: () => openNew({ title: "New collection", go: "Move it here", parent: topOf(folderOf(i.folder))?.id ?? null, onDone: (name, parent) => done({ make: { name, parent } }, name) }),
    });
  };
  $("item-remove").onclick = async () => {
    $("item-sheet").close();
    await ask("removeItem", { id: i.id, title: i.title });
    await refresh();
    snack("Removed from your library", async () => {
      await ask("restoreItem", { id: i.id, title: i.title });
      await refresh();
      snack("It's back");
    });
  };
  openSheet($("item-sheet"));
}

// ---------------------------------------------------------------------------
// Export: the library as a file
// ---------------------------------------------------------------------------

/** @param {string} format */
async function exportLibrary(format) {
  $("export-sheet").close();
  const r = await ask("export", { format }).catch(() => null);
  if (!r?.ok) return snack(r?.message ?? "That didn't work. Try again.");
  const url = URL.createObjectURL(new Blob([r.text], { type: r.type }));
  h("a", { href: url, download: r.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  snack(`${count(r.count, "item")} saved to your downloads`);
}

/**
 * Choosing a file takes the focus, and a browser may close a popup that loses it, with the choice in it. So the file is
 * chosen in a window of the Clipper's own.
 */
async function chooseImport() {
  if (isWindow) return $("import-file").click();
  await chrome.windows.create({ url: chrome.runtime.getURL("popup/popup.html?window=1&import=1"), type: "popup", width: 420, height: 640 });
  window.close();
}

/** @param {File} file */
async function importLibrary(file) {
  $("export-sheet").close();
  if (file.size > FILE_MAX) return snack(`That file is too large. The Clipper reads up to ${FILE_MAX / 1e6} MB.`, null, 6000);
  const r = await file.text().then((text) => ask("import", { text })).catch(() => null);
  if (!r?.ok) return snack(r?.message ?? "That didn't work. Try again.", null, 6000);
  await refresh();
  const said = [
    r.added ? `${count(r.added, "item")} added` : "Nothing new in that file",
    r.there && `${r.there.toLocaleString("en-US")} already here`,
    r.unread && `${r.unread.toLocaleString("en-US")} couldn't be read`,
  ];
  const undo = async () => {
    await ask("undo", { ids: r.itemIds });
    await refresh();
    snack("Taken back out");
  };
  snack(said.filter(Boolean).join(". "), r.added ? undo : null, 8000);
}

const FORMAT_ICON = { ris: "paper", csv: "dataset", json: "library" };

// ---------------------------------------------------------------------------
// Sheets: the type, the folder, a new collection
// ---------------------------------------------------------------------------

/** @param {HTMLDialogElement} d */
function openSheet(d) {
  const find = /** @type {HTMLInputElement | null} */ (d.querySelector("input[type=search]"));
  if (find) find.value = "";
  d.showModal();
  if (!find) d.focus(); // not its close button
  const body = d.querySelector(".sheet-body");
  if (body) body.scrollTop = 0;
  d.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "center" });
  find?.focus();
}

const shown = (/** @type {Element} */ d) => /** @type {HTMLElement[]} */ ([...d.querySelectorAll(".sheet-body button")]).filter((b) => b.offsetParent);

/** Keyboard and pointer, the same in every sheet: arrows move, Enter takes the first match, Esc closes. */
function wireSheet(/** @type {HTMLDialogElement} */ d) {
  d.querySelector("[data-close]")?.addEventListener("click", () => d.close());
  d.addEventListener("click", (e) => e.target === d && d.close());
  d.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault(); // or the browser closes the whole popup
      return d.close();
    }
    const list = shown(d);
    const at = list.indexOf(/** @type {any} */ (document.activeElement));
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? at + 1 : at - 1;
      if (next < 0) /** @type {any} */ (d.querySelector("input[type=search]"))?.focus();
      else list[Math.min(next, list.length - 1)]?.focus();
    } else if (e.key === "Enter" && e.target instanceof HTMLInputElement && e.target.type === "search") {
      e.preventDefault();
      if (e.target.value.trim()) list[0]?.click();
    }
  });
}

function setKind(/** @type {string} */ k) {
  kind = k;
  $("note").placeholder = "Add a short note";
  $("kind-sheet").close();
  saveError("");
  fillKind();
  renderDestination();
  show();
  if (isExpert() && !$("title").value) $("title").focus();
  if (picking()) focusSkills();
}

const focusSkills = () => /** @type {HTMLElement | null} */ ($("skills").querySelector("input:not(:disabled)"))?.focus({ preventScroll: true });

function drawKinds() {
  const q = $("kind-find").value.trim().toLowerCase();
  const pick = (/** @type {import("../lib/types.js").ItemType} */ t) =>
    paint(h("button", { type: "button", class: "pick", "data-kind": t.kind, title: t.hint, "aria-current": t.kind === kind ? "true" : false, onclick: () => setKind(t.kind) }, [typeTile(t.kind), h("span", { class: "words" }, [h("span", { text: t.label })])]), lookOf(t.kind));
  const groups = TYPE_GROUPS.map((g) => ({ ...g, types: g.types.filter((t) => !q || `${t.label} ${t.hint} ${t.kind}`.toLowerCase().includes(q)) })).filter((g) => g.types.length);
  // What the name says comes before what the description mentions.
  if (q) {
    const all = groups.flatMap((g) => g.types).sort((a, b) => Number(b.label.toLowerCase().startsWith(q)) - Number(a.label.toLowerCase().startsWith(q)));
    return $("kinds").replaceChildren(all.length ? h("div", { class: "kinds" }, all.map(pick)) : h("p", { class: "group", text: "No type by that name. “Web page” takes anything." }));
  }
  const suggested = capture && TYPES.find((t) => t.kind === canonicalKind(capture.kind));
  $("kinds").replaceChildren(
    ...(suggested && suggested.kind !== kind ? [h("h3", { class: "group", text: "Suggested" }), h("div", { class: "kinds" }, [pick(suggested)])] : []),
    ...groups.flatMap((g) => [h("h3", { class: "group", text: g.name }), h("div", { class: "kinds" }, g.types.map(pick))]),
  );
}

/** @type {{ title: string, current: string, auto?: boolean, onPick: (id: string) => any, onNew?: () => void } | null} */
let places = null;

/** @param {NonNullable<typeof places>} o */
function openPlaces(o) {
  places = o;
  $("folder-sheet-title").textContent = o.title;
  $("new-here").parentElement.hidden = !o.onNew;
  drawPlaces();
  openSheet($("folder-sheet"));
}

function drawPlaces() {
  if (!places) return;
  const o = places;
  const q = $("folder-sheet").open ? $("folder-find").value.trim().toLowerCase() : "";
  const pick = (/** @type {string} */ id, /** @type {any} */ hue, /** @type {string} */ ico, /** @type {string} */ name, /** @type {{ sub?: string, n?: number, in?: boolean }} */ x = {}) =>
    paint(
      h("button", { type: "button", class: `pick${x.in ? " in" : ""}`, "data-folder": id, "aria-current": id === o.current ? "true" : false, onclick: () => ($("folder-sheet").close(), o.onPick(id)) }, [
        tile(hue, ico, x.in ? 16 : 20),
        h("span", { class: "words" }, [h("span", { text: name }), x.sub && h("span", { class: "m", text: x.sub })]),
        x.n ? h("span", { class: "c", text: String(x.n) }) : null,
      ]),
      hue,
    );
  const rows = st.folders
    .filter((f) => !q || f.path.toLowerCase().includes(q))
    .map((f) => pick(f.id, folderLook(topOf(f)), "folder", q ? f.path : f.name, { in: f.depth > 0 && !q, n: f.count }));
  $("places").replaceChildren(
    ...(o.auto && !q ? [pick(AUTO, HUES.green, "spark", "By its type", { sub: autoPlace().path })] : []),
    ...rows,
    ...(!q ? [pick("", HUES.stone, "library", "In no folder")] : []),
    ...(q && !rows.length ? [h("p", { class: "group", text: "No folder by that name." })] : []),
  );
}

/** @type {((name: string, parent: string | null) => any) | null} */
let onNewPlace = null;

/** @param {{ title: string, go: string, parent: string | null, onDone: (name: string, parent: string | null) => any }} o */
function openNew(o) {
  onNewPlace = o.onDone;
  $("new-sheet-title").textContent = o.title;
  $("new-go").textContent = o.go;
  // Two levels only: a collection goes in a folder, and holds items.
  const tops = st.folders.filter((f) => f.depth === 0);
  $("new-parent").replaceChildren(...tops.map((f) => h("option", { value: f.id, text: f.name })), h("option", { value: "", text: "None: make it a folder of its own" }));
  $("new-parent").value = tops.some((f) => f.id === o.parent) ? o.parent : "";
  $("new-name").value = "";
  openSheet($("new-sheet"));
  $("new-name").focus();
}

// ---------------------------------------------------------------------------
// Small things
// ---------------------------------------------------------------------------

let snackTimer = 0;
/** @param {string} text @param {(() => any) | null} [undo] @param {number} [stay] */
function snack(text, undo = null, stay = undo ? 6000 : 2600) {
  $("snack-text").textContent = text;
  $("snack-undo").hidden = !undo;
  $("snack-undo").onclick = () => {
    $("snack").hidden = true;
    void undo?.();
  };
  $("snack").hidden = false;
  clearTimeout(snackTimer);
  snackTimer = window.setTimeout(() => ($("snack").hidden = true), stay);
}

/** @param {string} text @param {string} said */
async function copy(text, said) {
  try {
    await navigator.clipboard.writeText(text);
    snack(said);
  } catch {
    snack("The browser didn't allow copying");
  }
}

function menu(/** @type {boolean} */ open) {
  $("more-menu").hidden = !open;
  $("more").setAttribute("aria-expanded", String(open));
}

/** The icons that never change, put beside their words once. */
function furnish() {
  const before = { shortcuts: "keyboard", how: "help", help: "webpage", source: "tool", "item-open": "open", "item-copy": "copy", "item-move": "move", "item-remove": "trash" };
  for (const [id, name] of Object.entries(before)) $(id).prepend(icon(name, 18));
  $("kind").append(icon("chevron", 20));
  $("save-btn").prepend(icon("bookmark", 18));
  $("save-btn").append(h("kbd", { "aria-hidden": "true", text: "↵" }));
  $("folder-icon").append(icon("folder"));
  $("note-icon").append(icon("note"));
  $("item-note-icon").append(icon("note"));
  $("folder").append(icon("chevron", 18));
  $("already").prepend(icon("check", 20));
  $("see-library").prepend(icon("library", 17));
  $("undo").prepend(icon("undo", 16));
  for (const id of ["share-done", "item-share", "share-go"]) $(id).prepend(icon("open", 16));
  $("share-text").prepend(icon("copy", 16));
  $("species").append(icon("chevron", 14));
  $("more").prepend(icon("more", 20));
  $("export").prepend(icon("open", 15));
  $("tip-icon").append(icon("puzzle", 22));
  $("tip-pin").textContent = pinIcon();
  $("tip-close").append(icon("close", 16));
  $("kept").prepend(icon("skill", 16));
  $("more-skills-icon").append(icon("skill"));
  $("more-skills").append(icon("chevron", 18));
  paint($("more-skills"), lookOf("skill"));
  $("new-here").prepend(icon("plus", 16));
  for (const b of document.querySelectorAll("[data-close]")) b.append(icon("close", 18));
  for (const id of ["search", "look", "kind-find", "folder-find", "pick-find"]) $(id).before(icon("search", 18));
  for (const [id, name] of [["cannot", "webpage"], ["list-empty", "library"]]) $(id).prepend(tile(HUES.green, name, 24));
  $("home").href = LINKS.site;
  $("help").href = LINKS.help;
  $("source").href = LINKS.source;
  $("privacy").href = LINKS.privacy;
  $("credit").href = CREDIT.url;
  $("credit").textContent = CREDIT.text;
  $("made").textContent = `${MADE.text}. ${CREDIT.text}`;
  $("made-foot").href = MADE.url;
  $("made-foot").textContent = MADE.text;
  const pick = (/** @type {string} */ art, /** @type {string} */ label, /** @type {string} */ hint, /** @type {() => void} */ onclick, props = {}) =>
    h("button", { type: "button", class: "pick", onclick, ...props }, [tile(HUES.green, art), h("span", { class: "words" }, [h("span", { text: label }), h("span", { class: "m", text: hint })])]);
  $("formats").replaceChildren(...Object.entries(FORMATS).map(([id, f]) => pick(FORMAT_ICON[/** @type {keyof typeof FORMAT_ICON} */ (id)], f.label, f.hint, () => exportLibrary(id), { "data-format": id })));
  $("import-part").append(pick("undo", "Read a copy back in", "The JSON file that a Clipper exported", chooseImport, { id: "import" }));
}

// ---------------------------------------------------------------------------
// Wiring
// ---------------------------------------------------------------------------

async function refresh() {
  st = await ask("state");
  render();
}

/** @param {any} [hint] what was right-clicked, when the person had to agree first */
async function loadCapture(hint) {
  read = true;
  const pending = await ask("pending");
  if (pending) return pending;
  if (isWindow) return null;
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return t ? captureTab(t, hint ?? undefined).catch(() => null) : null;
}

/** Whether the page has been read. Opened to look something up, the Clipper leaves the page alone. */
let read = false;

/** @param {any} [hint] */
async function readPage(hint) {
  capture = await loadCapture(hint);
  fillCapture();
  render();
  if (tab !== "save") return;
  if (capture && picking()) focusSkills();
  else if (capture) (isExpert() && !titles.who ? $("title") : $("save-btn")).focus();
}

/** The first time: say what the Clipper reads, keeps and sends, and read nothing until the person agrees. */
async function agreeFirst() {
  document.body.classList.add("asking");
  document.body.dataset.view = "agree";
  dress(HUES.green, "bookmark");
  const hint = await new Promise((done) => {
    $("agree").replaceChildren(agreement(LINKS, () => ask("agree").then((r) => done(r?.hint)), st.agreedBefore));
    if (st.agreedBefore) {
      $("agree-big").textContent = NEWS.title;
      $("agree-why").textContent = NEWS.text;
      $("agree-why").hidden = false;
    }
    $("agree").hidden = $("hero-agree").hidden = false;
    $("agree").querySelector("button").focus();
  });
  document.body.classList.remove("asking");
  $("agree").hidden = $("hero-agree").hidden = true;
  st = await ask("state");
  return hint;
}

async function main() {
  furnish();
  const tabs = /** @type {HTMLElement[]} */ ([...document.querySelectorAll("#tabs [role=tab]")]);
  for (const b of tabs) b.addEventListener("click", () => showTab(b.getAttribute("aria-controls") ?? "save"));
  $("tabs").addEventListener("keydown", (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) tabs[(tabs.indexOf(e.target) + step + tabs.length) % tabs.length]?.click();
  });

  // The menu
  $("more").addEventListener("click", () => menu($("more-menu").hidden));
  document.addEventListener("click", (e) => {
    if (!(/** @type {Element} */ (e.target)).closest?.("#more, #more-menu")) menu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || $("more-menu").hidden) return;
    e.preventDefault();
    menu(false);
    $("more").focus();
  });
  $("how").addEventListener("click", () => ask("welcome"));
  $("shortcuts").addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));

  // Save
  $("save-form").addEventListener("submit", onSave);
  $("title").addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); // a title is one line, however it's shown
    $("save-form").requestSubmit();
  });
  $("note").addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault(); // and so is a note
    $("save-form").requestSubmit();
  });
  $("title").addEventListener("input", () => {
    saveError("");
    titles[titleKey()] = $("title").value;
    if (!isExpert()) return;
    renderPeople();
    void checkAlready();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !$("save-form").hidden && !document.querySelector("dialog[open]")) $("save-form").requestSubmit();
  });
  $("abstract-more").addEventListener("click", () => {
    $("abstract").classList.toggle("open");
    fitAbstract();
  });
  new ResizeObserver(fitAbstract).observe($("main"));
  for (const id of ["note", "item-note"]) $(id).addEventListener("input", () => noteLeft($(id), $(`${id}-left`)));
  $("use-quote").addEventListener("change", () => {
    if (capture?.own && kind === "skill") fillKind(); // the skill itself, not a passage from it
    void checkAlready();
  });
  $("more-skills").addEventListener("click", () => {
    whole = false;
    if (capture?.own) $("use-quote").checked = false;
    setKind("skill");
  });
  $("pick-page").addEventListener("click", () => {
    whole = true;
    setKind("skill");
    $("save-btn").focus();
  });
  $("pick-all").addEventListener("click", () => {
    const free = freeBoxes();
    const on = !free.every((b) => b.checked);
    for (const b of free) on ? picked.add(b.value) : picked.delete(b.value);
    renderPicked();
  });
  $("pick-find").addEventListener("input", drawSkills);
  $("pick-find").addEventListener("keydown", (/** @type {KeyboardEvent} */ e) => {
    if (e.key !== "Enter" && e.key !== "ArrowDown") return;
    e.preventDefault(); // it finds; it doesn't save
    focusSkills();
  });
  $("apart").addEventListener("change", checkAlready);
  $("kind").addEventListener("click", () => {
    $("kind-find").value = "";
    drawKinds();
    openSheet($("kind-sheet"));
  });
  $("kind-find").addEventListener("input", drawKinds);
  $("folder").addEventListener("click", () =>
    openPlaces({
      title: "Where should it go?",
      current: choice(),
      auto: true,
      onPick: async (id) => {
        chosen = id;
        // Letting the type choose again is also how to stop saving everything to one collection.
        if (id === AUTO && st.pinned) await ask("pin", { folder: null });
        await refresh();
      },
      onNew: () => {
        const place = autoPlace();
        const at = folderOf(place.folder);
        openNew({
          title: "New collection",
          go: "Use this collection",
          parent: at ? at.parent ?? at.id : place.make[0]?.parent ?? null,
          onDone: (name, parent) => {
            fresh = { name, parent };
            chosen = NEW;
            renderDestination();
            $("save-btn").focus();
          },
        });
      },
    }),
  );
  $("folder-find").addEventListener("input", drawPlaces);
  $("new-here").addEventListener("click", () => {
    const next = places?.onNew;
    $("folder-sheet").close();
    next?.();
  });
  $("new-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = $("new-name").value.replace(/\s+/g, " ").trim();
    if (!name) return $("new-name").focus();
    $("new-sheet").close();
    await onNewPlace?.(name, $("new-parent").value || null);
  });
  $("pin").addEventListener("change", async () => {
    await ask("pin", { folder: $("pin").checked ? choice() : null });
    await refresh();
  });
  $("undo").addEventListener("click", undoSave);
  $("see-library").addEventListener("click", () => showTab("library"));
  $("tip-close").addEventListener("click", async () => {
    $("tip").hidden = true;
    await chrome.storage.local.set({ tip_pin: true });
  });

  // Library
  $("search").addEventListener("input", () => {
    showing = STEP;
    drawList();
  });
  const sorts = /** @type {HTMLElement[]} */ ([...document.querySelectorAll("[data-by]")]);
  for (const b of sorts) {
    b.addEventListener("click", () => {
      by = /** @type {any} */ (b.dataset.by);
      showing = STEP;
      void chrome.storage.local.set({ list_by: by });
      drawList();
    });
    b.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const next = sorts[(sorts.indexOf(b) + step + sorts.length) % sorts.length];
      next.click();
      next.focus();
    });
  }
  $("main").addEventListener("scroll", () => {
    const m = $("main");
    if (tab !== "library" || m.scrollTop + m.clientHeight < m.scrollHeight - 500 || groups.reduce((n, g) => n + g.items.length, 0) <= showing) return;
    showing += STEP;
    drawRows();
  });
  $("export").addEventListener("click", () => openSheet($("export-sheet")));
  $("import-file").addEventListener("change", () => {
    const [file] = $("import-file").files;
    $("import-file").value = ""; // so the same file can be chosen again
    if (file) void importLibrary(file);
  });
  for (const d of document.querySelectorAll("dialog")) {
    d.setAttribute("tabindex", "-1");
    wireSheet(d);
  }

  by = /** @type {any} */ ((await chrome.storage.local.get("list_by")).list_by ?? "time");
  st = await ask("state");
  const hint = st.agreed ? null : await agreeFirst();
  lookup = mountLookup({ ask, state: () => st, snack, copy, refresh, openSheet, dressed: () => tab === "lookup" && show() });
  const importing = isWindow && new URLSearchParams(location.search).has("import");
  const wanted = importing ? { tab: "library", q: "" } : await ask("wanted");
  await lookup.ready();
  if (!wanted) await readPage(hint);
  // Nothing to save here (a new tab, the browser's own pages): there's always something to look up.
  if (wanted?.tab === "library") showTab("library");
  if (importing) openSheet($("export-sheet"));
  else if (wanted || (!capture && !isWindow)) {
    tab = "lookup";
    render();
    lookup.focus();
    if (wanted?.q) void lookup.go(wanted.q);
  }
  // Another part of the Clipper changed something (a quick save, another window): show it.
  let timer = 0;
  chrome.storage.onChanged.addListener((_c, area) => {
    if (area !== "local") return;
    clearTimeout(timer);
    timer = window.setTimeout(refresh, 150);
  });
}

void main();
