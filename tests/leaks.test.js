// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { describe, expect, it } from "vitest";
import { leaksIn } from "../scripts/leaks.mjs";

describe("what must not be pushed here", () => {
  it("is found, and isn't repeated in the log", () => {
    const secret = `ghp_${"a".repeat(36)}`;
    const cases = /** @type {[string, string, RegExp][]} */ ([
      ["a.js", `const t = "${secret}"`, /key to some service/],
      ["a.js", "-----BEGIN PRIVATE KEY-----", /private key/],
      ["a.js", "https://inside.smartdrugdiscovery.org/x", /isn't for here/],
      ["a.md", "write to jane@university.edu", /e-mail/],
      ["message of 1234567", "https://claude.ai/code/session_1", /private session/],
      ["src/manifest.json", '{ "key": "abc" }', /published extension/],
      ["store.pem", "", /never for here/],
    ]);
    for (const [name, text, why] of cases) {
      expect(leaksIn(name, text).join(), text).toMatch(why);
      expect(leaksIn(name, text).join()).not.toContain(secret);
    }
  });

  it("is not what the Clipper needs", () => {
    for (const t of ["https://clipper.smartdrugdiscovery.org/support", "https://www.smartdrugdiscovery.org", "ada@example.org", "Co-Authored-By: Claude <noreply@anthropic.com>"]) expect(leaksIn("a.md", t), t).toEqual([]);
  });
});
