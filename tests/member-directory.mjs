import assert from "node:assert/strict";
import test from "node:test";
import { loadAllDirectoryMembers } from "../src/app/dashboard/office/member-directory.js";

test("loads every directory member across pages, including when the API caps each response", async () => {
  const directory = Array.from({ length: 1201 }, (_, index) => ({
    id: `member-${index}`,
  }));
  const offsets = [];

  const result = await loadAllDirectoryMembers(async (from, to) => {
    offsets.push(from);
    return {
      data: directory.slice(from, Math.min(to + 1, from + 127)),
      count: directory.length,
      error: null,
    };
  });

  assert.equal(result.error, null);
  assert.deepEqual(result.data, directory);
  assert.deepEqual(offsets, [0, 127, 254, 381, 508, 635, 762, 889, 1016, 1143]);
});

test("returns directory query errors without reporting a partial list", async () => {
  const error = new Error("query failed");
  const result = await loadAllDirectoryMembers(async () => ({
    data: [{ id: "partial" }],
    count: 2,
    error,
  }));

  assert.deepEqual(result, { data: null, error });
});
