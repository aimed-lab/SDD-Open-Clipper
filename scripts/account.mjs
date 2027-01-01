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
