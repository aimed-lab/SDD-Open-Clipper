// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check

/**
 * The manifest of a build with an account: it may open the sign-in window, and ask the account's two addresses.
 * @param {any} manifest @param {{ issuer: string, api: string }} account
 */
export function withAccount(manifest, account) {
  const at = [...new Set([new URL(account.api).origin, new URL(account.issuer).origin])];
  const csp = manifest.content_security_policy.extension_pages.replace("connect-src 'self'", `connect-src 'self' ${at.join(" ")}`);
  // A pattern has no port: a local server to try it with is matched at any.
  const hosts = at.map((o) => `${new URL(o).protocol}//${new URL(o).hostname}/*`);
  return { ...manifest, permissions: [...manifest.permissions, "identity"], host_permissions: [...new Set([...manifest.host_permissions, ...hosts])], content_security_policy: { extension_pages: csp } };
}

const PARTS = ["name", "signIn", "first", "issuer", "clientId", "idp", "scope", "api", "app", "open"];

/** account.json, which has to be whole: a build with half an account would ask people to sign in to nothing. @param {string} json */
export function accountFrom(json) {
  const a = JSON.parse(json);
  const missing = PARTS.filter((k) => typeof a[k] !== "string" || !a[k]);
  if (missing.length) throw new Error(`account.json has no ${missing.join(", ")} yet (docs/ACCOUNT.md).`);
  for (const k of ["issuer", "api", "open"]) if (new URL(a[k]).protocol !== "https:") throw new Error(`account.json: ${k} has to begin with https.`);
  return Object.fromEntries(PARTS.map((k) => [k, a[k]]));
}

/** about.js with the account in it. @param {string} source @param {object} account */
export function aboutWith(source, account) {
  const none = "export const ACCOUNT = null;";
  if (source.split(none).length !== 2) throw new Error("about.js doesn't say ACCOUNT = null once.");
  return source.replace(none, () => `export const ACCOUNT = Object.freeze(${JSON.stringify(account, null, 2)});`);
}
