import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-brief-"));
const { edgeOf } = await import("./brief.mjs");

test("a side has the edge only with enough markets behind it", () => {
  assert.equal(edgeOf(0, 2, 11), "mixed"); // 2 of 11 said "Sellers have the edge" before
  assert.equal(edgeOf(0, 4, 11), "down");
  assert.equal(edgeOf(6, 1, 11), "up");
  assert.equal(edgeOf(5, 4, 11), "mixed"); // split
  assert.equal(edgeOf(0, 0, 11), "mixed");
});
