// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Runs inside the page the person chose to save (chrome.scripting.executeScript, only after they
// opened the Clipper or picked it from the right-click menu, under activeTab). It reads what the
// page says about itself: its metadata, its abstract, the counts it shows (views, citations, stars)
// the highlighted text, and the skills for AI agents on it (the text of a SKILL.md it shows, the
// addresses of others and the commands that install them; skills.js makes sense of them). Nothing
// else: no cookies, no form fields, no storage.
// It must stand alone (no imports, no outside variables): Chrome sends only this function's text.

/**
 * @typedef {{ name: string, role?: string, orcid?: string }} PagePerson  someone the page names as its author or subject
 * @returns {{ url: string, title: string, h1: string, heading: string, lang: string, canonical: string,
 *             selection: string, meta: Record<string, string[]>,
 *             jsonld: { types: string[], name?: string, description?: string, identifiers?: string[],
 *                       sameAs?: string[], authors?: string[], datePublished?: string, url?: string,
 *                       start?: string, end?: string, place?: string,
 *                       image?: string, publisher?: string, duration?: string, stats?: Record<string, number> }[],
 *             people: PagePerson[], abstract: string, image: string, producer: string, published: string,
 *             duration: string, counts: Record<string, string>, facts: Record<string, string>,
 *             skills: import("./skills.js").SkillPage }}
 */
export function extractPage() {
  const clip = (s, n) => {
    const t = String(s ?? "").replace(/\s+/g, " ").trim();
    return t.length > n ? t.slice(0, n) : t;
  };
  // Only the metadata the Clipper uses: scholarly (Highwire citation_*, Dublin Core, PRISM),
  // Open Graph, article dates and authors, the page's description and its picture.
  const KEEP = /^(citation_[a-z_]+|dc\.[a-z.]+|dcterms\.[a-z.]+|prism\.[a-z.]+|bepress_citation_[a-z_]+|eprints\.[a-z_]+|og:(title|description|site_name|type|url|image|image:url|image:secure_url|video:duration)|article:(published_time|modified_time|author)|profile:(first_name|last_name)|(video|music):(duration|release_date)|twitter:(title|description|image|image:src)|parsely-(author|pub-date|image-url)|author|description|keywords)$/;
  const host = location.hostname.replace(/^www\./, "");
  const text = (/** @type {Element | null | undefined} */ el) => (el?.textContent || "").replace(/\s+/g, " ").trim();
  // YouTube changes the video without loading a new page, and leaves the first one's metadata behind.
  const video = /(^|\.)youtube\.com$/.test(host) ? new URLSearchParams(location.search).get("v") : null;
  const stale = !!video && (document.querySelector('meta[itemprop="identifier"]')?.getAttribute("content") ?? video) !== video;
  /** @type {Record<string, string[]>} */
  const meta = {};
  let kept = 0;
  for (const el of Array.from(document.querySelectorAll("meta[name], meta[property]"))) {
    const key = (el.getAttribute("name") || el.getAttribute("property") || "").trim().toLowerCase();
    const content = el.getAttribute("content");
    if (!key || content == null || !KEEP.test(key) || (stale && key !== "og:site_name")) continue;
    // Google Patents names the inventors and the owner alike, and says which is which beside it.
    const list = (meta[key === "dc.contributor" && el.getAttribute("scheme") === "assignee" ? "dc.contributor.assignee" : key] ??= []);
    if (list.length >= 40 || ++kept > 400) continue;
    list.push(clip(content, key === "citation_abstract" || key.endsWith("description") ? 4000 : key.includes("image") ? 2000 : 600));
  }

  // The people a page names, each with where they work and their ORCID iD when it says so. Scholarly
  // pages list an author's institutions right after the author.
  /** @type {PagePerson[]} */
  const people = [];
  for (const el of Array.from(document.querySelectorAll('meta[name^="citation_author" i]')).slice(0, 600)) {
    const key = (el.getAttribute("name") || "").toLowerCase();
    const value = clip(el.getAttribute("content"), 300);
    const last = people[people.length - 1];
    if (key === "citation_author" && value && people.length < 60) people.push({ name: value });
    else if (last && !last.role && /^citation_author_(institution|affiliation)$/.test(key)) last.role = value;
    else if (last && key === "citation_author_orcid") last.orcid = value;
  }

  // schema.org JSON-LD: the types and a few fields, flattened out of @graph.
  const jsonld = [];
  const names = (v) =>
    (Array.isArray(v) ? v : v == null ? [] : [v])
      .map((a) => (typeof a === "string" ? a : a && typeof a === "object" ? a.name || [a.givenName, a.familyName].filter(Boolean).join(" ") : ""))
      .filter(Boolean)
      .map((s) => clip(s, 200));
  const strings = (v) =>
    (Array.isArray(v) ? v : v == null ? [] : [v])
      .map((a) => (typeof a === "string" ? a : a && typeof a === "object" ? a.value || a["@id"] || a.url || a.propertyID && a.value || "" : ""))
      .filter((s) => typeof s === "string" && s)
      .map((s) => clip(s, 300));
  const one = (v) => (Array.isArray(v) ? v[0] : v);
  /** An address, from "…", { url }, { contentUrl } or a list of them. */
  const address = (v) => {
    const a = one(v);
    const s = typeof a === "string" ? a : a && typeof a === "object" ? one(a.url) || one(a.contentUrl) || a["@id"] || "" : "";
    return typeof s === "string" ? clip(s, 2000) : "";
  };
  /** The counts schema.org has words for: how often it was watched, liked, downloaded, … */
  const tally = (node) => {
    /** @type {Record<string, number>} */
    const out = {};
    const add = (/** @type {string} */ k, /** @type {unknown} */ v) => {
      const n = Number(String(v ?? "").replace(/[,\s]/g, ""));
      if (k && Number.isFinite(n) && n > 0 && !(k in out)) out[k] = n;
    };
    const kinds = { watch: "views", view: "views", like: "likes", comment: "comments", download: "downloads", share: "shares", listen: "plays", follow: "followers", install: "downloads" };
    for (const c of [].concat(node.interactionStatistic ?? [])) {
      const t = c?.interactionType;
      const word = /(watch|view|like|comment|download|share|listen|follow|install)action/i.exec(typeof t === "string" ? t : String(t?.["@type"] ?? t?.["@id"] ?? ""))?.[1].toLowerCase();
      if (word) add(kinds[word], c.userInteractionCount);
    }
    add("comments", node.commentCount);
    add("followers", node.follows);
    return Object.keys(out).length ? out : undefined;
  };
  /** @param {any} p */
  const person = (p) => {
    const name = names(p)[0];
    if (!name || people.length >= 60) return;
    const role = [typeof p.jobTitle === "string" ? p.jobTitle : "", names(p.worksFor || p.affiliation || p.memberOf)[0] || ""].filter(Boolean).join(", ");
    const orcid = strings(p.sameAs).concat(strings(p["@id"]), strings(p.identifier), strings(p.url)).find((x) => /orcid\.org\/\d{4}-/.test(x));
    const had = people.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (had) {
      if (role && !had.role) had.role = clip(role, 300);
      if (orcid && !had.orcid) had.orcid = orcid;
    } else people.push({ name, ...(role ? { role: clip(role, 300) } : {}), ...(orcid ? { orcid } : {}) });
  };
  /** Where an event is: "Hilton, Rockville, MD", "Online", or both. */
  const where = (node) => {
    const all = [].concat(node.location ?? []).slice(0, 4).map((l) => {
      if (typeof l === "string") return l;
      if (!l || typeof l !== "object") return "";
      if (/virtuallocation/i.test(String(l["@type"] ?? ""))) return "Online";
      const a = one(l.address);
      const at = a && typeof a === "object" ? [a.addressLocality, a.addressRegion].filter((s) => typeof s === "string" && s).join(", ") : "";
      const called = typeof l.name === "string" ? l.name : "";
      return [called || (typeof a === "string" ? a : ""), at && !called.includes(at) ? at : ""].filter(Boolean).join(", ");
    });
    const mode = String(node.eventAttendanceMode ?? "");
    if (/(online|mixed)eventattendancemode/i.test(mode) && !all.some((s) => /online/i.test(s))) all.push("Online");
    return [...new Set(all.map((s) => clip(s, 120)).filter(Boolean))].join(" and ");
  };
  /** The same in parts, as the page writes them, for the form an event is shared with (lib/event.js). */
  const eventParts = (node) => {
    const word = (/** @type {any} */ v, max = 120) => {
      const x = one(v);
      return clip(typeof x === "string" ? x : x && typeof x === "object" && typeof x.name === "string" ? x.name : "", max) || undefined;
    };
    const at = [].concat(node.location ?? []).filter(Boolean);
    const virtual = (/** @type {any} */ l) => (typeof l === "string" ? /^(online|virtual|webinar|zoom|https?:)/i.test(l.trim()) : /virtuallocation/i.test(String(l["@type"] ?? "")));
    const place = at.find((l) => !virtual(l));
    const address = place && typeof place === "object" ? one(place.address) : place;
    const a = address && typeof address === "object" ? address : {};
    const mode = /(online|offline|mixed)eventattendancemode/i.exec(String(one(node.eventAttendanceMode) ?? ""))?.[1].toLowerCase();
    return {
      type: word(node["@type"], 60)?.replace(/^.*[/#:]/, ""),
      venue: place && typeof place === "object" ? word(place) : undefined,
      address: typeof address === "string" ? word(address, 300) : word(a.streetAddress, 300),
      city: word(a.addressLocality),
      region: word(a.addressRegion),
      country: word(a.addressCountry),
      mode: mode ?? (at.some(virtual) ? (place ? "mixed" : "online") : undefined),
    };
  };
  const visit = (node, depth) => {
    if (!node || typeof node !== "object" || depth > 4 || jsonld.length >= 12) return;
    if (Array.isArray(node)) {
      for (const n of node) visit(n, depth + 1);
      return;
    }
    if (node["@graph"]) visit(node["@graph"], depth + 1);
    const t = node["@type"];
    const types = (Array.isArray(t) ? t : t ? [t] : []).map((x) => String(x));
    // Nearly every page lists the parts of its site too; what the page is about comes first.
    if (types.length && !types.every((x) => /^(ImageObject|BreadcrumbList|SearchAction|ReadAction|ListItem|EntryPoint)$/.test(x))) {
      jsonld.push({
        types: types.slice(0, 5),
        name: clip(node.name || node.headline || "", 500) || undefined,
        description: clip(typeof node.description === "string" ? node.description : "", 4000) || undefined,
        identifiers: strings(node.identifier).concat(strings(node.doi)).slice(0, 10),
        sameAs: strings(node.sameAs).slice(0, 10),
        authors: names(node.author || node.creator).slice(0, 20),
        datePublished: clip(node.datePublished || node.uploadDate || node.startDate || node.dateCreated || "", 40) || undefined,
        url: clip(typeof node.url === "string" ? node.url : "", 600) || undefined,
        start: clip(typeof node.startDate === "string" ? node.startDate : "", 40) || undefined,
        end: clip(typeof node.endDate === "string" ? node.endDate : "", 40) || undefined,
        place: node.startDate ? clip(where(node), 160) || undefined : undefined,
        event: node.startDate ? eventParts(node) : undefined,
        image: address(node.thumbnailUrl) || address(node.image) || undefined,
        publisher: names(node.publisher || node.provider || node.productionCompany || node.partOfSeries)[0] || undefined,
        duration: typeof node.duration === "string" ? clip(node.duration, 40) : undefined,
        stats: tally(node),
      });
      const by = [].concat(node.author ?? [], node.creator ?? [], node.performer ?? []).slice(0, 40);
      for (const a of types.some((x) => /person$/i.test(x)) ? [node] : by) if (a && typeof a === "object" && !/organi[sz]ation|corporation/i.test(String(a["@type"] ?? ""))) person(a);
    }
    for (const k of ["mainEntity", "about", "isPartOf"]) if (node[k] && typeof node[k] === "object") visit(node[k], depth + 1);
  };
  for (const s of stale ? [] : Array.from(document.querySelectorAll('script[type="application/ld+json"]')).slice(0, 10)) {
    const json = s.textContent || "";
    if (json.length > 200_000) continue;
    try {
      visit(JSON.parse(json), 0);
    } catch {
      /* not JSON: skip it */
    }
  }

  // Some registries put their own name in every title and h1: the record's own title is here.
  let heading = "";
  if (location.hostname === "reporter.nih.gov") heading = document.querySelector("#project-basics .title")?.textContent || "";
  if (/(^|\.)grants\.gov$/.test(location.hostname)) {
    const cells = Array.from(document.querySelectorAll("td, th"));
    const n = cells.findIndex((c) => /^\s*Funding Opportunity Title:?\s*$/i.test(c.textContent || ""));
    if (n >= 0) heading = cells[n + 1]?.textContent || "";
  }
  if (/(^|\.)nsf\.gov$/.test(location.hostname)) heading = document.querySelector(".pageheadline")?.textContent || "";
  if (location.hostname === "www.accessdata.fda.gov") {
    // Drugs@FDA: "KEYTRUDA (PEMBROLIZUMAB)", from the first product listed.
    const table = Array.from(document.querySelectorAll("table")).find((t) => /^\s*Drug Name\s*$/i.test(t.querySelector("th")?.textContent || ""));
    const [name, ingredient] = Array.from(table?.querySelectorAll("td") ?? []).map((c) => (c.textContent || "").trim());
    if (name) heading = ingredient && ingredient.toLowerCase() !== name.toLowerCase() ? `${name} (${ingredient})` : name;
  }

  // The abstract as the page shows it: the description in the metadata is often cut short.
  let abstract = "";
  for (const el of Array.from(document.querySelectorAll('#abstract, #Abs1-content, #eng-abstract, .abstract-content, .abstractSection, section.abstract, div.abstract, blockquote.abstract, [data-title="Abstract"], [id^="abstract" i], [class*="abstractInFull"]')).slice(0, 12)) {
    const t = text(el).replace(/^(abstract|summary|a b s t r a c t)\b[\s:.]*/i, "");
    if (t.length > 160 && t.length < 9000) {
      abstract = clip(t, 4000);
      break;
    }
  }

  // What the page counts, from the small words it shows: "12k Accesses", "Cited by 48", "1,234 views".
  /** @type {Record<string, string>} */
  const counts = {};
  const N = "(\\d[\\d.,]*\\s?(?:[KkMmBb]\\b|million\\b)?)";
  const WORD = "(views?|accesses|downloads?|citations?|cited by|times cited|likes?|comments?|shares?|reads|plays|listens|followers|altmetric|stars?|forks?)";
  const before = new RegExp(`^${N}\\+?\\s*(?:total |article |page |full[- ]text |online )?${WORD}\\b[^\\d]{0,14}$`, "i");
  const after = new RegExp(`^(?:total |article |page |all |crossref )?${WORD}(?: score| last month| count)?\\s*[:(]?\\s*${N}\\)?(?: (?:articles?|papers?|publications?|times|documents?))?$`, "i");
  const KEY = { view: "views", access: "views", download: "downloads", citation: "citations", "cited by": "citations", "times cited": "citations", like: "likes", comment: "comments", share: "shares", read: "views", play: "plays", listen: "plays", follower: "followers", altmetric: "altmetric", star: "stars", fork: "forks" };
  const code = /(^|\.)(github|gitlab|huggingface|codeberg|bitbucket)\.(com|co|org)$/.test(host);
  const count = (/** @type {string} */ word, /** @type {string} */ n) => {
    const w = word.toLowerCase();
    const k = KEY[w] ?? KEY[w.replace(/s$/, "")] ?? KEY[w.replace(/es$/, "")];
    // "5 stars" is a rating anywhere but where code is kept.
    if (!k || k in counts || ((k === "stars" || k === "forks") && !code)) return;
    if (!/^0+([.,]0+)?$/.test(n.trim())) counts[k] = clip(n, 20);
  };
  if (document.body) {
    // Lists of other things (related, recommended) have counts of their own.
    const ASIDE = 'nav, footer, aside, script, style, noscript, template, [class*="related" i], [id*="related" i], [class*="recommend" i], [class*="similar" i], [class*="sidebar" i], [class*="carousel" i]';
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(), seen = 0; node && seen < 6000; node = walk.nextNode(), seen++) {
      const raw = node.nodeValue || "";
      if (raw.length > 60 || !/\d/.test(raw)) continue;
      let el = node.parentElement;
      for (let up = 0; el && up < 4; up++, el = el.parentElement) {
        if (el.childElementCount > 5) break;
        const t = text(el);
        if (t.length > 52) break;
        const m = before.exec(t);
        const w = m ? [m[2], m[1]] : after.exec(t)?.slice(1, 3);
        if (!w) continue;
        if (code || !el.closest(ASIDE)) count(w[0], w[1]);
        break;
      }
    }
  }

  // Sites that say it in a way of their own.
  let producer = "";
  let published = "";
  let duration = "";
  let image = "";
  /** @type {Record<string, string>} */
  const facts = {};
  if (video) {
    producer = text(document.querySelector("ytd-watch-metadata #owner ytd-channel-name a, ytd-video-owner-renderer ytd-channel-name a")) || (stale ? "" : document.querySelector('[itemprop="author"] [itemprop="name"]')?.getAttribute("content") || "");
    const info = text(document.querySelector("ytd-watch-info-text tp-yt-paper-tooltip, ytd-watch-info-text"));
    const views = /([\d.,]+\s?[KMB]?) views/i.exec(info)?.[1] || (stale ? "" : document.querySelector('meta[itemprop="interactionCount"]')?.getAttribute("content") || "");
    if (views) counts.views = views;
    const likes = /([\d.,]+\s?[KMB]?)/i.exec(document.querySelector("like-button-view-model button")?.getAttribute("aria-label") || "")?.[1];
    if (likes) counts.likes = likes;
    published = /[A-Z][a-z]{2} \d{1,2}, \d{4}/.exec(info)?.[0] || (stale ? "" : document.querySelector('meta[itemprop="datePublished"]')?.getAttribute("content") || "");
    duration = text(document.querySelector(".ytp-time-duration")) || (stale ? "" : document.querySelector('meta[itemprop="duration"]')?.getAttribute("content") || "");
    image = `https://i.ytimg.com/vi/${encodeURIComponent(video)}/hqdefault.jpg`;
  }
  if (host === "github.com") {
    const stars = document.querySelector("#repo-stars-counter-star");
    const forks = document.querySelector("#repo-network-counter");
    if (stars) counts.stars = stars.getAttribute("title") || text(stars);
    if (forks) counts.forks = forks.getAttribute("title") || text(forks);
    // A repository's own card, which GitHub leaves out of the page when someone is signed in.
    const repo = /^\/([\w.-]+\/[\w.-]+)(?:\/|$)/.exec(location.pathname)?.[1];
    if (repo && document.querySelector('meta[name="octolytics-dimension-repository_nwo"]')) image = `https://opengraph.githubassets.com/1/${repo}`;
  }
  if (host === "patents.google.com") producer = text(document.querySelector('[itemprop="assigneeCurrent"]')) || text(document.querySelector('[itemprop="assigneeOriginal"]'));
  if (host === "clinicaltrials.gov") {
    // The registry's own table: a label, and its answer right after it.
    const LABELS = { phase: /^phases?$/i, enrollment: /^enrollment( \((actual|estimated)\))?$/i, start: /^study start( \((actual|estimated)\))?$/i, sponsor: /^sponsor$/i };
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walk.nextNode(), seen = 0; node && seen < 6000; node = walk.nextNode(), seen++) {
      const t = (node.nodeValue || "").replace(/\s+/g, " ").trim();
      if (!t || t.length > 32) continue;
      for (const [k, re] of Object.entries(LABELS)) {
        if (facts[k] || !re.test(t)) continue;
        let el = node.parentElement;
        for (let up = 0; el && up < 4 && !facts[k]; up++, el = el.parentElement) {
          const next = text(el.nextElementSibling);
          if (next && next.length < 160) facts[k] = next;
        }
      }
      if (!facts.status && /^(recruiting|not yet recruiting|active, not recruiting|completed|terminated|suspended|withdrawn|enrolling by invitation|unknown status)$/i.test(t)) facts.status = t;
    }
    if (facts.sponsor) producer = facts.sponsor;
    if (facts.start) published = facts.start;
    delete facts.sponsor;
    delete facts.start;
  }

  const sel = window.getSelection ? String(window.getSelection() || "") : "";
  const skills = skillsHere();
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute("href") || "";
  return {
    url: location.href,
    title: clip(document.title, 500),
    // The first h1 with words in it (a logo is often an empty one).
    h1: clip(Array.from(document.querySelectorAll("h1")).map((e) => e.textContent || "").find((t) => t.trim()) || "", 500),
    heading: clip(heading, 500),
    lang: clip(document.documentElement.lang || "", 20),
    canonical: clip(canonical, 2000),
    selection: sel.replace(/\r\n?/g, "\n").replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 8000),
    meta,
    jsonld,
    people,
    abstract,
    image: clip(image, 2000),
    producer: clip(producer, 200),
    published: clip(published, 60),
    duration: clip(duration, 40),
    counts,
    facts,
    skills,
  };

  /**
   * The skills for AI agents on the page. A skill is a file, SKILL.md, whose first lines give its name
   * and say when to use it: the text of the one the page shows, the addresses that look like one's, the
   * examples written out in full, and the lines that install some.
   * @returns {import("./skills.js").SkillPage}
   */
  function skillsHere() {
    /** Text that begins as a SKILL.md does. */
    const isSkill = (/** @type {string} */ t) => {
      const top = /^\uFEFF?\s*---[ \t]*\n([\s\S]{1,8000}?)\n[ \t]*---[ \t]*(\n|$)/.exec(t)?.[1] ?? "";
      return /^[ \t]*name[ \t]*:/m.test(top) && /^[ \t]*description[ \t]*:/m.test(top);
    };
    const whole = (/** @type {unknown} */ t) => String(t ?? "").replace(/\r\n?/g, "\n").replace(/\u00a0/g, " ").slice(0, 100_000);
    /** Rendered instructions, back as the Markdown they came from: an agent reads its headings, lists and code. */
    const markdown = (/** @type {Element} */ root) => {
      /** @type {string[]} */
      const out = [];
      const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|BUTTON|SVG|NAV|svg)$/;
      const BLOCK = "p,h1,h2,h3,h4,h5,h6,ul,ol,pre,table,blockquote,div,section,article";
      const cells = (/** @type {Element} */ r) => Array.from(r.children).map((c) => text(c).replace(/\|/g, "\\|"));
      const walk = (/** @type {Element} */ el, /** @type {number} */ depth) => {
        for (const c of Array.from(el.children)) {
          const tag = c.tagName;
          if (SKIP.test(tag)) continue;
          if (/^H[1-6]$/.test(tag)) out.push("", `${"#".repeat(Number(tag[1]))} ${text(c)}`, "");
          else if (tag === "PRE") out.push("", "```", (c.textContent || "").replace(/^\n+|\s+$/g, ""), "```", "");
          else if (tag === "UL" || tag === "OL") {
            Array.from(c.children).forEach((li, n) => {
              const own = Array.from(li.childNodes).filter((x) => !(x instanceof Element && /^(UL|OL|PRE)$/.test(x.tagName))).map((x) => x.textContent || "").join("").replace(/\s+/g, " ").trim();
              out.push(`${"  ".repeat(depth)}${tag === "OL" ? `${n + 1}.` : "-"} ${own}`);
              if (li.querySelector("ul,ol,pre")) for (const sub of Array.from(li.children)) if (/^(UL|OL|PRE)$/.test(sub.tagName)) walk(/** @type {any} */ ({ children: [sub] }), depth + 1);
            });
            if (!depth) out.push("");
          } else if (tag === "TABLE") {
            const rows = Array.from(c.querySelectorAll("tr"));
            rows.forEach((r, n) => {
              out.push(`| ${cells(r).join(" | ")} |`);
              if (!n && rows.length > 1) out.push(`|${" --- |".repeat(r.children.length)}`);
            });
            out.push("");
          } else if (c.querySelector(BLOCK)) walk(c, depth);
          else if (text(c)) out.push(tag === "BLOCKQUOTE" ? `> ${text(c)}` : text(c), ...(/^(SPAN|A|CODE|STRONG|EM|B|I)$/.test(tag) ? [] : [""]));
        }
      };
      walk(root, 0);
      return whole(out.join("\n").replace(/\n{3,}/g, "\n\n").trim());
    };
    /** The block with the most words among those that hold rendered Markdown. @param {string} css */
    const longest = (css) => Array.from(document.querySelectorAll(css)).sort((a, b) => (b.textContent || "").length - (a.textContent || "").length)[0] ?? null;

    /** @type {import("./skills.js").SkillPage} */
    const here = { file: null, folder: null, links: [], blocks: [], commands: [], selected: "" };
    const picked = whole(sel);
    if (isSkill(picked)) here.selected = picked;
    const path = (() => {
      try {
        return decodeURIComponent(location.pathname);
      } catch {
        return location.pathname;
      }
    })();
    const isFile = /\/skill\.md$/i.test(path);

    if (host === "github.com") {
      const [, repo = "", verb = "", rest = ""] = /^\/([\w.-]+\/[\w.-]+)(?:\/(blob|tree)\/(.+?))?\/?$/.exec(path) ?? [];
      // GitHub sends what it shows as data too. Going from page to page inside it leaves the first page's behind.
      let data = null;
      try {
        data = JSON.parse(document.querySelector('script[data-target="react-app.embeddedData"]')?.textContent || "null")?.payload ?? null;
      } catch {
        data = null;
      }
      const blob = data?.codeViewBlobLayoutRoute ?? data;
      const tree = data?.codeViewTreeRoute ?? data?.codeViewRepoRoute ?? data;
      const about = data?.codeViewLayoutRoute?.repo ?? data?.repo;
      const ours = !!about && `${about.ownerLogin}/${about.name}`.toLowerCase() === repo.toLowerCase();
      const at = (/** @type {any} */ x) => String(x?.path ?? "").replace(/^\/|\/$/g, "");
      const shows = (/** @type {any} */ x) => ours && !!x?.refInfo?.name && (rest ? `${x.refInfo.name}/${at(x)}`.replace(/\/$/, "") === rest : !at(x));
      if (verb === "blob" && isFile) {
        const raw = data?.["codeViewBlobLayoutRoute.StyledBlob"]?.rawLines ?? blob?.blob?.rawLines;
        const box = /** @type {HTMLTextAreaElement | null} */ (document.querySelector("textarea#read-only-cursor-text-area"));
        const article = longest("article.markdown-body");
        if (shows(blob) && Array.isArray(raw)) here.file = { text: whole(raw.join("\n")), from: "file", path: at(blob), ref: blob.refInfo.name, commit: String(blob.refInfo.currentOid ?? "") };
        else if (box?.value) here.file = { text: whole(box.value), from: "file" };
        else if (article) {
          // Its first lines are shown as a table.
          const top = article.querySelector("table");
          const named = top && /^name$/i.test(text(top.querySelector("th")));
          const said = named ? Array.from(top.querySelectorAll("tr")).map((r) => `${text(r.children[0])}: ${JSON.stringify(text(r.children[1]))}`) : [];
          const body = markdown(article);
          here.file = { text: named ? `---\n${said.join("\n")}\n---\n\n${body.replace(/^(\|.*\n?)+/, "").trim()}` : body, from: "page" };
        }
      } else if (repo && (verb === "tree" || !verb)) {
        const table = document.querySelector('table[aria-labelledby="folders-and-files"]');
        const items = shows(tree) && Array.isArray(tree?.tree?.items) ? tree.tree.items : null;
        const names = items
          ? items.map((/** @type {any} */ i) => [String(i.name), i.contentType === "directory"])
          : table
            ? Array.from(table.querySelectorAll("a[aria-label][title]")).map((a) => [a.getAttribute("title") || "", /\(Directory\)$/.test(a.getAttribute("aria-label") || "")])
            : null;
        const ref = items ? tree.refInfo.name : rest.split("/")[0];
        if (names)
          here.folder = {
            repo,
            path: items ? at(tree) : rest.split("/").slice(1).join("/"),
            ref,
            ...(items && tree.refInfo.currentOid ? { commit: String(tree.refInfo.currentOid) } : {}),
            has: names.some(([n, dir]) => !dir && /^skill\.md$/i.test(String(n))),
            // GitHub writes a folder with one folder in it as "one/two".
            dirs: [...new Set(names.filter(([, dir]) => dir).map(([n]) => String(n).split("/")[0]))].slice(0, 400),
          };
      }
    } else if (document.body) {
      const only = document.body.children.length <= 2 ? document.body.querySelector(":scope > pre") : null;
      const plain = only && (/^text\/(plain|markdown|x-markdown)/.test(document.contentType) || isFile) ? whole(only.textContent) : "";
      if (plain && (isFile || isSkill(plain))) here.file = { text: plain, from: "file" };
      else if (isFile || (host === "skills.sh" && path.split("/").filter(Boolean).length === 3)) {
        const shown = longest(".prose, .markdown-body, .md, .blob-viewer .file-content");
        const words = shown ? markdown(shown) : "";
        if (words.length > 80) here.file = { text: words, from: "page" };
      }
    }
    // A page that is a skill's own: the rest of it is about that skill, or the site's.
    if (here.file) return here;

    const code = host === "github.com" ? ".markdown-body " : "";
    const seen = new Set();
    /** The address, when it may be a skill's. @param {Element} a */
    const toSkill = (a) => {
      const href = /** @type {HTMLAnchorElement} */ (a).href;
      return typeof href === "string" && /\/skill\.md([?#]|$)|\/(tree|blob)\/.*skills\/|^https?:\/\/(www\.)?skills\.sh\/[^/]+\/[^/]+\/[^/?#]+/i.test(href) ? href.replace(/[?#].*$/, "") : "";
    };
    for (const a of Array.from(document.querySelectorAll(`${code}a[href]`)).slice(0, 5000)) {
      const bare = toSkill(a);
      if (!bare || seen.has(bare) || seen.size >= 400) continue;
      seen.add(bare);
      // What its row, line or paragraph says of it, unless that is about several.
      const row = a.closest("li, tr, p, dd, article") ?? a;
      const alone = Array.from(row.querySelectorAll("a[href]")).every((b) => [bare, ""].includes(toSkill(b)));
      const beside = alone ? text(row) : text(a);
      here.links?.push({ href: clip(bare, 600), words: clip(beside.length > 700 ? text(a) : beside, 700) });
    }
    for (const el of Array.from(document.querySelectorAll(`${code}pre, ${code}code`)).slice(0, 2000)) {
      if (el.tagName === "CODE" && el.closest("pre")) continue;
      const words = whole(el.textContent);
      if (el.tagName === "PRE" && isSkill(words) && (here.blocks?.length ?? 0) < 20) here.blocks?.push(words);
      else if (/\b(skills|add-skill|gh skill)\b/.test(words))
        for (const line of words.replace(/\\\n\s*/g, " ").split("\n"))
          if (/(^|\s)(skills|add-skill)(@[\w.-]+)?\s+\S|\bgh\s+skill\s+install\s/.test(line) && (here.commands?.length ?? 0) < 60) here.commands?.push(clip(line, 600));
    }
    return here;
  }
}

/**
 * What the page calls the link the person chose. The browser gives a link's address and not its
 * words, so this finds the links to that address and takes the best name among them: a video's
 * picture, its title and its teaser are often three links to one place. Runs in the page, like
 * extractPage, and must stand alone too. It reads those links and nothing else.
 * @param {string} href the link's address, as the browser gives it
 * @returns {string} "" when no link there has a name ("12:34", "Read more" and "[3]" aren't names)
 */
export function linkWords(href) {
  const HEADING = "h1,h2,h3,h4,h5,h6,[role=heading]";
  // What a link says of itself, not of the page it opens: "Read more", "12:34 Now playing", "PDF".
  const VAGUE = new Set(
    "a abstract an article click comment comments continue details download external for full go hd here hour hours html in it learn link listen live minute minutes more new now of on open opens page pdf play playing read reading save second seconds see share site story tab tap text the this to view visit watch website window".split(" "),
  );
  const line = (/** @type {unknown} */ s) => String(s ?? "").replace(/\s+/g, " ").trim();
  /** Words that name something, or "". */
  const name = (/** @type {unknown} */ s) => {
    const t = line(s);
    const words = t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    return words.some((w) => /\p{L}.*\p{L}/u.test(w) && !VAGUE.has(w)) ? t.slice(0, 300) : "";
  };
  /** The words on screen. When the link is a whole card, the first line that reads like a title. */
  const shown = (/** @type {Element} */ el) => {
    const all = /** @type {HTMLElement} */ (el).innerText ?? el.textContent ?? "";
    if (line(all).length <= 120) return name(all);
    const lines = all.split(/\n+/).map(name).filter(Boolean);
    return lines.find((l) => l.split(" ").length > 2) ?? lines[0] ?? "";
  };
  /** The same place: this address, or for YouTube the same video (each link to it adds its own extras). */
  const place = (/** @type {string} */ a) => {
    try {
      const u = new URL(a, document.baseURI);
      const video = /(^|\.)youtube\.com$/.test(u.hostname) && u.pathname === "/watch" ? u.searchParams.get("v") : null;
      return video ? `youtube:${video}` : u.href;
    } catch {
      return "";
    }
  };
  const target = place(href);
  const links = Array.from(document.querySelectorAll("a[href], area[href]")).filter((a) => place(a.getAttribute("href") ?? "") === target);
  // A heading first, then the link's own words, then what it says to a screen reader, then its picture's.
  const ways = [
    (/** @type {Element} */ a) => name(/** @type {HTMLElement | null} */ (a.querySelector(HEADING))?.innerText) || (a.closest(HEADING) ? shown(a) : ""),
    shown,
    (/** @type {Element} */ a) => name(a.getAttribute("title")) || name(a.getAttribute("aria-label")) || name(a.getAttribute("alt")),
    (/** @type {Element} */ a) => Array.from(a.querySelectorAll("img[alt]")).map((i) => name(i.getAttribute("alt"))).find(Boolean) ?? "",
  ];
  for (const way of ways) for (const a of links) {
    const found = way(a);
    if (found) return found;
  }
  return "";
}

/**
 * The note shown in the page after a quick save (right-click menu or keyboard shortcut): what was
 * saved and where, with Undo and Open. Shadow DOM, so the page's styles neither change it nor see
 * it. It leaves by itself, and waits while the pointer or the focus is on it. Like extractPage, it
 * must stand alone: its words, colour and icon come in `n`.
 * @param {{ title: string, text: string, hint: string, ok: boolean, solid: string, paths: string[], undo: { id: string, evidence: string | null } | null, open: { label: string, folder?: string } | null }} n
 */
export function showToast(n) {
  const id = "clipper-toast";
  document.getElementById(id)?.remove();
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const host = document.createElement("div");
  host.id = id;
  host.style.cssText = "all:initial;position:fixed;z-index:2147483647;right:20px;top:20px;";
  const root = host.attachShadow({ mode: "closed" });
  /** @param {string} tag @param {string} css @param {(Node | string)[]} [kids] */
  const h = (tag, css, kids = []) => {
    const el = document.createElement(tag);
    el.style.cssText = css;
    el.append(...kids);
    return el;
  };
  const svg = (/** @type {string[]} */ paths, /** @type {number} */ size) => {
    const ns = "http://www.w3.org/2000/svg";
    const s = document.createElementNS(ns, "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", width: size, height: size, fill: "none", stroke: "currentColor", "stroke-width": 1.8, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" })) s.setAttribute(k, String(v));
    for (const d of paths) {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      s.append(p);
    }
    return s;
  };
  const ink = dark ? "#eceef0" : "#191c1e";
  const muted = dark ? "#a5abb1" : "#5c6166";
  const line = dark ? "#2f3439" : "#e7e4dc";
  const cut = "white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
  const tile = h("div", `position:relative;flex:none;width:42px;height:42px;border-radius:12px;background:${n.solid};color:#fff;display:grid;place-items:center`, [svg(n.paths, 24)]);
  if (n.ok) tile.append(h("div", `position:absolute;right:-5px;bottom:-5px;width:18px;height:18px;border-radius:50%;background:#1f8a4c;color:#fff;display:grid;place-items:center;border:2px solid ${dark ? "#1e2225" : "#fff"}`, [svg(["m6 12.5 4 4 8-9"], 12)]));
  const title = h("div", `font-weight:650;font-size:14px;line-height:1.35;color:${ink}`, [n.title]);
  const text = h("div", `font-size:12.5px;line-height:1.4;color:${muted};${cut}`, [n.text]);
  const words = h("div", "flex:1;min-width:0;display:grid;gap:1px", [title, text]);
  if (n.hint) words.append(h("div", `font-size:12px;line-height:1.4;color:${muted}`, [n.hint]));
  const box = h("div", `box-sizing:border-box;width:348px;max-width:calc(100vw - 40px);font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:${dark ? "#1e2225" : "#fff"};border:1px solid ${line};border-radius:18px;box-shadow:0 12px 40px rgba(0,0,0,.22),0 2px 6px rgba(0,0,0,.08);overflow:hidden`, [
    h("div", "display:flex;gap:13px;align-items:center;padding:13px 14px", [tile, words]),
  ]);
  box.setAttribute("role", "status");

  let timer = 0;
  const leave = () => {
    if (still || !box.animate) return void host.remove();
    box.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-10px)" }], { duration: 180, easing: "ease-in", fill: "forwards" }).onfinish = () => host.remove();
  };
  const wait = (/** @type {number} */ ms) => {
    clearTimeout(timer);
    timer = window.setTimeout(leave, ms);
  };
  /** @param {string} label @param {(b: HTMLButtonElement) => void} go */
  const button = (label, go) => {
    const b = /** @type {HTMLButtonElement} */ (h("button", `all:unset;box-sizing:border-box;flex:1;text-align:center;cursor:pointer;padding:10px 0;font:600 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;color:${ink}`, [label]));
    const lit = (/** @type {boolean} */ on) => void (b.style.background = on ? (dark ? "#2a3034" : "#f4f2ec") : "transparent");
    b.addEventListener("pointerenter", () => lit(true));
    b.addEventListener("pointerleave", () => lit(false));
    b.addEventListener("focus", () => lit(true));
    b.addEventListener("blur", () => lit(false));
    // Only a real press counts, never one the page's own scripts make up.
    b.addEventListener("click", (e) => e.isTrusted && go(b));
    return b;
  };
  const acts = [];
  if (n.undo)
    acts.push(
      button("Undo", async (b) => {
        b.style.pointerEvents = "none";
        const r = await chrome.runtime.sendMessage({ type: "undo", id: n.undo?.id, evidence: n.undo?.evidence, title: n.text }).catch(() => null);
        title.textContent = r?.ok ? "Taken back" : "That didn't work";
        text.textContent = r?.ok ? "Nothing was saved." : "Open the Clipper and try again.";
        b.parentElement?.remove();
        wait(1800);
      }),
    );
  if (n.open)
    acts.push(
      button(n.open.label, () => {
        void chrome.runtime.sendMessage({ type: "openLibrary", folder: n.open?.folder }).catch(() => null);
        leave();
      }),
    );
  if (acts.length) {
    const row = h("div", `display:flex;border-top:1px solid ${line}`, acts);
    if (acts[1]) acts[1].style.borderLeft = `1px solid ${line}`;
    box.append(row);
  }
  box.addEventListener("pointerenter", () => clearTimeout(timer));
  box.addEventListener("pointerleave", () => wait(2500));
  box.addEventListener("focusin", () => clearTimeout(timer));
  box.addEventListener("focusout", () => wait(2500));
  root.append(box);
  document.documentElement.append(host);
  if (!still && box.animate) box.animate([{ opacity: 0, transform: "translateY(-14px) scale(.97)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.9,.3,1.2)" });
  wait(n.ok ? 5000 : 6000);
}
