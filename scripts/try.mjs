// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// The built extension in a real browser, start to end: agree, look something up, save it and a page, find
// both in the library, export them, read the copy back in. The databases' answers are samples (scripts/databases.mjs), so nothing is
// asked of the real ones. Pictures go to dist/screenshots/.
//
//   CHROME=/path/to/chrome npm run try
//
// Use Chrome for Testing or Chromium: the Chrome people install doesn't take extensions from a script.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { isDatabase, reply } from "./databases.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const shots = join(root, "dist", "screenshots");
let failures = 0;
const check = (/** @type {boolean} */ ok, /** @type {string} */ what) => {
  console.log(`${ok ? "✓" : "✗"} ${what}`);
  if (!ok) failures++;
};
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** @type {Record<string, string>} */
const PAGES = {
  "/paper": `<!doctype html><html lang="en"><head><title>A second paper about microglia | Example Journal</title>
    <meta name="citation_title" content="A second paper about microglia"><meta name="citation_doi" content="10.5555/12345678">
    <meta name="citation_author" content="Rivera, Ana"><meta name="citation_author" content="Okafor, David">
    <meta name="citation_journal_title" content="Example Journal of Neuroimmunology"><meta name="citation_publication_date" content="2026/12/01">
    <meta name="description" content="Microglia gather around plaques, and need the receptor to do so."></head><body><h1>A second paper about microglia</h1></body></html>`,
  "/event": `<!doctype html><html lang="en"><head><title>Example all-hands meeting</title>
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Event","name":"Example all-hands meeting","startDate":"2027-03-02T09:00:00-05:00","endDate":"2027-03-03T17:00:00-05:00","location":[{"@type":"VirtualLocation","url":"https://example.org/join"},{"@type":"Place","name":"Example Hotel","address":{"addressLocality":"Rockville","addressRegion":"MD","addressCountry":{"@type":"Country","name":"US"}}}],"description":"Data centers meet to plan the year."}</script></head><body><h1>Example all-hands meeting</h1></body></html>`,
};
const server = createServer((req, res) => {
  const body = PAGES[req.url ?? ""];
  res.writeHead(body ? 200 : 404, { "content-type": "text/html; charset=utf-8" }).end(body ?? "");
});
await new Promise((r) => server.listen(0, "127.0.0.1", () => r(null)));
const site = `http://127.0.0.1:${/** @type {import("node:net").AddressInfo} */ (server.address()).port}`;

// A copy that may read this test's own page without the person's press, which a script can't give.
execFileSync(process.execPath, [join(root, "scripts", "build.mjs")], { stdio: "ignore" });
const ext = join(tmpdir(), `open-clipper-try-${process.pid}`);
cpSync(join(root, "dist", "unpacked"), ext, { recursive: true });
const manifest = JSON.parse(readFileSync(join(ext, "manifest.json"), "utf8"));
writeFileSync(join(ext, "manifest.json"), JSON.stringify({ ...manifest, host_permissions: [...manifest.host_permissions, "http://127.0.0.1/*"] }));

const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/chromium", headless: true, pipe: true, enableExtensions: [ext], args: ["--no-sandbox", "--no-first-run", "--disable-gpu", "--host-resolver-rules=MAP *.smartdrugdiscovery.org ~NOTFOUND"] });
try {
  mkdirSync(shots, { recursive: true });
  const worker = await browser.waitForTarget((t) => t.type() === "service_worker" && t.url().endsWith("/background.js"), { timeout: 20_000 });
  const popupUrl = `chrome-extension://${new URL(worker.url()).host}/popup/popup.html`;
  const page = await browser.newPage();
  const popup = await browser.newPage();
  await popup.setViewport({ width: 400, height: 600, deviceScaleFactor: 2 });
  /** @type {string[]} */ const errors = [];
  /** @type {string[]} */ const asked = [];
  popup.on("pageerror", (e) => errors.push(String(e)));
  popup.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await popup.setRequestInterception(true);
  popup.on("request", (q) => {
    if (/^(chrome-extension|data|blob):/.test(q.url())) return void q.continue();
    asked.push(new URL(q.url()).host);
    return void (isDatabase(q.url()) ? reply(q) : q.abort());
  });
  const shot = (/** @type {string} */ name) => popup.screenshot({ path: join(shots, `${name}.png`) });
  const open = async () => {
    await popup.bringToFront(); // the welcome page opens over it, and a page behind doesn't draw
    await popup.goto(popupUrl);
    await popup.waitForFunction(() => document.body.dataset.view !== "loading", { timeout: 10_000 });
    await sleep(300);
  };
  const press = async (/** @type {string} */ sel) => {
    await (await popup.waitForSelector(sel, { visible: true, timeout: 5000 }))?.click();
    await sleep(350);
  };
  const text = (/** @type {string} */ sel) => popup.$eval(sel, (e) => (e.textContent ?? "").trim());

  await sleep(500); // the welcome page
  await open();
  check((await popup.evaluate(() => document.body.dataset.view)) === "agree", "the first time, it says what it reads, keeps and sends");
  await shot("1-agree");
  await press('[data-act="agree"]');

  await press("#tab-lookup");
  check(asked.length === 0, "nothing is asked of anyone before that");
  await popup.type("#look", "TREM2");
  check(asked.length === 0, "nor while typing");
  await press("#look-go");
  await popup.waitForFunction(() => /triggering receptor/i.test(document.getElementById("look-body")?.textContent ?? ""), { timeout: 10_000 });
  await sleep(800);
  await shot("2-look-up");
  check(/^CFDE resources/.test(await popup.$eval("#look-body [data-part]", (e) => (e.textContent ?? "").trim())), "what the CFDE Workbench has comes first");
  check(asked.length > 0 && asked.every((h) => /^(cfde\.cloud|eutils\.ncbi\.nlm\.nih\.gov|rest\.uniprot\.org|www\.ebi\.ac\.uk|clinicaltrials\.gov)$/.test(h)), "Look up asks the five public databases, and nobody else");

  const clip = async (/** @type {string} */ path) => {
    await page.goto(`${site}${path}`);
    await popup.bringToFront();
    await popup.evaluate(async (url) => {
      const { captureTab } = await import(/** @type {any} */ ("/lib/capture.js"));
      const [tab] = await chrome.tabs.query({ url });
      await chrome.storage.session.set({ pending: { ...(await captureTab(tab, {})), at: Date.now() } });
    }, `${site}${path}`);
    await open();
  };
  await clip("/paper");
  check((await text("#folder-path")) === "Research › Papers", "a paper's page is known as one, and has a place to go");
  await shot("3-save");
  await press("#save-btn");
  await popup.waitForSelector("#done:not([hidden])", { timeout: 10_000 });
  await shot("4-saved");

  await press("#see-library");
  check(/A second paper about microglia/.test(await text("#list")), "what's saved is in the library");
  await shot("5-library");
  await press("#export");
  await shot("6-export");
  const ris = await popup.evaluate(() => chrome.runtime.sendMessage({ type: "export", format: "ris" }));
  check(/^TY {2}- JOUR\r\nTI {2}- A second paper about microglia/.test(ris.text), "and in the exported file");
  await popup.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "dark" }]);
  await shot("7-dark");
  await popup.emulateMediaFeatures([]);

  // Read back in, the way a person does it: from the Clipper's own window, with the browser's file chooser.
  const { text: json } = await popup.evaluate(() => chrome.runtime.sendMessage({ type: "export", format: "json" }));
  const copy = join(ext, "copy.json");
  writeFileSync(copy, json);
  const readBack = async () => {
    await popup.goto(`${popupUrl}?window=1&import=1`);
    await popup.waitForSelector("#import", { visible: true, timeout: 5000 });
    await sleep(300);
    const [chooser] = await Promise.all([popup.waitForFileChooser({ timeout: 5000 }), popup.click("#import")]);
    await chooser.accept([copy]);
    await popup.waitForSelector("#snack:not([hidden])", { timeout: 5000 });
    return text("#snack-text");
  };
  check((await readBack()) === "Nothing new in that file. 1 already here", "reading its copy back in saves nothing twice");
  await popup.evaluate(async () => {
    const { items } = await chrome.runtime.sendMessage({ type: "state" });
    await chrome.runtime.sendMessage({ type: "undo", ids: items.map((/** @type {any} */ i) => i.id) });
  });
  await popup.goto(`${popupUrl}?window=1&import=1`);
  await sleep(500);
  await shot("8-import");
  check((await readBack()) === "1 item added", "and an empty library is filled from it");
  await shot("9-imported");

  await open();
  const kept = await popup.evaluate(() => chrome.runtime.sendMessage({ type: "state" }));
  check(kept.items.length === 1, "and there when the popup is opened again");
  await clip("/event");
  check(/Mar 2 to 3, 2027/.test(await text("#figures")) && /Rockville/.test(await text("#figures")), "an event's page is read with its dates and place");
  const form = (/** @type {string} */ box) => popup.$eval(`${box} [data-act="share"]`, (a) => Object.fromEntries(new URL(a.getAttribute("href") ?? "").searchParams));
  const said = { on: "cfde", link: `${site}/event`, via: "clipper", title: "Example all-hands meeting", about: "Data centers meet to plan the year.", starts: "2027-03-02T09:00:00-05:00", ends: "2027-03-03T17:00:00-05:00", venue: "Example Hotel", city: "Rockville", region: "MD", mode: "mixed" };
  const secure = "https://events.example.org/all-hands";
  const same = (/** @type {Record<string, string>} */ a) => Object.entries(said).every(([k, v]) => a[k] === v);
  const shared = await form("#share-page");
  check(same(shared) && shared.country === "US", "it can be shared before it's saved, with what the page says");
  await popup.$eval("#share-page", (e) => e.scrollIntoView({ block: "end" }));
  await shot("11-event");
  await press("#save-btn");
  await popup.waitForSelector("#done:not([hidden])", { timeout: 10_000 });
  check(same(await form("#share-done")), "and after");
  await shot("12-event-saved");
  // This test's own page has no secure address, and the library keeps only those: the same event from one that has.
  await popup.evaluate(async (link) => {
    const { pending } = await chrome.storage.session.get("pending");
    const { items } = await chrome.runtime.sendMessage({ type: "state" });
    const { item: was } = await chrome.runtime.sendMessage({ type: "item", id: items.find((/** @type {any} */ i) => i.kind === "event").id });
    await chrome.runtime.sendMessage({ type: "save", capture: { ...pending, mode: "page", kind: "event", ids: {}, title: was.title, summary: was.summary, facts: was.facts, url: link } });
  }, secure);
  await open();
  await press("#tab-library");
  await popup.evaluate(() => [...document.querySelectorAll("#list button")].find((b) => /all-hands/.test(b.textContent ?? ""))?.click());
  await sleep(400);
  check(same({ ...(await form("#item-share")), link: said.link }) && (await form("#item-share")).link === secure, "and from the library");
  await shot("12-event-in-library");
  check(!asked.some((h) => /smartdrugdiscovery/.test(h)), "SDD Public is told nothing before that");
  await press('#item-share [data-act="share"]');
  const opened = await browser.waitForTarget((t) => t.url().startsWith("https://public.smartdrugdiscovery.org/share/event?on=cfde&"), { timeout: 5000 }).catch(() => null);
  check(!!opened, "pressing it opens SDD Public's form, with the CFDE channel chosen");
  await open();
  await press("#more");
  await shot("13-menu");
  const welcome = (await browser.pages()).find((p) => p.url().includes("/welcome/"));
  if (welcome) {
    await welcome.setViewport({ width: 1100, height: 800 });
    await welcome.bringToFront();
    await welcome.reload();
    await sleep(500);
    await welcome.screenshot({ path: join(shots, "10-welcome.png") });
  }
  check(Boolean(welcome), "a new install opens the welcome page");
  check(errors.length === 0, `no errors${errors.length ? `: ${errors.join(" | ")}` : ""}`);
} finally {
  await browser.close();
  server.close();
  rmSync(ext, { recursive: true, force: true });
}
console.log(failures ? `${failures} failed` : "All good");
process.exitCode = failures ? 1 : 0;
