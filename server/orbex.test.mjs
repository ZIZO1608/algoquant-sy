import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-orbex-"));
const KEY = "test-key-that-is-long-enough";
process.env.MT5_FEED_KEY = KEY;
const { addOrbexRoutes, orbexCalendar, orbexCandles, orbexChart, orbexClosed, orbexLive, orbexPrice, orbexTicker, readFeed } = await import("./orbex.mjs");

const M = 60_000;
const minute = () => Math.floor(Date.now() / M) * M;
const history = (name, n = 120, p = 100) => Array.from({ length: n }, (_, i) => `K|${name}|${minute() - (n - 1 - i) * M}|${p}|${p + 1}|${p - 1}|${p}`).join("\n");

test("a market waits for its history, then goes live", () => {
  assert.deepEqual(readFeed(`Q|XAUUSD|100|99|102|98\n${history("XAUUSD", 2)}`).missing, ["XAU"]);
  assert.equal(orbexPrice("XAU"), null);
  assert.deepEqual(readFeed(`Q|XAUUSD|100|99|102|98\n${history("XAUUSD")}`).missing, []);
  assert.equal(orbexCandles("XAU").length, 120);
  assert.deepEqual(orbexTicker("XAU"), { p: 100, o: 99, h: 102, l: 98, qv: null });
  assert.deepEqual(orbexLive(), ["XAU"]);
});

test("the forming candle is replaced, not added", () => {
  readFeed(`Q|XAUUSD|105|99|105|98\nK|XAUUSD|${minute()}|100|106|99|105`);
  assert.equal(orbexCandles("XAU").length, 120);
  assert.equal(orbexCandles("XAU").at(-1)[4], 105);
});

test("unknown markets and broken lines are skipped", () => {
  assert.deepEqual(readFeed("Q|HACK|1|1|1|1\nQ|constructor|1|1|1|1\nQ|EURUSD|-1|1|1|1\nQ|EURUSD|abc|1|1|1\nnonsense").missing, []);
  readFeed(`Q|XAUUSD|105|99|105|98\nK|XAUUSD|${minute()}|100|90|99|105`);
  assert.equal(orbexCandles("XAU").at(-1)[2], 106, "a high below the open is refused");
});

test("prices that stop arriving are dropped, and coming back needs the history again", () => {
  const at = Date.now();
  mock.timers.enable({ apis: ["Date"], now: at + 21_000 });
  assert.equal(orbexPrice("XAU"), null);
  assert.deepEqual(orbexLive(), []);
  assert.deepEqual(readFeed(`Q|XAUUSD|100|99|102|98\n${history("XAUUSD", 2)}`).missing, ["XAU"]);
  mock.timers.reset();
});

test("only the right key gets in", async () => {
  const app = new Hono();
  addOrbexRoutes(app, { limited: () => false, ipOf: () => "x" });
  const body = `Q|EURUSD|1.1|1.09|1.2|1.0\n${history("EURUSD", 120, 2)}`;
  const send = (k, b = body) => app.request("/api/feed/orbex", { method: "POST", headers: { "x-aq-feed-key": k, "content-length": String(b.length) }, body: b });
  assert.equal((await send("wrong")).status, 401);
  assert.equal(orbexPrice("EURUSD"), null);
  const r = await send(KEY);
  assert.equal(await r.text(), "OK");
  assert.equal(orbexPrice("EURUSD"), 1.1);
  assert.equal((await send(KEY, "x".repeat(400_001))).status, 413);
});

const bars = (kind, tf, step, n, end = minute(), p = 100) => Array.from({ length: n }, (_, i) => `${kind}|XAUUSD|${tf}|${end - (n - 1 - i) * step}|${p}|${p + 1}|${p - 1}|${p}`).join("\n");
const live = () => readFeed(`Q|XAUUSD|100|99|102|98\n${history("XAUUSD")}`);

test("a chart asks for its history, then keeps up with its last bars", () => {
  live();
  const H = 60 * M;
  assert.equal(readFeed(bars("B", "H1", H, 3)).bare, true, "last bars without a history");
  assert.equal(orbexChart("XAU", "H1"), null);
  assert.equal(readFeed(bars("H", "H1", H, 300, minute() - H)).bare, false);
  assert.equal(orbexChart("XAU", "H1").length, 300);
  assert.equal(readFeed(bars("B", "H1", H, 3, minute(), 105)).bare, false);
  assert.equal(orbexChart("XAU", "H1").length, 300);
  assert.equal(orbexChart("XAU", "H1").at(-1)[4], 105);
  assert.equal(readFeed(bars("H", "H1", H, 300, minute() - 50 * H)).bare, false);
  assert.equal(readFeed(bars("B", "H1", H, 3)).bare, true, "a hole in the chart");
  readFeed(bars("H", "W1", H, 300));
  assert.equal(orbexChart("XAU", "W1"), null);
});

test("the heatmap's currencies need no candles", () => {
  assert.deepEqual(readFeed("Q|AUDUSD|0.66|0.65|0.67|0.64").missing, []);
  assert.equal(orbexPrice("AUDUSD"), 0.66);
});

test("the calendar replaces the old one only when it is complete", () => {
  const at = Date.now() + 3600_000;
  readFeed(`E|1|${at}|USD|3|250K|180.5K||Nonfarm Payrolls\nE|2|${at}|usd|3||||bad currency\nE|3|${at}|EUR|2|<b>|2.1%|-0.4%|CPI y/y\nZ`);
  assert.deepEqual(orbexCalendar().events, [
    { id: "1", t: at, cur: "USD", impact: 3, actual: "250K", forecast: "180.5K", previous: "", name: "Nonfarm Payrolls" },
    { id: "3", t: at, cur: "EUR", impact: 2, actual: "", forecast: "2.1%", previous: "-0.4%", name: "CPI y/y" },
  ]);
  readFeed(`E|9|${at}|USD|3||||Cut off`);
  assert.equal(orbexCalendar().events.length, 2);
});

test("a market without new candles is closed, and opens with the next one", () => {
  const old = (n, ago) => Array.from({ length: n }, (_, i) => `K|USOIL|${minute() - (ago + n - 1 - i) * M}|70|71|69|70`).join("\n");
  readFeed(`Q|USOIL|70|69|71|69\n${old(60, 120)}`);
  readFeed(`Q|GBPUSD|1.2|1.2|1.3|1.1\n${history("GBPUSD", 60, 2)}`);
  assert.ok(orbexLive().includes("USOIL"), "its last price still shows");
  assert.deepEqual(orbexClosed().filter((s) => s === "USOIL" || s === "GBPUSD"), ["USOIL"]);
  readFeed(`Q|USOIL|70|69|71|69\nK|USOIL|${minute()}|70|71|69|70`);
  assert.ok(!orbexClosed().includes("USOIL"));
  // the sender went silent: that is a lost connection, not a closed market
  mock.timers.enable({ apis: ["Date"], now: Date.now() + 30 * M });
  assert.deepEqual(orbexClosed(), []);
  mock.timers.reset();
});
