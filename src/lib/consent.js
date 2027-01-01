// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// The person's go-ahead. The Clipper says what it reads, keeps and sends before it does any of it, and
// waits for "Agree and start". The Chrome Web Store asks for this inside the extension (a listing or a
// privacy policy alone doesn't count): https://developer.chrome.com/docs/webstore/program-policies/user-data-faq

import { ACCOUNT } from "./about.js";
import { getLocal, setLocal } from "./store.js";

/**
 * Raise it when what's read, kept or sent changes: everyone is told, and asked, again.
 * 1: what the agreement in ui/parts.js says.
 * 2: what's looked up is asked of the CFDE Workbench as well.
 * 3: whoever signs in has what they saved copied to their account. Only a build with an account asks this.
 */
export const TERMS = ACCOUNT ? 3 : 2;

const said = async () => (await getLocal("agreed", { v: 0 })).v;

export const agreed = async () => (await said()) >= TERMS;

/** Agreed to an earlier version: what's asked now is about what's new. */
export const agreedBefore = async () => (await said()) > 0 && !(await agreed());

export const agree = () => setLocal("agreed", { v: TERMS, at: new Date().toISOString() });
