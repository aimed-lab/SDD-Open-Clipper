// SPDX-FileCopyrightText: 2026 Medeolinx, LLC
// SPDX-License-Identifier: Apache-2.0
import { beforeEach, describe, expect, it } from "vitest";
import { installChrome } from "./chrome-mock.js";
import { all, edit, enqueue } from "../src/lib/queue.js";

const op = (key) => /** @type {const} */ ({ op: "folder.create", key, id: `id-${key}`, name: key, parent: null });

beforeEach(() => installChrome());

describe("the list of changes", () => {
  it("keeps them in the order they were made, with what's said about each", async () => {
    await enqueue([op("a"), op("b")]);
    await enqueue([op("c")], () => ({ auto: true }));
    expect((await all()).map((e) => [e.key, e.label])).toEqual([["a", {}], ["b", {}], ["c", { auto: true }]]);
  });

  it("is changed in place", async () => {
    await enqueue([op("a"), op("b")]);
    await edit((entries) => void entries.shift());
    expect((await all()).map((e) => e.key)).toEqual(["b"]);
  });

  it("is safe to change from two places at once", async () => {
    await Promise.all(Array.from({ length: 20 }, (_, i) => enqueue([op(`k${i}`)])));
    expect(await all()).toHaveLength(20);
  });
});
