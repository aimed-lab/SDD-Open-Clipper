// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// @ts-check
// Sites whose terms don't allow software that copies their pages, whoever presses the button. There the Clipper
// runs nothing in the page and keeps what a browser's own bookmark keeps: the page's address and the name on its
// tab. Words the person highlighted are not kept either; looking them up works, since the browser hands them over.
//
// LinkedIn: its User Agreement (8.2, "Don'ts") rules out copying profiles and other data by software of any kind,
// and changing how its pages look; it can restrict a member's account for it. (Read 2026-12-26.) Please keep this rule
// in a version of your own: the accounts at risk are other people's.

const BOOKMARK = /(?:^|\.)linkedin\.com\.?$/;

/** @param {string | undefined} url */
export function bookmarkOnly(url) {
  try {
    return BOOKMARK.test(new URL(url ?? "").hostname);
  } catch {
    return false;
  }
}
