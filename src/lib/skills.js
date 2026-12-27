// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Skills for AI agents: a folder with a SKILL.md, which names the skill, says when to use it and holds
// its instructions (the open format of agentskills.io). This finds them on any page: the skill's own
// page, a list of skills, or a tool's or workflow's page that links to its skills, shows one, or gives
// the command that installs them. It works from what extract.js read and from addresses alone: the
// Clipper never opens another page to look.
//
// A skill is named "owner/repo@name", as the installers write it, so the same skill found on two
// pages is one item in the library.

/**
 * What extract.js read about skills on a page.
 * @typedef {object} SkillPage
 * @property {{ text: string, from: "file" | "page", path?: string, ref?: string, commit?: string } | null} [file]  the SKILL.md the page shows
 * @property {{ repo: string, path: string, ref: string, commit?: string, has: boolean, dirs: string[] } | null} [folder]  the repository folder it lists; has: with a SKILL.md in it
 * @property {{ href: string, words: string }[]} [links]     addresses that may be a skill's, with the words beside each
 * @property {string[]} [blocks]     examples on the page that are whole skills
 * @property {string[]} [commands]   lines that install skills
 * @property {string} [selected]     the highlighted text, when it is a skill, with its lines kept
 */

/**
 * @typedef {object} Skill
 * @property {string} id            what names it: "owner/repo@name"
 * @property {string} name
 * @property {string} description
 * @property {string} url           its page, or the repository's when only a command names it
 * @property {string} repo          "owner/repo", "" when it isn't in a repository
 * @property {string} path          its folder in the repository, "" when not known
 * @property {string} ref           the branch or tag
 * @property {string} [commit]
 * @property {string} [license]
 * @property {string} [compatibility]
 * @property {string} [version]
 * @property {string} [author]
 * @property {string} [allowed_tools]
 * @property {string} [text]        its instructions, when the page shows them
 * @property {"file" | "page" | "selection"} [text_from]  the file itself, or the words as the page or the person's selection has them
 * @property {boolean} [cut]        only the first part of the instructions fits in the library
 * @property {number} [lines]       how many lines the instructions have in all
 * @property {boolean} [pack]       every skill in a repository, as one item
 */

const oneLine = (/** @type {unknown} */ s) => String(s ?? "").replace(/\s+/g, " ").trim();
const decoded = (/** @type {string} */ s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** The skill's own file. */
const SKILL_FILE = /^skill\.md$/i;
/** Folders the tools look for skills in ("skills", ".claude", ".curated"): they don't say which skill it is. */
const STANDARD = /^(skills|\.[\w-]+)$/i;
/** What sits beside skills, or inside one, without being one. */
const NOT_A_SKILL = /^(\..*|_.*|scripts?|references?|assets?|resources?|docs?|documentation|examples?|templates?|skill-template|template-skill|tests?|evals?|images?|img|media|src|lib|bin|tools?|shared|common|node_modules)$/i;
/** Names that a page's instructions use for "yours". */
const PLACEHOLDER = /^(my|your|the|an?|example|sample|demo|new|test)?[-_ ]?(skill|agent-skill)([-_ ]?(name|here|id|\d+|a|b|one|two|example|template))?$|[<>{}[\]*…]|^(owner|user|username|org|organization|repo|name)$/i;

/**
 * A skill's place in a repository.
 * @param {{ host?: string, repo: string, dir: string, ref?: string, url: string }} p  dir: its folder's path, "" for the repository itself
 * @returns {Skill}
 */
function placed({ host = "github.com", repo, dir, ref = "", url }) {
  const parts = dir.split("/").filter(Boolean);
  const name = parts.pop() ?? repo.split("/").pop() ?? repo;
  // "plugins/x/skills/start" and "plugins/y/skills/start" are two skills.
  const inside = parts.filter((p) => !STANDARD.test(p));
  const id = `${host === "github.com" ? "" : `${host}/`}${[repo, ...inside].join("/")}@${name}`.toLowerCase().replace(/\s+/g, "-");
  return { id: id.slice(-280), name, description: "", url, repo: host === "github.com" ? repo : `${host}/${repo}`, path: dir, ref };
}

/** @param {string} id @param {string} name @param {string} url @returns {Skill} */
const elsewhere = (id, name, url) => ({ id: id.toLowerCase().replace(/\s+/g, "-").slice(-280), name, description: "", url, repo: "", path: "", ref: "" });

/** skills.sh's own pages, which aren't an owner's. */
const DIRECTORY_PAGES = /^(docs|api|agents?|trending|hot|official|audits?|topics?|blog|about|search|picks|site|b|login|new)$/i;

/**
 * The skill an address is of, from the address alone; null when it isn't one's.
 * @param {string} href @returns {Skill | null}
 */
export function skillAt(href) {
  let u;
  try {
    u = new URL(href);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean).map(decoded);
  const url = u.origin + u.pathname;
  if (host === "skills.sh") {
    const [owner, repo, name] = parts;
    return parts.length === 3 && !DIRECTORY_PAGES.test(owner) ? { ...placed({ repo: `${owner}/${repo}`, dir: `skills/${name}`, url }), path: "" } : null;
  }
  const code = inRepository(host, parts);
  if (code) {
    const { repo, verb, rest } = code;
    const path = rest.slice(1);
    const last = path[path.length - 1] ?? "";
    if (SKILL_FILE.test(last)) return placed({ host: code.host, repo, dir: path.slice(0, -1).join("/"), ref: rest[0], url });
    // A folder right inside one that tools look for skills in: "skills/pdf", ".claude/skills/pdf", "skills/.curated/pdf".
    const at = path.length - 2;
    const inSkills = /^skills$/i.test(path[at] ?? "") || (/^\./.test(path[at] ?? "") && /^skills$/i.test(path[at - 1] ?? ""));
    return inSkills && (verb === "tree" || (verb === "blob" && !last.includes("."))) && !NOT_A_SKILL.test(last) ? placed({ host: code.host, repo, dir: path.join("/"), ref: rest[0], url: url.replace("/blob/", "/tree/") }) : null;
  }
  // A site's own skills: "/.well-known/agent-skills/<name>/SKILL.md", and "/skill.md" for the whole site.
  if (!SKILL_FILE.test(parts[parts.length - 1] ?? "")) return null;
  const dir = parts.slice(0, -1);
  if (!dir.length) return elsewhere(`${host}/skill.md`, host, url);
  const known = /^\.well-known$/i.test(dir[0]) && /^(agent-)?skills$/i.test(dir[1] ?? "") && dir.length === 3;
  const name = dir[dir.length - 1];
  return elsewhere(known ? `${host}@${name}` : `${[host, ...dir.slice(0, -1)].join("/")}@${name}`, name, url);
}

/**
 * Where an address points inside a code host: the repository, and what follows "blob" or "tree".
 * @param {string} host @param {string[]} parts
 * @returns {{ host: string, repo: string, verb: "blob" | "tree", rest: string[] } | null}  rest: the branch, then the path
 */
function inRepository(host, parts) {
  const of = (/** @type {string} */ on, /** @type {string[]} */ repo, /** @type {string} */ verb, /** @type {string[]} */ rest) => {
    if (rest[0] === "refs" && /^(heads|tags)$/.test(rest[1] ?? "")) rest = rest.slice(2);
    return rest.length ? { host: on, repo: repo.join("/"), verb: /** @type {"blob" | "tree"} */ (verb === "tree" ? "tree" : "blob"), rest } : null;
  };
  if (host === "github.com") return /^(blob|raw|tree|edit|blame)$/.test(parts[2] ?? "") ? of(host, parts.slice(0, 2), parts[2], parts.slice(3)) : null;
  if (host === "raw.githubusercontent.com") return parts.length > 3 ? of("github.com", parts.slice(0, 2), "blob", parts.slice(2)) : null;
  // GitLab, on its own site or a university's: "/group/project/-/blob/main/…".
  const dash = parts.indexOf("-");
  if (dash > 1 && /^(blob|raw|tree)$/.test(parts[dash + 1] ?? "")) return of(host, parts.slice(0, dash), parts[dash + 1], parts.slice(dash + 2));
  if (host === "huggingface.co") {
    const n = /^(spaces|datasets)$/.test(parts[0] ?? "") ? 3 : 2;
    return /^(blob|raw|resolve|tree)$/.test(parts[n] ?? "") ? of(host, parts.slice(0, n), parts[n], parts.slice(n + 1)) : null;
  }
  if (host === "bitbucket.org") return /^(src|raw)$/.test(parts[2] ?? "") ? of(host, parts.slice(0, 2), "tree", parts.slice(3)) : null;
  return null;
}

/** What a skill's first lines say about it, and where its instructions begin. @typedef {{ name: string, description: string, license: string, compatibility: string, version: string, author: string, allowed_tools: string, body: string }} FrontMatter */

/**
 * The lines between the "---" marks at the top of a SKILL.md. They're YAML; this reads the part of it
 * that skills use (plain and quoted text, ">" and "|" blocks, lists, and one level of `metadata`).
 * @param {string} text @returns {FrontMatter | null}
 */
export function frontMatter(text) {
  const lines = String(text ?? "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/^\s*\n/, "").split("\n");
  if (!/^\s*---\s*$/.test(lines[0] ?? "")) return null;
  const end = lines.findIndex((l, i) => i > 0 && /^\s*(---|\.\.\.)\s*$/.test(l));
  if (end < 0 || end > 400) return null;
  const pad = /^\s*/.exec(lines[0])?.[0].length ?? 0;
  const said = keyed(lines.slice(1, end).map((l) => (l.slice(0, pad).trim() ? l : l.slice(pad))));
  const meta = keyed(said.metadata?.nested ?? []);
  const of = (/** @type {string[]} */ ...keys) => keys.map((k) => said[k]?.value || meta[k]?.value || "").find(Boolean) ?? "";
  return {
    name: of("name"),
    description: of("description"),
    license: of("license"),
    compatibility: of("compatibility"),
    version: of("version"),
    author: of("author", "authors"),
    allowed_tools: of("allowed-tools", "allowed_tools"),
    body: lines.slice(end + 1).join("\n").trim(),
  };
}

/** "key: value" lines, each value as one line of text, with the lines nested under it. @param {string[]} lines */
function keyed(lines) {
  /** @type {Record<string, { value: string, nested: string[] }>} */
  const out = {};
  const depth = (/** @type {string} */ l) => /^\s*/.exec(l)?.[0].length ?? 0;
  const base = Math.min(...lines.filter((l) => l.trim() && !l.trim().startsWith("#")).map(depth), 99);
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*([A-Za-z][\w-]*)\s*:(?:\s+(.*)|\s*)$/.exec(lines[i]);
    if (!m || depth(lines[i]) !== base) continue;
    const nested = [];
    // What's indented under it belongs to it; so do a list's items, which may not be indented.
    while (i + 1 < lines.length && (!lines[i + 1].trim() || depth(lines[i + 1]) > base || /^\s*- /.test(lines[i + 1]))) nested.push(lines[++i]);
    const first = (m[2] ?? "").trim();
    out[m[1].toLowerCase()] ??= { value: valueOf(first, nested), nested };
  }
  return out;
}

/** @param {string} first @param {string[]} nested */
function valueOf(first, nested) {
  if (/^[>|][-+\d]*(\s+#.*)?$/.test(first)) return oneLine(nested.join("\n"));
  const all = oneLine([first, ...(first ? nested : [])].join("\n"));
  const quoted = /^"((?:[^"\\]|\\.)*)"/.exec(all);
  if (quoted) return oneLine(quoted[1].replace(/\\n/g, " ").replace(/\\(.)/g, "$1"));
  const single = /^'((?:[^']|'')*)'/.exec(all);
  if (single) return oneLine(single[1].replace(/''/g, "'"));
  if (/^\[.*\]$/.test(all)) return all.slice(1, -1).split(",").map((s) => oneLine(s).replace(/^["']|["']$/g, "")).filter(Boolean).join(", ");
  if (!first) return nested.filter((l) => /^\s*- /.test(l)).map((l) => oneLine(l.replace(/^\s*- /, "")).replace(/^["']|["']$/g, "")).join(", ");
  return oneLine(all.replace(/\s#.*$/, ""));
}

/** A skill's name as the format has it: lower-case words with hyphens. @param {string} s */
const isName = (s) => /^[a-z0-9][a-z0-9-]{0,63}$/.test(s) && !PLACEHOLDER.test(s);

/**
 * The skills a line installs: "npx skills add owner/repo --skill pdf docx", "gh skill install
 * owner/repo pdf". Without a name it installs all of a repository's ("pack").
 * @param {string} line @returns {Skill[]}
 */
export function commandSkills(line) {
  const words = oneLine(line).replace(/^[$>#]\s*/, "").split(" ").map((w) => w.replace(/^["'`]+|["'`,;]+$/g, ""));
  const at = words.findIndex((w, i) => (/^(skills|add-skill)(@[\w.-]+)?$/.test(w) && i > 0) || (w === "skill" && words[i - 1] === "gh"));
  if (at < 0) return [];
  let i = at + 1;
  if (/^(add|install|i|a)$/.test(words[i] ?? "")) i++;
  else if (!words[at].startsWith("add-skill")) return [];
  /** @type {string[]} */
  const names = [];
  /** @type {string[]} */
  const plain = [];
  let flag = "";
  for (; i < words.length; i++) {
    const w = words[i];
    if (/^(&&|\|\||\||;|#)$/.test(w)) break;
    const eq = /^(--skill|-s)=(.+)$/.exec(w);
    if (eq) names.push(...eq[2].split(","));
    else if (w.startsWith("-")) flag = /^(--skill|-s)$/.test(w) ? "skill" : /^(--agent|-a|--scope|--pin|--dir)$/.test(w) ? "other" : "";
    else if (flag === "skill") names.push(w);
    else if (flag === "other" && plain.length) continue;
    else plain.push(w);
  }
  const from = sourceOf(plain[0] ?? "");
  if (!from) return [];
  if (from.skill) return [from.skill];
  // GitHub's own installer takes the name after the repository.
  if (words[at] === "skill" && plain[1]) names.push(plain[1].replace(/@.*$/, ""));
  if (from.name) names.push(from.name);
  const named = [...new Set(names)].filter((n) => n && n !== "*" && !PLACEHOLDER.test(n));
  if (names.length && !named.length && !names.includes("*")) return [];
  if (!named.length) return [packOf(from.repo)];
  return named.map((n) => ({ ...placed({ repo: from.repo, dir: `skills/${n}`, url: `https://github.com/${from.repo}` }), path: "" }));
}

/** What an installer is pointed at: "owner/repo", "owner/repo@name" or an address. @param {string} s */
function sourceOf(s) {
  const x = /^(?:https?:\/\/github\.com\/|github:|git@github\.com:)?([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:@([\w.-]+))?\/?$/i.exec(s);
  if (x && !PLACEHOLDER.test(x[1]) && !PLACEHOLDER.test(x[2]) && !/^\.+$/.test(x[1]) && !/^(your|my)[-_]/i.test(x[1])) return { repo: `${x[1]}/${x[2]}`, name: x[3] ?? "", skill: null };
  const skill = /^https?:\/\//i.test(s) ? skillAt(s) : null;
  return skill ? { repo: "", name: "", skill } : null;
}

/** Every skill in a repository, as one item. @param {string} repo @returns {Skill} */
const packOf = (repo) => ({ id: repo.toLowerCase(), name: `All skills in ${repo}`, description: "", url: `https://github.com/${repo}`, repo, path: "", ref: "", pack: true });

/** A skill with what its own first lines say about it. @param {Skill} skill @param {string} text @param {Skill["text_from"]} from @returns {Skill} */
function told(skill, text, from) {
  const said = frontMatter(text);
  const { body: _b, name = "", description = "", ...rest } = said ?? {};
  return {
    ...skill,
    name: name.slice(0, 100) || skill.name,
    description: description || skill.description,
    ...Object.fromEntries(Object.entries(rest).filter(([, v]) => v).map(([k, v]) => [k, v.slice(0, 500)])),
    text,
    text_from: from,
    lines: text.split("\n").length,
  };
}

/** The words beside a link that say what the skill does: a sentence, not a rank, a count or the name again. @param {string} words @param {string} name */
function about(words, name) {
  let t = oneLine(words);
  const at = t.toLowerCase().indexOf(name.toLowerCase());
  if (at >= 0 && at < 40) t = t.slice(at + name.length);
  t = t.replace(/^[\s:|·•,.)\]–—-]+/, "").replace(/\s*(\(link\)|\[link\]|SKILL\.md)\s*$/i, "").trim();
  return (t.match(/\p{L}{2,}/gu) ?? []).length >= 3 ? t.slice(0, 300) : "";
}

const slug = (/** @type {string} */ s) => oneLine(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const MOST = 200;

/**
 * The skills on a page.
 * @param {SkillPage} page
 * @param {string} href       the page's address
 * @param {{ heading?: string, key?: string }} [more]  heading: the page's h1; key: its address without what doesn't change it
 * @returns {{ self: Skill | null, list: Skill[], listing: boolean, not: boolean }}
 *   self: the skill the page itself is; list: skills on it, for the person to pick from; listing: the
 *   page is a list of skills; not: its address looks like a skill's and it isn't one
 */
export function skillsOn(page, href, { heading = "", key = href } = {}) {
  const found = { self: /** @type {Skill | null} */ (null), list: /** @type {Skill[]} */ ([]), listing: false, not: false };
  const at = skillAt(href);
  const { file = null, folder = null } = page;
  const inFolder = (/** @type {string} */ dir) => placed({ repo: folder?.repo ?? "", dir, ref: folder?.ref, url: folder ? `https://github.com/${folder.repo}/tree/${folder.ref}/${dir.split("/").map(encodeURIComponent).join("/")}` : href });
  const more = { ...(file?.commit || folder?.commit ? { commit: file?.commit || folder?.commit } : {}) };

  // The page is a skill: its file, or its folder.
  if (file) {
    const said = frontMatter(file.text);
    if (at || (said?.name && said.description && said.body)) {
      const own = at ?? elsewhere(`${key}@${said?.name}`, said?.name ?? "", href);
      found.self = { ...told(own, file.text, file.from), ...(file.path && at?.repo ? { path: file.path.replace(/\/?[^/]*$/, "") } : {}), ...(file.ref && at?.repo ? { ref: file.ref } : {}), ...more };
      return found;
    }
  }
  const root = folder?.path === "";
  if (folder && !root && folder.has) {
    found.self = { ...(at ?? inFolder(folder.path)), path: folder.path, ref: folder.ref, ...more };
    return found;
  }
  if (at && !folder) {
    found.self = { ...at, ...more };
    return found;
  }
  found.not = !!at;

  const list = found.list;
  const add = (/** @type {Skill} */ s) => {
    if (list.length >= MOST || PLACEHOLDER.test(s.name) || list.some((h) => h.id === s.id || (!s.path && !!s.repo && h.repo.toLowerCase() === s.repo.toLowerCase() && h.name.toLowerCase() === s.name.toLowerCase()))) return;
    list.push(s);
  };
  if (folder?.has) add({ ...inFolder(""), url: `https://github.com/${folder.repo}`, ...more });
  // A folder of skills: each folder in it is one ("skills/", or a group of them inside it).
  if (folder && !root && folder.path.split("/").some((p) => /^([\w-]*-)?skills$/i.test(p))) {
    for (const d of folder.dirs) if (!NOT_A_SKILL.test(d)) add({ ...inFolder(`${folder.path}/${d}`), ...more });
    found.listing = list.length > 0;
  }
  for (const l of page.links ?? []) {
    const s = skillAt(l.href);
    if (s) add({ ...s, description: about(l.words, s.name) });
  }
  for (const text of page.blocks ?? []) {
    const said = frontMatter(text);
    if (said && isName(said.name) && said.description && said.body.length >= 40) add({ ...told(elsewhere(`${key}@${said.name}`, said.name, href), text, "page") });
  }
  const named = (page.commands ?? []).flatMap(commandSkills);
  for (const s of named) if (!s.pack) add(s);
  // All of a repository's skills at once: on its own page, and where a page doesn't name them one by one.
  if (root && folder.dirs.some((d) => /^([\w-]*-)?skills$/i.test(d))) add(packOf(folder.repo));
  for (const p of named) if (p.pack && !list.some((s) => s.repo.toLowerCase() === p.repo.toLowerCase())) add(p);

  const host = hostOf(href);
  if (host === "skills.sh" && list.some((s) => !s.pack)) found.listing = true;
  // A directory's page about one skill, which links to where it's kept.
  else if (host !== "github.com" && heading) {
    const same = list.filter((s) => !s.pack && slug(s.name) === slug(heading));
    if (same.length === 1) Object.assign(found, { self: same[0], list: [] });
  }
  return found;
}

/** The highlighted text, when it is a whole skill. @param {string} text @param {string} href @param {string} key @returns {Skill | null} */
export function skillIn(text, href, key) {
  const said = text ? frontMatter(text) : null;
  return said?.name && said.description && said.body ? told(elsewhere(`${key}@${said.name}`, said.name, href), text, "selection") : null;
}

const hostOf = (/** @type {string} */ href) => {
  try {
    return new URL(href).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};

/** Room for a skill's instructions with an item: an item's details are 16 KB at most, in all (LIMITS in types.js). */
const TEXT_ROOM = 12_000;
const bytes = (/** @type {string} */ s) => new TextEncoder().encode(JSON.stringify(s)).length;

/**
 * The first lines of a text that fit in `room` bytes, whole lines where it can.
 * @param {string} text @param {number} room
 */
export function firstLines(text, room) {
  if (bytes(text) <= room) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (bytes(text.slice(0, mid)) <= room) lo = mid;
    else hi = mid - 1;
  }
  const cut = text.slice(0, lo).replace(/[\uD800-\uDBFF]$/, "");
  const line = cut.lastIndexOf("\n");
  return line > cut.length * 0.5 ? cut.slice(0, line) : cut;
}

/** A skill as it's kept with its item. @param {Skill} s @param {number} [room] @returns {Record<string, unknown>} */
export function skillData(s, room = TEXT_ROOM) {
  const text = s.text ? firstLines(s.text, room) : "";
  const cut = !!s.cut || (!!s.text && text.length < s.text.length);
  return {
    name: oneLine(s.name).slice(0, 120),
    ...Object.fromEntries(/** @type {const} */ (["license", "compatibility", "version", "author", "allowed_tools", "repo", "path", "ref", "commit"]).flatMap((k) => (s[k] ? [[k, String(s[k]).slice(0, 500)]] : []))),
    ...(s.pack ? { pack: true } : {}),
    ...(text ? { text, text_from: s.text_from ?? "page", lines: s.lines ?? text.split("\n").length, ...(cut ? { cut: true } : {}) } : {}),
  };
}

/** Whether all of its instructions fit with the item. @param {Skill} s */
export const fits = (s) => !s.text || bytes(s.text) <= TEXT_ROOM;

/**
 * The capture for one skill found on a page: the skill, not the page.
 * @param {import("./capture.js").Suggestion} s the page  @param {Skill} skill
 */
export function asSkill(s, skill) {
  const github = /^[\w.-]+\/[\w.-]+$/.test(skill.repo) ? skill.repo : "";
  const here = skill.url === s.url;
  return {
    ...s,
    kind: "skill",
    mode: /** @type {"page"} */ ("page"),
    title: skill.name,
    summary: skill.description || null,
    url: skill.url,
    pageUrl: s.pageUrl || s.url,
    site: hostOf(skill.url),
    ids: /** @type {import("./detect.js").Ids} */ ({ agent_skill: skill.id, ...(github ? { github: github.toLowerCase() } : {}) }),
    authors: skill.author ? [skill.author] : [],
    journal: null,
    published: null,
    producer: skill.repo || (here ? null : s.site) || null,
    media: null,
    cover: null,
    stats: {},
    facts: /** @type {Record<string, string>} */ ({ ...(skill.version ? { version: skill.version.slice(0, 40) } : {}), ...(skill.license ? { license: skill.license.slice(0, 80) } : {}) }),
    seconds: null,
    quote: "",
    linkText: "",
    people: [],
    skill,
    skills: [],
  };
}
