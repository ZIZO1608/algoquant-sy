import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Hono } from "hono";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-summary-"));
const { db } = await import("./db.mjs");
await import("./indicators.mjs");

// gold as the hourly check stores it: SMA settings 0 and 1 say buy, 2 says sell; setting 3 says sell but lost money
const good = { "3M": [5, 3, 1], "6M": [9, 5, 3], "1Y": [20, 11, 8, 1.5] };
const w = (net) => ({ w: { ...good, "1Y": [20, 11, net, 1.5] } });
const at = new Date().toISOString();
db.exec("CREATE TABLE IF NOT EXISTS signal_state (symbol TEXT PRIMARY KEY, state TEXT NOT NULL, updated_at TEXT NOT NULL)");
db.prepare("INSERT INTO signal_state (symbol, state, updated_at) VALUES (?, ?, ?)").run(
  "XAUUSD", JSON.stringify({ at, last: 3600, open: true, tf: { H1: { sma: [[1, 1000, 3590], [1, 2000, 3580], [-1, 3000, 3610], [-1, 4000, 3620]] } }, view: { H1: { studied: true, good: 3, buys: 2, sells: 1, held: [] } } }), at,
);
const cols = db.prepare("PRAGMA table_info(indicator_study)").all();
const row = { symbol: "XAUUSD", tf: "H1", summary: JSON.stringify({ ind: { sma: [w(4), w(9), w(6), { w: { ...good, "3M": [5, 1, -2] } }] } }), trades: "{}", updated_at: at };
const used = cols.filter((c) => c.name in row || (c.notnull && c.dflt_value === null));
db.prepare(`INSERT INTO indicator_study (${used.map((c) => c.name).join(", ")}) VALUES (${used.map(() => "?").join(", ")})`).run(...used.map((c) => row[c.name] ?? ""));

const { addSignalRoutes, createOpportunity, leanSide, summaryView } = await import("./signals.mjs");
const gold = (v = summaryView()) => v.rows.find((r) => r.id === "XAUUSD");

test("a side needs 60% of the indicators", () => {
  assert.deepEqual([leanSide(6, 4), leanSide(4, 6), leanSide(8, 6), leanSide(6, 6), leanSide(0, 0)], [1, -1, 0, 0, 0]);
});

test("the direction counts only settings that made money, strongest first, with the price of their signal", () => {
  const { lean, opps } = gold();
  assert.deepEqual([lean.side, lean.buys, lean.sells, opps.length], [1, 2, 1, 0]);
  assert.deepEqual(lean.top.map((x) => [x.side, x.p]), [[1, 3580], [1, 3590]]);
});

test("a market without data has no direction", () => {
  const r = summaryView().rows.find((x) => x.id === "ETHUSD");
  assert.deepEqual([r.dataStatus, r.lean.side, r.lean.buys], ["unavailable", 0, 0]);
});

test("a draft stays private, a published one is first with its levels, and they are locked after the free days", async () => {
  const o = { symbol: "GBPUSD", tf: "H4", side: 1, entry: 1.27, stop: 1.26, target: 1.29 };
  createOpportunity(o, { status: "draft" });
  assert.ok(summaryView().rows.every((r) => !r.opps.length));
  createOpportunity({ ...o, tf: "H1" });
  assert.equal(summaryView().rows[0].id, "GBPUSD");
  assert.equal(summaryView().rows[0].opps[0].entry, 1.27);
  const app = new Hono();
  addSignalRoutes(app, { tooMany: () => false, accessOf: () => ({ full: false }) });
  const locked = (await (await app.request("/api/summary")).json()).rows[0].opps[0];
  assert.deepEqual([locked.side, locked.entry, locked.stop, locked.target, locked.locked], [1, null, null, null, true]);
});
