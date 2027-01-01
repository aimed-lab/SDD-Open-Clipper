// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// A build that has an account: what it asks, what it sends, and that nothing is lost or sent twice.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { aboutWith, accountFrom, withAccount } from "../scripts/account.mjs";

const ACCOUNT = { name: "your library", signIn: "Sign in with ORCID", first: "New here? Come back to the sign-in window.", issuer: "https://id.example.org/realms/x", clientId: "clipper", idp: "orcid", scope: "openid offline_access", api: "https://api.example.org", app: "clipper", open: "https://api.example.org/library" };
vi.mock("../src/lib/about.js", async (real) => ({ ...(await real()), ACCOUNT }));
const { accountState, send, signIn, signOut } = await import("../src/lib/account.js");

const jwt = (/** @type {object} */ c) => `h.${Buffer.from(JSON.stringify(c)).toString("base64url")}.s`;
const entry = (/** @type {string} */ key) => ({ key, op: { op: "item.add", key, id: key }, label: {}, created_at: "" });

/** @type {{ url: string, body: any, auth: string | null }[]} */
let calls;
/** @type {(ops: any[]) => any} */
let answer;
let opened = "";
/** What the sign-in page answers before it gives a code. @type {string[]} */
let refusals;
/** @type {string[]} */
let states;
let tamper = false;
/** @type {object} */
let named;
/** @type {Record<string, any>} */
let local;

beforeEach(() => {
  calls = [];
  answer = (ops) => ops.map((o) => ({ key: o.key, status: "applied" }));
  tamper = false;
  refusals = [];
  states = [];
  named = { name: "Ana", preferred_username: "ana@example.org" };
  local = { outbox: [entry("a"), entry("b")] };
  /** @type {Record<string, any>} */
  const session = {};
  const area = (/** @type {Record<string, any>} */ o) => ({ get: async (/** @type {string} */ k) => structuredClone(k in o ? { [k]: o[k] } : {}), set: async (/** @type {object} */ v) => void Object.assign(o, structuredClone(v)), remove: async (/** @type {string} */ k) => void delete o[k] });
  vi.stubGlobal("chrome", {
    storage: { local: area(local), session: area(session) },
    identity: {
      getRedirectURL: () => "https://ext.example.org/",
      launchWebAuthFlow: async (/** @type {{ url: string }} */ { url }) => {
        opened = url;
        const state = String(new URL(url).searchParams.get("state"));
        states.push(state);
        return `https://ext.example.org/?${refusals.shift() ?? "code=c"}&state=${tamper ? "other" : state}`;
      },
    },
  });
  vi.stubGlobal("fetch", async (/** @type {string} */ url, /** @type {any} */ init) => {
    const body = init.body instanceof URLSearchParams ? Object.fromEntries(init.body) : JSON.parse(init.body);
    calls.push({ url, body, auth: init.headers?.authorization ?? null });
    if (url.endsWith("/token")) return new Response(JSON.stringify({ access_token: jwt({ iss: ACCOUNT.issuer, sub: "u1", ...named }), refresh_token: "r", expires_in: 300 }));
    if (url.endsWith("/revoke")) return new Response("");
    const results = answer(body.ops);
    return results ? new Response(JSON.stringify({ results })) : new Response("{}", { status: 503 });
  });
});
const sentKeys = () => calls.filter((c) => c.url.endsWith("/ops")).map((c) => c.body.ops.map((/** @type {any} */ o) => o.key));

describe("an account", () => {
  it("is signed in to at its own page, with ORCID and no secret", async () => {
    await signIn();
    const q = new URL(opened).searchParams;
    expect([q.get("kc_idp_hint"), q.get("code_challenge_method"), q.get("response_type")]).toEqual(["orcid", "S256", "code"]);
    const hash = Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(calls[0].body.code_verifier))).toString("base64url");
    expect(hash).toBe(q.get("code_challenge"));
    expect(Object.keys(calls[0].body)).not.toContain("client_secret");
    expect(await accountState()).toMatchObject({ on: true, who: "Ana", waiting: 2 });
  });

  it("begins again once, by itself, when someone new confirmed their address in another tab", async () => {
    const expired = "error=temporarily_unavailable&error_description=authentication_expired";
    refusals = [expired];
    await signIn();
    expect(new Set(states).size).toBe(2);
    expect((await accountState()).who).toBe("Ana");
    for (const [answers, asked] of /** @type {[string[], number][]} */ ([[[expired, expired, expired], 2], [["error=access_denied"], 1], [["error=temporarily_unavailable"], 1]])) {
      refusals = [...answers];
      states = [];
      await expect(signIn()).rejects.toThrow("Try again");
      expect(states).toHaveLength(asked);
    }
    [tamper, refusals, states] = [true, [expired], []];
    await expect(signIn()).rejects.toThrow("Try again");
    expect(states).toHaveLength(1);
  });

  it("keeps no user name, which can be an e-mail address", async () => {
    named = { preferred_username: "ana@example.org" };
    await signIn();
    expect((await accountState()).who).toBe("You");
    expect(JSON.stringify(local)).not.toContain("ana@");
  });

  it("isn't entered with an answer to another request", async () => {
    tamper = true;
    await expect(signIn()).rejects.toThrow("didn't finish");
    expect(calls).toEqual([]);
  });

  it("gets nothing before someone signs in", async () => {
    await send();
    expect(calls).toEqual([]);
  });

  it("gets each change once, in order", async () => {
    await signIn();
    await send();
    await send();
    expect(sentKeys()).toEqual([["a", "b"]]);
    expect(await accountState()).toMatchObject({ waiting: 0, problem: null });
  });

  it("gets what it refused or missed the next time, and the library stays", async () => {
    await signIn();
    answer = () => null;
    await send();
    expect(await accountState()).toMatchObject({ waiting: 2, problem: expect.stringContaining("safe in this browser") });
    answer = (ops) => ops.map((o) => ({ key: o.key, status: o.key === "b" ? "invalid" : "applied" }));
    await send();
    answer = (ops) => ops.map((o) => ({ key: o.key, status: "exists" }));
    await send();
    expect(sentKeys()).toEqual([["a", "b"], ["a", "b"], ["b"]]);
    expect(local.outbox).toHaveLength(2);
  });

  it("forgets the sign-in on signing out, and sends nothing twice after signing in again", async () => {
    await signIn();
    await send();
    await signOut();
    expect(calls.at(-1)?.url).toMatch(/\/revoke$/);
    expect(local.account.refresh).toBeNull();
    expect((await accountState()).who).toBeNull();
    await signIn();
    await send();
    expect(sentKeys()).toEqual([["a", "b"]]);
  });

  it("adds its permission and its two addresses to the manifest, and nothing else", () => {
    const m = { permissions: ["storage"], host_permissions: ["https://a.example.org/*"], content_security_policy: { extension_pages: "script-src 'self'; connect-src 'self' https://a.example.org" } };
    expect(withAccount(m, ACCOUNT)).toEqual({ permissions: ["storage", "identity"], host_permissions: ["https://a.example.org/*", "https://api.example.org/*", "https://id.example.org/*"], content_security_policy: { extension_pages: "script-src 'self'; connect-src 'self' https://api.example.org https://id.example.org https://a.example.org" } });
  });
});

describe("the released version", () => {
  it("is built only with a whole account, at https addresses", () => {
    expect(accountFrom(JSON.stringify({ ...ACCOUNT, note: "x" }))).toEqual(ACCOUNT);
    expect(() => accountFrom(JSON.stringify({ ...ACCOUNT, clientId: "", idp: undefined }))).toThrow("clientId, idp");
    expect(() => accountFrom(JSON.stringify({ ...ACCOUNT, api: "http://api.example.org" }))).toThrow("https");
  });

  it("has the account in place of none", () => {
    const made = aboutWith(readFileSync("src/lib/about.js", "utf8"), ACCOUNT);
    expect(made).toContain('"clientId": "clipper"');
    expect(made).not.toContain("ACCOUNT = null");
    expect(() => aboutWith(made, ACCOUNT)).toThrow();
  });

  it("asks for agreement once more", async () => {
    expect((await import("../src/lib/consent.js")).TERMS).toBe(3);
  });
});
