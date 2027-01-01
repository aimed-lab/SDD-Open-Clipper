// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// A copy of the library in the person's account, for a build that has one. The build in this repository has none:
// ACCOUNT in about.js is null, nothing here runs, and the manifest has neither the permission nor the addresses for it
// (scripts/build.mjs adds them from ACCOUNT). docs/ACCOUNT.md says how to turn it on.
//
// The sign-in page is the account's own, in its own window, so the Clipper never sees a password. It is a public
// OAuth client: Authorization Code with PKCE, and no secret, here or anywhere else in this repository.
// The library stays in this browser. What was added to it is copied to the account, in order and once; moving or
// removing something here later doesn't change the copy.

import { ACCOUNT } from "./about.js";
import { all } from "./queue.js";
import { exclusive, getLocal, getSession, removeSession, setLocal, setSession } from "./store.js";

/**
 * @typedef {object} AccountConfig
 * @property {string} name      what people know the library there as: "your SDD library"
 * @property {string} signIn    the button: "Sign in with ORCID"
 * @property {string} first     what to know the first time, beside the button
 * @property {string} issuer    the OpenID Connect issuer (Keycloak)
 * @property {string} clientId  a public client there, whose redirect address is this extension's own
 * @property {string} idp       the identity provider to go straight to
 * @property {string} scope
 * @property {string} api       where changes are sent
 * @property {string} app       what this app is called there
 * @property {string} open      the page that shows the library
 * @typedef {{ on: boolean, name?: string, signIn?: string, first?: string, open?: string, who?: string | null, ended?: boolean, waiting?: number, problem?: string | null }} AccountState
 */

/** @type {AccountConfig | null} */
const cfg = ACCOUNT;

const KEPT = "account";
const ACCESS = "account_access";

const b64url = (/** @type {Uint8Array} */ b) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

/** What a token says about whose it is. Only to show it: the account checks the token itself. @param {string} jwt @returns {any} */
export function claimsOf(jwt) {
  try {
    const part = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (c) => c.charCodeAt(0))));
  } catch {
    return {};
  }
}

/** @param {AccountConfig} c @param {Record<string, string>} form */
async function tokens(c, form) {
  const r = await fetch(`${c.issuer}/protocol/openid-connect/token`, { method: "POST", credentials: "omit", body: new URLSearchParams({ client_id: c.clientId, ...form }), signal: AbortSignal.timeout(20_000) });
  const body = await r.json().catch(() => ({}));
  if (r.ok && body.access_token) return body;
  throw Object.assign(new Error("Sign-in didn't finish. Try again."), { ended: r.status === 400 || r.status === 401 });
}

/** A user name can be an e-mail address: only the name is kept. @param {AccountConfig} c @param {any} t what the sign-in gave */
async function keep(c, t) {
  const who = claimsOf(t.access_token);
  if (!who.sub || who.iss !== c.issuer) throw new Error("Sign-in didn't say who you are. Try again.");
  const had = await getLocal(KEPT, /** @type {any} */ (null));
  const same = had?.sub === who.sub;
  await setLocal(KEPT, { sub: who.sub, name: String(who.name || "You"), refresh: t.refresh_token ?? (same ? had.refresh : null), sent: same ? had.sent ?? [] : [], problem: null });
  await setSession(ACCESS, { token: t.access_token, until: Date.now() + (Number(t.expires_in) || 60) * 1000 });
}

/** Opens the account's own sign-in page; done when the person is signed in. Runs in the background: the popup closes. */
export async function signIn() {
  if (!cfg) return;
  // Someone new confirms their e-mail address in another tab, and the sign-in they began ends there, with the account
  // ready. Beginning again, once, finishes it with nothing to type.
  if ((await ask(cfg)) === "again" && (await ask(cfg)) === "again") throw new Error("Sign-in didn't finish. Try again.");
}

/** One sign-in, from its page to the tokens. @param {AccountConfig} c @returns {Promise<"done" | "again">} */
async function ask(c) {
  const redirect = chrome.identity.getRedirectURL();
  const [verifier, state] = [random(), random()];
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
  const url = `${c.issuer}/protocol/openid-connect/auth?${new URLSearchParams({ client_id: c.clientId, redirect_uri: redirect, response_type: "code", scope: c.scope, state, code_challenge: challenge, code_challenge_method: "S256", kc_idp_hint: c.idp })}`;
  const back = await chrome.identity.launchWebAuthFlow({ url, interactive: true });
  const said = new URL(back ?? redirect).searchParams;
  const code = said.get("code");
  if (said.get("state") === state && said.get("error") === "temporarily_unavailable" && said.get("error_description") === "authentication_expired") return "again";
  if (said.get("state") !== state || !code) throw new Error("Sign-in didn't finish. Try again.");
  const t = await tokens(c, { grant_type: "authorization_code", code, redirect_uri: redirect, code_verifier: verifier });
  await exclusive("account", () => keep(c, t));
  return "done";
}

/** Ends the sign-in, here and there. What was copied stays in the account, and the library stays here. */
export async function signOut() {
  if (!cfg) return;
  await exclusive("account", () => leave(cfg));
}

/** @param {AccountConfig} c */
async function leave(c) {
  const had = await getLocal(KEPT, /** @type {any} */ (null));
  if (had?.refresh) await fetch(`${c.issuer}/protocol/openid-connect/revoke`, { method: "POST", credentials: "omit", body: new URLSearchParams({ client_id: c.clientId, token: had.refresh, token_type_hint: "refresh_token" }), signal: AbortSignal.timeout(10_000) }).catch(() => null);
  await removeSession(ACCESS);
  // Whose copy it is and what's in it: signing in again doesn't send it all twice.
  if (had) await setLocal(KEPT, { ...had, refresh: null, name: null, problem: null });
}

/** @param {AccountConfig} c @returns {Promise<string | null>} null when no one is signed in */
async function access(c) {
  const had = await getLocal(KEPT, /** @type {any} */ (null));
  if (!had?.refresh) return null;
  const now = await getSession(ACCESS, /** @type {any} */ (null));
  if (now && now.until - 30_000 > Date.now()) return now.token;
  try {
    await keep(c, await tokens(c, { grant_type: "refresh_token", refresh_token: had.refresh }));
  } catch (/** @type {any} */ e) {
    if (e.ended) await setLocal(KEPT, { ...had, refresh: null });
    return null;
  }
  return (await getSession(ACCESS, /** @type {any} */ (null)))?.token ?? null;
}

/** Copies to the account what it doesn't have yet, a hundred changes at a time. */
export function send() {
  if (!cfg) return Promise.resolve();
  const c = cfg;
  return exclusive("account", async () => {
    for (let round = 0; round < 100; round++) {
      const token = await access(c).catch(() => null);
      const had = await getLocal(KEPT, /** @type {any} */ (null));
      if (!token || !had) return;
      const sent = new Set(had.sent);
      const ops = (await all()).map((e) => e.op).filter((op) => !sent.has(op.key)).slice(0, 100);
      if (!ops.length) return void (await setLocal(KEPT, { ...had, problem: null }));
      const r = await fetch(`${c.api}/api/v1/collections/ops`, { method: "POST", credentials: "omit", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ app: c.app, account: had.sub, ops }), signal: AbortSignal.timeout(20_000) }).catch(() => null);
      const answers = r?.ok ? (await r.json().catch(() => null))?.results ?? [] : [];
      const done = answers.filter((/** @type {any} */ a) => ["applied", "replayed", "exists"].includes(a.status) && ops.some((op) => op.key === a.key)).map((/** @type {any} */ a) => a.key);
      const all100 = done.length === ops.length;
      await setLocal(KEPT, { ...had, sent: [...had.sent, ...done], problem: all100 ? null : `Some clips aren't in ${c.name} yet. They are safe in this browser.` });
      // What was refused would be refused again at once: the next save, or Try again, asks once more.
      if (!all100) return;
    }
  });
}

/** @returns {Promise<AccountState>} */
export async function accountState() {
  if (!cfg) return { on: false };
  const had = await getLocal(KEPT, /** @type {any} */ (null));
  const sent = new Set(had?.sent ?? []);
  return { on: true, name: cfg.name, signIn: cfg.signIn, first: cfg.first, open: cfg.open, who: had?.refresh ? had.name : null, ended: !!had && !had.refresh && !!had.name, waiting: (await all()).filter((e) => e.op.op === "item.add" && !sent.has(e.op.key)).length, problem: had?.problem ?? null };
}
