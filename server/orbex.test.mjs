import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";

const KEY = "test-key-that-is-long-enough";
process.env.MT5_FEED_KEY = KEY;
const { addOrbexRoutes, orbexCandles, orbexLive, orbexPrice, orbexTicker, readFeed } = await import("./orbex.mjs");

const M = 60_000;
const minute = () => Math.floor(Date.now() / M) * M;
const history = (name, n = 120, p = 100) => Array.from({ length: n }, (_, i) => `K|${name}|${minute() - (n - 1 - i) * M}|${p}|${p + 1}|${p - 1}|${p}`).join("\n");

test("a market waits for its history, then goes live", () => {
  assert.deepEqual(readFeed(`Q|XAUUSD|100|99|102|98\n${history("XAUUSD", 2)}`), ["XAU"]);
  assert.equal(orbexPrice("XAU"), null);
  assert.deepEqual(readFeed(`Q|XAUUSD|100|99|102|98\n${history("XAUUSD")}`), []);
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
  assert.deepEqual(readFeed("Q|HACK|1|1|1|1\nQ|constructor|1|1|1|1\nQ|EURUSD|-1|1|1|1\nQ|EURUSD|abc|1|1|1\nnonsense"), []);
  readFeed(`Q|XAUUSD|105|99|105|98\nK|XAUUSD|${minute()}|100|90|99|105`);
  assert.equal(orbexCandles("XAU").at(-1)[2], 106, "a high below the open is refused");
});

test("prices that stop arriving are dropped, and coming back needs the history again", () => {
  const at = Date.now();
  mock.timers.enable({ apis: ["Date"], now: at + 21_000 });
  assert.equal(orbexPrice("XAU"), null);
  assert.deepEqual(orbexLive(), []);
  assert.deepEqual(readFeed(`Q|XAUUSD|100|99|102|98\n${history("XAUUSD", 2)}`), ["XAU"]);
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
  assert.equal((await send(KEY, "x".repeat(200_001))).status, 413);
});
