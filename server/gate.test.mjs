import { test } from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";

// signals.mjs opens the database on import: give it a throwaway folder
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-gate-"));
const { gate } = await import("./signals.mjs");

// a setting as the hourly check sees it: 1-year [trades, wins, net], the older 9 months, and results by regime
const setting = (o = {}) => ({ y: [30, 15, 8], old: [20, 10, 5], reg: { up: [8, 5, 4], range: [6, 2, -1] }, ...o });
const up = { id: "up" };

test("a signal that passes every check is shown", () => {
  const g = gate([setting()], up, 0.0003, true);
  assert.equal(g.why, null);
  assert.equal(g.pass.length, 1);
  assert.deepEqual(
    { fresh: g.checks.fresh, enough: g.checks.enough, outOfSample: g.checks.outOfSample, costs: g.checks.costs, suitable: g.checks.suitable },
    { fresh: true, enough: true, outOfSample: true, costs: true, suitable: true },
  );
  assert.equal(g.checks.cost, 0.03);
});

test("a closed market shows nothing", () => {
  assert.equal(gate([setting()], up, 0.0003, false).why, "closed");
});

test("a setting that lost money in the older 9 months is held back (out of sample)", () => {
  assert.equal(gate([setting({ old: [20, 6, -3] })], up, 0.0003, true).why, "oos");
  assert.equal(gate([setting({ old: [4, 3, 2] })], up, 0.0003, true).why, "oos", "too few older trades");
});

test("a setting that lost money in today's regime is held back", () => {
  assert.equal(gate([setting()], { id: "range" }, 0.0003, true).why, "regime");
  assert.equal(gate([setting()], { id: "volatile" }, 0.0003, true).why, "regime", "no trades in that regime");
  assert.equal(gate([setting()], null, 0.0003, true).why, "regime", "regime unknown");
});

test("only the settings that passed are kept as reasons", () => {
  const g = gate([setting(), setting({ old: [20, 5, -2] }), setting({ reg: { up: [9, 2, -6] } })], up, 0.0003, true);
  assert.equal(g.why, null);
  assert.equal(g.pass.length, 1);
});

test("results from before the regime study are not trusted", () => {
  assert.equal(gate([{ y: [30, 15, 8] }], up, 0.0003, true).why, "study");
});
