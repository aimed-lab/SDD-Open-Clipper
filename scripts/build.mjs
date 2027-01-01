// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// Builds the extension:
//   dist/unpacked/                   load this in chrome://extensions (Developer mode, then Load unpacked)
//   dist/sdd-open-clipper-<v>.zip    the same files, packed
// With --release, the version SDD releases: the same, with the account in account.json (docs/ACCOUNT.md).
// No bundler: the files run as they are (ES modules), so what's packed is the source.
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import { accountFrom, aboutWith, withAccount } from "./account.mjs";

const root = new URL("..", import.meta.url).pathname;
const src = join(root, "src");
const dist = join(root, "dist");
const manifest = JSON.parse(readFileSync(join(src, "manifest.json"), "utf8"));

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(src, join(dist, "unpacked"), { recursive: true });
// A build with an account needs a permission and two addresses more; without one this changes nothing.
const ACCOUNT = process.argv.includes("--release") ? accountFrom(readFileSync(join(root, "account.json"), "utf8")) : null;
/** @type {Map<string, string>} */
const changed = new Map();
if (ACCOUNT) {
  changed.set("manifest.json", JSON.stringify(withAccount(manifest, ACCOUNT), null, 2));
  changed.set("lib/about.js", aboutWith(readFileSync(join(src, "lib/about.js"), "utf8"), ACCOUNT));
}
for (const [name, text] of changed) writeFileSync(join(dist, "unpacked", name), text);
// The license asks that whoever gets the extension gets these two as well.
const LEGAL = ["LICENSE", "NOTICE"];
for (const f of LEGAL) cpSync(join(root, f), join(dist, "unpacked", f));

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (!name.startsWith(".")) files.push(p);
  }
})(src);

const entries = [...files.map((p) => {
  const name = relative(src, p).split(sep).join("/");
  return { name, data: changed.has(name) ? Buffer.from(changed.get(name)) : readFileSync(p) };
}), ...LEGAL.map((name) => ({ name, data: readFileSync(join(root, name)) }))];

const zipPath = join(dist, `sdd-open-clipper-${manifest.version}${ACCOUNT ? "-release" : ""}.zip`);
writeFileSync(zipPath, zip(entries));
const sha = createHash("sha256").update(readFileSync(zipPath)).digest("hex");
console.log("dist/unpacked");
console.log(`${relative(root, zipPath)}  ${entries.length} files  sha256 ${sha}`);

/** A plain zip (deflate), fixed timestamps so the same source gives the same file. */
function zip(list) {
  const parts = [];
  const central = [];
  let offset = 0;
  const DOS_TIME = 0;
  const DOS_DATE = (2026 - 1980) << 9 | 1 << 5 | 1;
  for (const { name, data } of list) {
    const nameBuf = Buffer.from(name, "utf8");
    const packed = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(DOS_TIME, 10);
    local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, nameBuf, packed);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(8, 10);
    c.writeUInt16LE(DOS_TIME, 12);
    c.writeUInt16LE(DOS_DATE, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(packed.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nameBuf.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf);
    offset += local.length + nameBuf.length + packed.length;
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(list.length, 8);
  end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, centralBuf, end]);
}
