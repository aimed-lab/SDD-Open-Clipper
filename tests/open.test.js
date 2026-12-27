// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// What this repository promises about itself: what the extension may do, that nothing private is in it, and that the
// license and the credit are where they should be.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SOURCES } from "../src/lib/lookup.js";

const root = new URL("../", import.meta.url);
const read = (/** @type {string} */ f) => readFileSync(new URL(f, root), "utf8");
const manifest = JSON.parse(read("src/manifest.json"));
const files = existsSync(new URL(".git", root)) ? execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: root, encoding: "utf8" }).trim().split("\n") : [];
const texts = files.filter((f) => !/\.(png|woff2)$|(^|\/)(LICENSE|OFL\.txt|package-lock\.json)$/.test(f));

describe("the extension", () => {
  it("can't read a site by itself, sign anyone in, or ask anyone but the four databases", () => {
    expect(manifest.permissions).toEqual(["activeTab", "scripting", "contextMenus", "storage", "unlimitedStorage", "alarms"]);
    for (const k of ["host_permissions", "optional_host_permissions", "content_scripts", "key", "externally_connectable"]) expect(manifest).not.toHaveProperty(k);
    const connect = /connect-src ([^;]+)/.exec(manifest.content_security_policy.extension_pages)?.[1].split(" ").slice(1);
    expect(connect).toHaveLength(4);
    expect(Object.keys(SOURCES).length).toBeGreaterThan(0);
  });

  it("has one version number", () => {
    const lock = JSON.parse(read("package-lock.json"));
    expect([JSON.parse(read("package.json")).version, lock.version, /^version: "(.+)"$/m.exec(read("CITATION.cff"))?.[1]]).toEqual(Array(3).fill(manifest.version));
  });
});

describe("the repository", () => {
  it("gives the license, and credit to whose it is", () => {
    expect(read("LICENSE")).toMatch(/Apache License\s+Version 2\.0/);
    expect(read("docs/LICENSE")).toMatch(/^Creative Commons Attribution 4\.0 International/);
    expect(read("NOTICE")).toMatch(/^SDD Open Clipper\nCopyright 2026 Medeolinx, LLC\nhttps:\/\/github\.com\//);
    for (const f of files.filter((x) => /\.(m?js|css|html)$/.test(x))) expect(read(f).slice(0, 220), f).toMatch(/SPDX-FileCopyrightText: .+\n.*SPDX-License-Identifier: Apache-2\.0/);
  });

  it("holds no key, sign-in or address of a person", () => {
    const never = /-----BEGIN|\bMII[A-Za-z0-9+/]{40,}|\bAKIA[A-Z0-9]{16}|\bgh[pousr]_[A-Za-z0-9]{20,}|\bAIza[\w-]{30,}|\beyJ[\w-]{20,}\.[\w-]{10,}|launchWebAuthFlow\(|chromiumapp\.org/;
    const email = /[\w.+-]+@(?!(?:[\w-]+\.)*example\.(?:org|com|edu)\b)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi;
    for (const f of texts) {
      if (f === "tests/open.test.js") continue;
      expect(read(f), f).not.toMatch(never);
      expect((read(f).match(email) ?? []).filter((a) => a !== "smartdrugdiscovery@gmail.com"), f).toEqual([]);
    }
    expect(files.filter((f) => /\.(pem|crx|key|env)$/.test(f))).toEqual([]);
  });
});
