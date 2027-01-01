// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The popup's Look up: one box for a gene, a drug, an assay, a trial, a paper or any topic. The answer
// comes from the public databases (lib/lookup.js), asked by this window itself when the person presses
// Enter, never while they type. A result opens its own page there; saving it is the same save as any clip's.

import { abstractsOf, asker, lookUp, PART_NAMES, SOURCES, SPECIES, speciesOf, understand } from "../lib/lookup.js";
import { citation, ris } from "../lib/cite.js";
import { idRef } from "../lib/detect.js";
import { sameThing } from "../lib/filing.js";
import { icon } from "../ui/icons.js";
import { HUES, lookOf, paint } from "../ui/look.js";
import { h, tile, typeTile } from "../ui/parts.js";

/** @typedef {import("../lib/lookup.js").Part} Part @typedef {import("../lib/lookup.js").Finding} Finding */

const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
/** How long an answer is kept, for when the popup is opened again: long enough to read a page it led to. */
const KEEP = 30 * 60_000;
const RECENT = 8;
/** One of each, for whoever hasn't looked anything up yet. */
const EXAMPLES = [["STAT3", "a gene, and the CFDE data on it"], ["type 2 diabetes", "a disease, across the CFDE programs"], ["Gleevec", "a drug, by any of its names"], ["rs75932628", "a variant"], ["TREM2 microglia", "papers, trials, assays and data sets"]];
/** How each part looks, and what "all of them" is called. @type {Record<string, [kind: string, where: string]>} */
const LOOK = { cfde: ["dataset", "the CFDE Workbench"], drugs: ["drug", "ChEMBL"], papers: ["paper", "PubMed"], trials: ["trial", "ClinicalTrials.gov"], assays: ["instrument", "PubChem"], datasets: ["dataset", "GEO"] };
const ORDER = /** @type {const} */ (["cfde", "best", "drugs", "papers", "trials", "assays", "datasets"]);

/**
 * @param {{ ask: (type: string, extra?: Record<string, unknown>) => Promise<any>, state: () => any,
 *   snack: (text: string, undo?: (() => any) | null, ms?: number) => void, copy: (text: string, said: string) => Promise<void>,
 *   refresh: () => Promise<void>, openSheet: (d: any) => void, dressed: () => void }} o
 */
export function mountLookup({ ask, state, snack, copy, refresh, openSheet, dressed }) {
  /** @type {{ asked: import("../lib/lookup.js").Asked, species: string, at: number, parts: Partial<Record<Part["key"], Part>>, scroll?: number, open?: string } | null} what's on the screen, and where the person left it */
  let now = null;
  /** @type {AbortController | null} */
  let running = null;
  /** The result that's open, and what's being saved. */
  let open = "";
  const saving = new Set();
  let ncbiKey = "";
  /** NCBI's requests queue here, whoever asks. */
  const line = { turn: Promise.resolve(), last: 0 };
  /** The answer has just come: it rises once, not each time another part arrives. */
  let arriving = false;
  /** The abstracts being asked for, and for which answer. @type {{ of: object, done: Promise<void> } | null} */
  let getting = null;
  /** The long texts opened to their end. */
  const full = new Set();

  const mine = () => state().look;
  const talk = (/** @type {AbortSignal | null} */ signal = null) => asker({ signal, key: ncbiKey, line });

  /** The item the person has of it already. @param {Finding} f */
  const had = (f) => sameThing(state().items, { kind: f.capture.kind, ref: idRef(f.capture.kind, f.capture.ids ?? {}), url: f.capture.url, ids: f.capture.ids ?? {} })[0] ?? null;

  /** Kept for half an hour at most: the background takes it away then , whether or not the popup is opened again. */
  function keep() {
    if (!now || Date.now() - now.at >= KEEP) return;
    void chrome.alarms.create("looked", { when: now.at + KEEP });
    void chrome.storage.session.set({ looked: now });
  }

  /** The last answer is gone from here too. */
  function forget() {
    running?.abort();
    now = null;
    open = "";
    $("look").value = $("look-status").textContent = "";
  }

  /**
   * The abstracts of every paper in the answer, asked for together: PubMed isn't told which of them the
   * person opened or saved.
   */
  function abstracts() {
    const mineNow = now;
    if (!mineNow) return Promise.resolve();
    if (getting?.of === mineNow) return getting.done;
    const missing = Object.values(mineNow.parts).flatMap((p) => p.items.filter((f) => f.paper && f.text === undefined));
    if (!missing.length) return Promise.resolve();
    const pmid = (/** @type {Finding} */ f) => f.paper?.pmid ?? "";
    const done = abstractsOf(talk(running?.signal ?? null), missing.map(pmid))
      .then((found) => missing.forEach((f) => (f.text = found[pmid(f)] ?? "")))
      .catch(() => {})
      .then(() => {
        if (getting?.of === mineNow) getting = null;
        if (now !== mineNow) return;
        keep();
        if (missing.some((f) => f.id === open)) draw();
      });
    getting = { of: mineNow, done };
    return done;
  }

  /** @param {string} raw */
  async function go(raw) {
    const asked = understand(raw);
    if (!asked) return $("look").focus();
    running?.abort();
    const run = (running = new AbortController());
    $("look").value = asked.q;
    open = "";
    full.clear();
    $("look-status").textContent = `Looking up ${asked.q}`;
    const mineNow = { asked, species: mine().species, at: Date.now(), parts: /** @type {Partial<Record<Part["key"], Part>>} */ ({}) };
    now = mineNow;
    void remember(asked.q);
    draw();
    $("main").scrollTop = 0;
    await lookUp(asked, {
      on: talk(run.signal),
      species: mineNow.species,
      tell: (p) => {
        if (now !== mineNow || run.signal.aborted) return;
        mineNow.parts[p.key] = p;
        // One clear answer opens by itself.
        if (p.key === "best" && p.items.length) open = p.items[0].id;
        arriving = p.key === "best" && p.state === "done";
        draw();
        keep();
      },
    });
    if (now !== mineNow) return;
    $("look-status").textContent = said(mineNow.parts);
    await abstracts();
  }

  /** The answer in a line, for whoever listens to the page. @param {Partial<Record<Part["key"], Part>>} parts */
  const said = ({ best, ...rest }) =>
    [best?.items[0] && [best.items[0].title, best.items[0].by].filter(Boolean).join(", "), ...Object.values(rest).filter((p) => p.total).map((p) => `${PART_NAMES[p.key]}: ${p.total.toLocaleString("en-US")}`)].filter(Boolean).join(". ") || "Nothing found";

  /** @param {string} q */
  const remember = (q) => ask("lookSettings", { recent: [q, ...mine().recent.filter((/** @type {string} */ x) => x.toLowerCase() !== q.toLowerCase())].slice(0, RECENT) }).then(refresh);

  /** @param {Finding} f */
  async function save(f) {
    if (saving.has(f.id)) return;
    saving.add(f.id);
    draw();
    // A paper keeps its abstract, as one saved from its own page does.
    if (f.paper && f.text === undefined) await Promise.race([abstracts(), new Promise((r) => setTimeout(r, 5000))]);
    const summary = f.paper ? f.text : f.capture.summary;
    const r = await ask("save", { capture: { ...f.capture, summary: summary || null, note: null }, auto: true }).catch(() => null);
    saving.delete(f.id);
    await refresh();
    draw();
    if (!r?.ok) return snack(r?.message ?? "That didn't save. Try again.", null, 5000);
    snack(r.already ? `Already in ${r.where}` : `Saved to ${r.where}`, r.already ? null : () => ask("undo", { id: r.itemId, title: f.title }).then(refresh).then(draw));
  }

  /** A file for Zotero, EndNote or My Bibliography. @param {Finding} f */
  function file(f) {
    if (!f.paper) return;
    const url = URL.createObjectURL(new Blob([ris([f.paper])], { type: "application/x-research-info-systems" }));
    h("a", { href: url, download: `pubmed-${f.paper.pmid}.ris` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    snack("Citation file saved to your downloads");
  }

  /** Opens a result in place. @param {Finding} f */
  function toggle(f) {
    open = open === f.id ? "" : f.id;
    if (open && f.paper && f.text === undefined) void abstracts();
    draw();
  }

  // --- Drawing ---------------------------------------------------------------

  const short = (/** @type {number} */ n) => new Intl.NumberFormat("en-US", { notation: "compact" }).format(n);
  const upper = (/** @type {string} */ s) => s.charAt(0).toUpperCase() + s.slice(1);
  const away = (/** @type {string} */ url, /** @type {(Node | string)[]} */ kids, cls = "") => h("a", { class: cls, href: url, target: "_blank", rel: "noopener noreferrer" }, kids);
  /** A result's title opens its own page at the database that gave it. @param {Finding} f @param {string} cls */
  const titled = (f, cls) => h("a", { class: cls, href: f.url, target: "_blank", rel: "noopener noreferrer", title: `Open in ${f.links[0].name}`, "data-act": "open", text: f.title });

  /** @param {Finding} f @param {boolean} [big] */
  function saveButton(f, big = false) {
    const has = had(f);
    const busy = saving.has(f.id);
    const label = has ? "In your library" : busy ? "Saving" : "Save";
    if (big) return h("button", { type: "button", class: `btn small ${has ? "line" : "solid"}`, "data-act": "save", disabled: !!has || busy, onclick: () => save(f) }, [icon(has ? "check" : "bookmark", 15), label]);
    return h("button", { type: "button", class: `icon-btn${has ? " had" : ""}`, "data-act": "save", disabled: !!has || busy, title: has ? label : `Save “${f.title}”`, onclick: () => save(f) }, [icon(has ? "check" : "bookmark", 18), h("span", { class: "sr", text: has ? label : `Save ${f.title}` })]);
  }

  /** @param {Finding} f */
  const factLine = (f) => (f.facts.length || f.warn) && h("div", { class: "figures" }, [f.warn && h("b", { class: "warned", text: f.warn }), ...f.facts.map((x) => h("span", { text: x }))]);

  /** @param {Finding} f @param {string} text */
  const words = (f, text) => {
    const long = text.length > 360 && !full.has(f.id);
    const p = h("p", { class: `about-it${long ? " cut" : ""}`, text });
    return long ? h("div", {}, [p, h("button", { type: "button", class: "again", "data-act": "all", text: "Read it all", onclick: () => (full.add(f.id), draw()) })]) : p;
  };

  /** What an open result says, and what to do with it. @param {Finding} f @param {boolean} inCard */
  function details(f, inCard) {
    const missing = f.paper && f.text === undefined;
    return h("div", { class: "more" }, [
      !!f.names?.length && h("p", { class: "fine called" }, [`Also called ${f.names.join(", ")}`]),
      missing && getting?.of === now ? h("p", { class: "fine", text: "Getting the abstract…" }) : missing ? h("p", { class: "fine" }, ["PubMed didn't give the abstract. ", h("button", { type: "button", class: "again", "data-act": "abstract", text: "Try again", onclick: () => (void abstracts(), draw()) })]) : f.text ? words(f, f.text) : f.paper && h("p", { class: "fine", text: "PubMed has no abstract for it." }),
      h("div", { class: "row-acts" }, [
        saveButton(f, true),
        f.paper && h("button", { type: "button", class: "btn line small", "data-act": "cite", onclick: () => f.paper && copy(citation(f.paper), "Citation copied") }, [icon("copy", 15), "Citation"]),
        f.paper && h("button", { type: "button", class: "btn line small", "data-act": "ris", title: "A file for Zotero, EndNote or NCBI's My Bibliography", onclick: () => file(f) }, [icon("paper", 15), "RIS file"]),
      ]),
      h("p", { class: "elsewhere" }, [h("span", { text: inCard ? "Open in" : "Open" }), ...f.links.map((l) => away(l.url, [l.name]))]),
    ]);
  }

  /** The answer itself, over everything else. @param {Finding} f */
  function card(f) {
    const box = h("article", { class: `card answer${arriving ? " in" : ""}`, "data-id": f.id }, [
      h("div", { class: "answer-top" }, [
        typeTile(f.kind, 22),
        h("div", { class: "words" }, [h("h2", { class: f.title.length > 40 ? "long" : "" }, [titled(f, "")]), f.by && h("p", { class: "m", text: f.by })]),
      ]),
      f.alias && h("p", { class: "alias", text: f.alias }),
      f.also?.length && h("div", { class: "also" }, [h("span", { text: "Other genes with that name:" }), ...f.also.map((s) => h("button", { type: "button", class: "chip", onclick: () => go(s) }, [h("span", { text: s })]))]),
      factLine(f),
      details(f, true),
    ]);
    return paint(box, lookOf(f.kind));
  }

  /** @param {Finding} f @param {string} kind */
  function row(f, kind) {
    const on = open === f.id;
    return h("li", { class: on ? "on" : "", "data-id": f.id }, [
      h("div", { class: "found-row" }, [
        h("div", { class: "words" }, [titled(f, "t"), h("span", { class: "m", text: f.by }), factLine(f)]),
        h("button", { type: "button", class: "icon-btn turn", "data-act": "more", "aria-expanded": String(on), title: f.paper ? "Read the abstract here" : "See more here", onclick: () => toggle(f) }, [icon("chevron", 18), h("span", { class: "sr", text: `${f.paper ? "Read the abstract of" : "See more about"} ${f.title}` })]),
        saveButton(f),
      ]),
      on && paint(details(f, false), lookOf(kind)),
    ]);
  }

  /** @param {Part} p */
  function group(p) {
    const [kind, where] = LOOK[p.key];
    const head = h("h2", { class: "group-head", id: `look-${p.key}` }, [p.key === "drugs" && p.against ? `Approved or tested for ${p.against}` : p.key === "drugs" && p.of ? `Drugs that act on ${p.of}` : p.key === "cfde" ? `CFDE resources${p.of ? ` on ${p.of}` : ""}` : PART_NAMES[p.key], p.state === "done" && h("span", { class: "n", text: p.total.toLocaleString("en-US") })]);
    /** @type {(Node | string | null | false)[]} */
    const body =
      p.state === "asking"
        ? [h("p", { class: "fine asking", text: `Asking ${where}…` })]
        : p.state === "failed"
          ? [h("p", { class: "fine" }, [`${upper(where)} didn't answer. `, h("button", { type: "button", class: "again", text: "Try again", onclick: () => now && go(now.asked.q) })])]
          : p.items.length || p.held?.length
            ? [!!p.held?.length && h("div", { class: "held" }, p.held.map((x) => away(x.url, [h("b", { text: short(x.n) }), ` ${x.label}`], "chip"))), p.items.length > 0 && h("ul", { class: "found" }, p.items.map((f) => row(f, kind))), p.more && p.total > p.items.length && away(p.more, [`See all ${p.total.toLocaleString("en-US")} in ${where}`, icon("open", 14)], "all")]
            : [h("p", { class: "fine", text: `Nothing in ${where}.` })];
    return h("section", { class: "part", "data-part": p.key, "aria-labelledby": `look-${p.key}` }, [head, ...body]);
  }

  /** The counts, at a glance, and a way down to each. @param {Part[]} parts */
  const jump = (parts) =>
    parts.length > 1 &&
    h(
      "nav",
      { class: "jump", "aria-label": "Parts of the answer" },
      parts.map((p) =>
        h("button", { type: "button", class: "chip", disabled: p.state !== "done" || !p.total, onclick: () => $(`look-${p.key}`)?.scrollIntoView({ block: "start", behavior: "smooth" }) }, [h("span", { text: PART_NAMES[p.key] }), h("b", { text: p.state === "asking" ? "…" : p.state === "failed" ? "–" : short(p.total) })]),
      ),
    );

  const names = Object.values(SOURCES).map((s) => s.name);
  const promise = () => h("p", { class: "fine told" }, [`Your browser asks ${names.slice(0, -1).join(", ")} and ${names.at(-1)} directly. Nobody else sees what you look up.`]);

  /** Before anything is looked up: what it can do, and the person's own last words. */
  function start() {
    const { recent } = mine();
    return [
      recent.length > 0 &&
        h("section", { class: "part" }, [
          h("div", { class: "promo-head" }, [h("h2", { class: "group-head", text: "Lately" }), h("button", { type: "button", id: "look-clear", class: "again", text: "Clear", onclick: () => ask("lookSettings", { recent: [] }).then(refresh).then(draw) })]),
          h("div", { class: "chips" }, recent.map((/** @type {string} */ q) => h("button", { type: "button", class: "chip", onclick: () => go(q) }, [h("span", { text: q })]))),
        ]),
      h("section", { class: "part" }, [
        h("h2", { class: "group-head", text: recent.length ? "It knows" : "Try one" }),
        h("ul", { class: "tries" }, EXAMPLES.map(([q, what]) => h("li", {}, [h("button", { type: "button", onclick: () => go(q) }, [h("strong", { text: q }), h("span", { text: what })])]))),
        h("p", { class: "fine", text: "Or paste a PMID, DOI, NCT, UniProt, GEO or ChEMBL number." }),
        h("p", { class: "fine", text: "CFDE is the NIH Common Fund Data Ecosystem. Its Workbench searches the data of many Common Fund programs at once." }),
      ]),
      promise(),
    ];
  }

  /** Drawing again replaces what the keyboard was on: the way back to it. */
  function held() {
    const el = /** @type {HTMLElement | null} */ (document.activeElement);
    if (!el || !$("look-body").contains(el)) return null;
    const id = /** @type {HTMLElement | null} */ (el.closest("[data-id]"))?.dataset.id;
    const act = el.dataset.act;
    return () => {
      const box = id ? $("look-body").querySelector(`[data-id="${CSS.escape(id)}"]`) : null;
      const same = act ? box?.querySelector(`[data-act="${act}"]:not(:disabled)`) : null;
      /** @type {HTMLElement | null} */ (same ?? box?.querySelector("button:not(:disabled), a") ?? null)?.focus({ preventScroll: true });
    };
  }

  function draw() {
    const parts = now ? ORDER.flatMap((k) => now?.parts[k] ?? []) : [];
    const best = now?.parts.best;
    const rest = parts.filter((p) => p.key !== "best" && !(p.key === "drugs" && p.state === "done" && !p.items.length));
    const common = now?.parts.cfde;
    const over = parts.length > 0 && !best?.missed && parts.every((p) => p.state === "done") && parts.every((p) => !p.items.length && !p.held?.length);
    const at = $("main").scrollTop;
    const back = held();
    $("look-body").replaceChildren(
      ...(now
        ? [
            jump(rest),
            !over && common && group(common),
            best?.state === "asking" && h("p", { class: "fine asking", text: "Looking it up…" }),
            ...(best?.items ?? []).map(card),
            best?.missed && h("p", { class: "fine" }, [`${best.missed} didn't answer, so something by that name may be missing here. `, h("button", { type: "button", class: "again", text: "Try again", onclick: () => now && go(now.asked.q) })]),
            best?.state === "failed" && h("p", { class: "notice" }, ["The databases didn't answer. Check your connection, then try again. ", h("button", { type: "button", class: "again", text: "Try again", onclick: () => now && go(now.asked.q) })]),
            over && h("div", { class: "empty" }, [tile(HUES.green, "search", 24), h("h2", { text: `Nothing found for “${now.asked.q}”` }), h("p", { text: "Check the spelling, or use fewer words." })]),
            ...(over ? [] : rest.filter((p) => p !== common).map(group)),
          ]
        : start()
      ).filter((x) => !!x),
    );
    arriving = false;
    $("main").scrollTop = at;
    back?.();
    $("species-name").textContent = SPECIES[mine().species][0];
    dressed();
  }

  // --- Wiring ----------------------------------------------------------------

  $("look-form").addEventListener("submit", (/** @type {Event} */ e) => {
    e.preventDefault();
    void go($("look").value);
  });
  $("look").addEventListener("input", () => {
    if ($("look").value || !now) return;
    running?.abort();
    now = null;
    void chrome.storage.session.remove("looked");
    draw();
  });
  $("species").addEventListener("click", () => {
    $("look-species").value = mine().species;
    $("ncbi-key").value = "";
    $("ncbi-key").placeholder = ncbiKey ? "Your key is in use" : "Paste your key";
    $("ncbi-forget").hidden = !ncbiKey;
    openSheet($("look-sheet"));
  });
  $("look-species").replaceChildren(...Object.entries(SPECIES).map(([k, [name]]) => h("option", { value: k, text: name })));
  $("look-settings").addEventListener("submit", async (/** @type {Event} */ e) => {
    e.preventDefault();
    const species = speciesOf($("look-species").value);
    const typed = $("ncbi-key").value.trim();
    if (typed && !/^[\w-]{20,64}$/.test(typed)) return void ($("ncbi-wrong").hidden = false);
    const changed = species !== mine().species;
    if (typed) await chrome.storage.local.set({ ncbi_key: (ncbiKey = typed) });
    $("ncbi-key").value = "";
    if (changed) await ask("lookSettings", { species }).then(refresh);
    $("look-sheet").close();
    if (changed && now) void go(now.asked.q);
    else draw();
  });
  $("ncbi-key").addEventListener("input", () => ($("ncbi-wrong").hidden = true));
  $("ncbi-forget").addEventListener("click", async () => {
    ncbiKey = "";
    await chrome.storage.local.remove("ncbi_key");
    $("ncbi-forget").hidden = true;
    $("ncbi-key").placeholder = "Paste your key";
    snack("Your NCBI key is gone from this browser");
  });

  // Opening a result closes the popup: opened again, it's where the person left it, so they can go down a list.
  $("look-body").addEventListener("click", (/** @type {Event} */ e) => {
    if (!now || !(/** @type {Element} */ (e.target).closest("a"))) return;
    now.scroll = $("main").scrollTop;
    now.open = open;
    keep();
  });

  // Another window, or the half hour, may take the key and the answer away while this one is open.
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.ncbi_key) ncbiKey = String(changes.ncbi_key.newValue ?? "");
    if (area !== "session" || !changes.looked || changes.looked.newValue || !now || Date.now() - now.at >= KEEP) return;
    forget();
    draw();
  });

  return {
    draw,
    go,
    /** Look up is on the screen now: ready to type, and, opened again after a link, where it was left. */
    focus() {
      $("look").focus();
      if (!now?.scroll) return;
      $("main").scrollTop = now.scroll;
      now.scroll = 0;
    },
    /** What the band wears: the colour of what was found. */
    look: () => (now?.parts.best?.items[0] ? lookOf(now.parts.best.items[0].kind) : null),
    /** The last answer, when the popup is opened again soon after: opening a link closes it. */
    async ready() {
      ncbiKey = String((await chrome.storage.local.get("ncbi_key")).ncbi_key ?? "");
      const looked = /** @type {any} */ ((await chrome.storage.session.get("looked")).looked);
      if (looked && Date.now() - looked.at < KEEP) {
        now = looked;
        $("look").value = looked.asked.q;
        open = looked.open ?? looked.parts.best?.items[0]?.id ?? "";
        // Closed before every database had answered: ask again.
        if (Object.values(looked.parts).some((/** @type {any} */ p) => p.state === "asking")) void go(looked.asked.q);
      } else if (looked) await chrome.storage.session.remove("looked");
      draw();
      return !!now;
    },
  };
}
