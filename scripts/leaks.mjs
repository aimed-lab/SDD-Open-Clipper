// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// Everything pushed here is public at once, and stays in the history. This looks for what must never be in it:
//   node scripts/leaks.mjs                 the files as they are now
//   node scripts/leaks.mjs <from>..<to>    every file and message of those commits, also what a later one took out
// The hook in .githooks runs it before a push, and GitHub runs it on every pull request.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** The sites of the network that the Clipper links to. Any other one of its addresses isn't for here. */
const SITES = ["www", "public", "clipper"];

/** @type {[what: string, pattern: RegExp][]} */
const NEVER = [
  ["a private key or certificate", /-----BEGIN|\bMII[A-Za-z0-9+/]{40,}/],
  ["a key to some service", /\bAKIA[A-Z0-9]{16}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bgithub_pat_\w{20,}|\bAIza[\w-]{30,}|\bsk-[\w-]{20,}|\bxox[abprs]-[\w-]{10,}/],
  ["a sign-in token", /\beyJ[\w-]{20,}\.[\w-]{10,}/],
  ["sign-in code", /launchWebAuthFlow\(|chromiumapp\.org/],
  ["a link to a private session", /claude\.ai\/(?:code|project|chat|artifact)\//],
  ["a site that isn't for here", new RegExp(`https?://(?!(?:${SITES.join("|")})\\.)[\\w.-]+\\.smartdrugdiscovery\\.org`)],
];
const EMAIL = /[\w.+-]+@(?!(?:[\w-]+\.)*example\.(?:org|com|edu)\b)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi;
const KNOWN_EMAIL = ["smartdrugdiscovery@gmail.com", "noreply@anthropic.com", "git@github.com"];
const BAD_FILE = /\.(?:pem|crx|key|p12|env)$|(?:^|\/)\.env(?:\.|$)/;
/** Files that hold the patterns themselves, and packed ones. */
const SKIP = /\.(?:png|woff2)$|(?:^|\/)(?:LICENSE|OFL\.txt|package-lock\.json)$|^(?:scripts\/leaks\.mjs|tests\/(?:leaks|open)\.test\.js)$/;

/**
 * What's wrong with one file or message, in words. The found text itself isn't repeated: this is printed in public logs.
 * @param {string} name @param {string} text @returns {string[]}
 */
export function leaksIn(name, text) {
  if (BAD_FILE.test(name)) return [`${name}: this kind of file is never for here`];
  if (SKIP.test(name)) return [];
  const found = NEVER.filter(([, p]) => p.test(text)).map(([what]) => `${name}: ${what}`);
  if ((text.match(EMAIL) ?? []).some((a) => !KNOWN_EMAIL.includes(a.toLowerCase()))) found.push(`${name}: an e-mail address`);
  if (name === "src/manifest.json" && /"key"\s*:/.test(text)) found.push(`${name}: the key that names a published extension`);
  return found;
}

const root = fileURLToPath(new URL("..", import.meta.url));
const git = (/** @type {string[]} */ ...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const lines = (/** @type {string} */ s) => s.split("\n").filter(Boolean);

/** @param {string} [range] */
function check(range) {
  if (!range) return lines(git("ls-files", "-co", "--exclude-standard")).filter((f) => existsSync(join(root, f))).flatMap((f) => leaksIn(f, readFileSync(join(root, f), "utf8")));
  return lines(git("rev-list", range)).flatMap((c) => [
    ...leaksIn(`message of ${c.slice(0, 7)}`, git("show", "-s", "--format=%B", c)),
    ...lines(git("diff-tree", "-r", "-m", "--root", "--no-commit-id", "--name-only", "--diff-filter=d", c)).flatMap((f) => leaksIn(f, git("show", `${c}:${f}`)).map((x) => `${c.slice(0, 7)} ${x}`)),
  ]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const found = [...new Set(check(process.argv[2]))];
  if (found.length) {
    console.error(`Not for a public repository:\n  ${found.join("\n  ")}`);
    process.exit(1);
  }
  console.log("Nothing found that isn't for here.");
}
