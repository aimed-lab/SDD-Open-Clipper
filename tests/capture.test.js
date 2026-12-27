// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// Saving a link: named by the page it's on, from an address that isn't opened. What linkWords finds
// in a real page is in the end-to-end run (it needs a browser).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { bookmarkOnly } from "../src/lib/bookmark.js";
import { captureTab } from "../src/lib/capture.js";
import { extractPage, linkWords } from "../src/lib/extract.js";
import { installChrome } from "./chrome-mock.js";

const VIDEO = "https://www.youtube.com/watch?v=eDYEtCdAZlA&pp=ygUEdGVzdA%3D%3D";
const tab = /** @type {any} */ ({ id: 7, url: "https://www.youtube.com/", title: "YouTube" });
let run;

/** @param {unknown} words what the page calls the link */
const pageSays = (words) => run.mockImplementation(async () => [{ result: words }]);

beforeEach(() => {
  run = vi.fn();
  /** @type {any} */ (installChrome()).scripting = { executeScript: run };
});

describe("saving a link", () => {
  it("is named as the page names it, and reads only that link", async () => {
    pageSays("How AlphaFold changed drug discovery");
    const s = await captureTab(tab, { mode: "link", linkUrl: VIDEO });
    expect(s).toMatchObject({ mode: "link", kind: "talk", title: "How AlphaFold changed drug discovery", linkText: "How AlphaFold changed drug discovery", pageUrl: "https://www.youtube.com/", ids: { youtube: "eDYEtCdAZlA" }, readable: true });
    expect(run).toHaveBeenCalledOnce();
    expect(run).toHaveBeenCalledWith({ target: { tabId: 7 }, func: linkWords, args: [VIDEO] });
  });

  it("without a name, keeps the highlighted words, else its address, never just its site", async () => {
    pageSays("");
    expect((await captureTab(tab, { mode: "link", linkUrl: VIDEO, linkText: "AlphaFold talk" }))?.title).toBe("AlphaFold talk");
    expect((await captureTab(tab, { mode: "link", linkUrl: "https://www.example.org/reports/kras-2026/?utm_source=x" }))?.title).toBe("example.org/reports/kras-2026");
    run.mockRejectedValue(new Error("Cannot access contents of the page"));
    expect(await captureTab(tab, { linkUrl: "https://pubmed.ncbi.nlm.nih.gov/41825226/" })).toMatchObject({ mode: "link", kind: "paper", title: "pubmed.ncbi.nlm.nih.gov/41825226", readable: false });
  });

  it("offers the name of a person's profile as the expert", async () => {
    pageSays("Ada Lovelace, PhD");
    const s = await captureTab(tab, { mode: "link", linkUrl: "https://orcid.org/0000-0002-1825-0097" });
    expect(s?.kind).toBe("expert");
    expect(s?.people.map((p) => p.name)).toEqual(["Ada Lovelace"]);
  });

  it("an address that can't be saved falls back to the page", async () => {
    run.mockImplementation(async () => [{ result: null }]);
    const s = await captureTab(tab, { mode: "link", linkUrl: "mailto:ada@example.org" });
    expect(s).toMatchObject({ mode: "page", url: "https://www.youtube.com/" });
    expect(run).toHaveBeenCalledWith({ target: { tabId: 7 }, func: extractPage });
  });
});

describe("a site that doesn't allow its pages to be copied", () => {
  const at = /** @type {any} */ ({ id: 7, url: "https://www.linkedin.com/in/ada-lovelace/", title: "Ada Lovelace | LinkedIn" });

  it("keeps what a bookmark keeps, and reads nothing", async () => {
    expect(await captureTab(at)).toMatchObject({ mode: "page", kind: "expert", url: at.url, title: expect.stringContaining("Ada Lovelace"), summary: null, cover: null, readable: false });
    expect(await captureTab(at, { mode: "link", linkUrl: "https://example.org/news/one", linkText: "Words on the page" })).toMatchObject({ mode: "link", url: "https://example.org/news/one", linkText: "", readable: false });
    expect(run).not.toHaveBeenCalled();
  });

  it("leaves highlighted words where they are", async () => {
    const s = await captureTab(at, { mode: "selection", selectionText: "Ten years of work on TREM2" });
    expect(s).toMatchObject({ mode: "page", quote: "" });
    expect(JSON.stringify(s)).not.toContain("TREM2");
    expect(run).not.toHaveBeenCalled();
  });

  it("is LinkedIn, in every country, and nobody else", () => {
    for (const url of ["https://www.linkedin.com/in/ada", "https://linkedin.com/company/x", "https://uk.linkedin.com/in/ada"]) expect(bookmarkOnly(url)).toBe(true);
    for (const url of ["https://notlinkedin.com/in/ada", "https://linkedin.com.example.org/", "https://pubmed.ncbi.nlm.nih.gov/1/", "", undefined]) expect(bookmarkOnly(url)).toBe(false);
  });
});
