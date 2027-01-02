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
// bitcoin: the 4-hour chart rises, the daily one falls
const stateView = (id) => ({ studied: true, good: 1, buys: 1, sells: 0, held: [], regime: { id } });
db.prepare("INSERT INTO signal_state (symbol, state, updated_at) VALUES (?, ?, ?)").run("BTCUSD", JSON.stringify({ at, last: 1, open: true, tf: {}, view: { H4: stateView("up"), D1: stateView("down") } }), at);
const cols = db.prepare("PRAGMA table_info(indicator_study)").all();
const row = { symbol: "XAUUSD", tf: "H1", summary: JSON.stringify({ ind: { sma: [w(4), w(9), w(6), { w: { ...good, "3M": [5, 1, -2] } }] } }), trades: "{}", updated_at: at };
const used = cols.filter((c) => c.name in row || (c.notnull && c.dflt_value === null));
db.prepare(`INSERT INTO indicator_study (${used.map((c) => c.name).join(", ")}) VALUES (${used.map(() => "?").join(", ")})`).run(...used.map((c) => row[c.name] ?? ""));

const { addSignalRoutes, boardView, capDayTrades, createOpportunity, leanSide, levelHit, opportunitiesView, outcome, summaryView, watchLevels } = await import("./signals.mjs");
const gold = (v = summaryView()) => v.day.find((r) => r.id === "XAUUSD");

test("a side needs 60% of the indicators", () => {
  assert.deepEqual([leanSide(4, 4), leanSide(5, 3), leanSide(6, 4), leanSide(4, 6), leanSide(8, 6), leanSide(6, 6), leanSide(0, 0)], [0, 1, 1, -1, 0, 0, 0]);
});

test("the direction counts only settings that made money, strongest first, with the price of their signal", () => {
  const { lean, opps } = gold();
  assert.deepEqual([lean.side, lean.buys, lean.sells, opps.length], [1, 2, 1, 0]);
  assert.deepEqual(lean.top.map((x) => [x.side, x.p]), [[1, 3580], [1, 3590]]);
});

test("a market without data has no direction", () => {
  const r = summaryView().day.find((x) => x.id === "ETHUSD");
  assert.deepEqual([r.dataStatus, r.lean.side, r.lean.buys], ["unavailable", 0, 0]);
});

test("a draft stays private, a published one is first with its levels, and they are locked after the free days", async () => {
  const o = { symbol: "GBPUSD", tf: "H4", side: 1, entry: 1.27, stop: 1.26, target: 1.29 };
  createOpportunity(o, { status: "draft" });
  assert.ok([...summaryView().day, ...summaryView().swing].every((r) => !r.opps.length));
  createOpportunity({ ...o, tf: "H1" });
  assert.equal(summaryView().day[0].id, "GBPUSD");
  assert.equal(summaryView().day[0].opps[0].entry, 1.27);
  const app = new Hono();
  addSignalRoutes(app, { tooMany: () => false, accessOf: () => ({ full: false }) });
  const row = (await (await app.request("/api/summary")).json()).day[0];
  assert.ok(row.lean.top.every((x) => x.p === null), "a signal's price would give the entry away");
  const locked = row.opps[0];
  assert.deepEqual([locked.side, locked.entry, locked.stop, locked.target, locked.locked], [1, null, null, null, true]);
});

test("the two styles never mix: each list has only its own signals, and one answer per market", () => {
  const row = (mode, id) => summaryView()[mode].find((r) => r.id === id);
  // gold only has hourly signals in this test, so the long-term list has nothing to say about it
  assert.deepEqual([row("day", "XAUUSD").lean.side, row("swing", "XAUUSD").lean.side, row("swing", "XAUUSD").lean.buys], [1, 0, 0]);
  assert.equal(row("swing", "GBPUSD").opps.length, 0);
  createOpportunity({ symbol: "EURUSD", tf: "H1", side: 1, entry: 1.1, stop: 1.09, target: 1.12 });
  createOpportunity({ symbol: "EURUSD", tf: "H4", side: -1, entry: 1.1, stop: 1.12, target: 1.07 });
  createOpportunity({ symbol: "EURUSD", tf: "D1", side: 1, entry: 1.1, stop: 1.05, target: 1.2 });
  assert.deepEqual(row("day", "EURUSD").opps.map((o) => [o.tf, o.side]), [["H1", 1]]);
  assert.deepEqual([row("swing", "EURUSD").opps.map((o) => o.tf), row("swing", "EURUSD").more.map((o) => o.tf)], [["D1"], ["H4"]]);
});

test("a day trade is followed for a day, and each style has its own record", () => {
  const o = db.prepare("SELECT * FROM opportunities WHERE symbol = 'EURUSD' AND tf = 'H1'").get();
  assert.equal(Math.round((Date.parse(o.expires_at) - Date.parse(o.opened_at)) / 3600_000), 24);
  db.prepare("UPDATE opportunities SET status = 'stop', result_pct = -1, closed_at = ? WHERE id = ?").run(new Date().toISOString(), o.id);
  const { records, record, past } = opportunitiesView();
  assert.deepEqual([records.day.n, records.day.stop, records.swing.n, record.n, past.length], [1, 1, 0, 1, 1]);
});

test("a day trade opened under the old two days ends after one, whatever the price did later", () => {
  createOpportunity({ symbol: "US30", tf: "H1", side: -1, entry: 100, stop: 110, target: 80 });
  const get = () => db.prepare("SELECT * FROM opportunities WHERE symbol = 'US30'").get();
  const H = 3600_000, opened = Date.now() - 41 * H;
  db.prepare("UPDATE opportunities SET opened_at = ?, expires_at = ? WHERE id = ?").run(new Date(opened).toISOString(), new Date(opened + 48 * H).toISOString(), get().id);
  capDayTrades();
  assert.equal(Date.parse(get().expires_at) - opened, 24 * H);
  // the stop is only touched in hour 30
  const t = Array.from({ length: 41 }, (_, i) => opened + i * H);
  const r = outcome(get(), { t, h: t.map((_, i) => (i === 30 ? 120 : 101)), l: t.map(() => 95), c: t.map((_, i) => 100 - i / 10) });
  assert.deepEqual([r.status, r.price, r.t], ["expired", 97.7, opened + 24 * H]);
});

test("the state next to a trade comes from that trade's own chart", () => {
  const row = () => boardView("swing").rows.find((r) => r.id === "BTCUSD");
  assert.equal(row().regime.id, "down");
  createOpportunity({ symbol: "BTCUSD", tf: "H4", side: 1, entry: 1, stop: 0.9, target: 1.2 });
  assert.equal(row().regime.id, "up");
});

test("a stop reached between two checks shows at once, stays, and the trade is still open until the check", async () => {
  assert.deepEqual([levelHit({ side: 1, stop: 9, target: 12 }, 9), levelHit({ side: 1, stop: 9, target: 12 }, 10), levelHit({ side: -1, stop: 11, target: 8 }, 11.5), levelHit({ side: -1, stop: 11, target: 8 }, 7)], ["stop", null, "stop", "target"]);
  const o = createOpportunity({ symbol: "XAGUSD", tf: "H1", side: 1, entry: 40, stop: 39, target: 42, px: "orbex" });
  const silver = () => summaryView().day.find((r) => r.id === "XAGUSD").opps[0];
  const asked = [];
  const price = (p) => watchLevels(async (s, px) => (s === "XAGUSD" ? (asked.push(px), p) : Promise.reject(new Error("no price"))));
  await price(40.5);
  assert.equal(silver().reached, null);
  await price(38.9);
  await price(40.5);
  assert.deepEqual([silver().id, silver().status, silver().reached], [o.id, "open", "stop"]);
  assert.deepEqual(asked, ["orbex", "orbex"], "its own price source, and not asked again once it is marked");
  db.prepare("UPDATE opportunities SET status = 'stop' WHERE id = ?").run(o.id);
  assert.equal(opportunitiesView().past.find((x) => x.id === o.id)?.reached ?? null, null);
});
