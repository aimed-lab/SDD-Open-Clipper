// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
// A small stand-in for the chrome.* APIs the Clipper's libraries use, for tests in Node.

function area() {
  let data = {};
  return {
    async get(keys) {
      if (keys == null) return structuredClone(data);
      const list = Array.isArray(keys) ? keys : [keys];
      const out = {};
      for (const k of list) if (k in data) out[k] = structuredClone(data[k]);
      return out;
    },
    async set(obj) {
      for (const [k, v] of Object.entries(obj)) data[k] = structuredClone(v);
    },
    async remove(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) delete data[k];
    },
    async clear() {
      data = {};
    },
    _dump: () => data,
  };
}

export function installChrome() {
  const chrome = {
    storage: { local: area(), session: area(), onChanged: { addListener() {} } },
    runtime: { getManifest: () => ({ version: "0.1.0-test" }), id: "test" },
  };
  globalThis.chrome = chrome;
  return chrome;
}
