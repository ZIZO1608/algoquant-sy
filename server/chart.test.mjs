import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-chart-"));
const { addChartRoutes, grouped } = await import("./chart.mjs");
const { readFeed } = await import("./orbex.mjs");
const M = 60_000;
const app = new Hono();
addChartRoutes(app, () => false);

test("minutes are grouped into longer bars", () => {
  const at = 1_800_000_000_000 - (1_800_000_000_000 % (5 * M));
  const rows = [[at, 1, 3, 1, 2], [at + M, 2, 5, 2, 4], [at + 4 * M, 4, 4, 0.5, 1], [at + 5 * M, 1, 2, 1, 2]];
  assert.deepEqual(grouped(rows, 5 * M), [[at, 1, 5, 0.5, 1], [at + 5 * M, 1, 2, 1, 2]]);
});

test("the chart comes from Orbex, else from the backup", async () => {
  const real = globalThis.fetch;
  let asked = 0;
  globalThis.fetch = async () => (asked++, Response.json([[1, "1", "2", "0.5", "1.5", "9"]]));
  try {
    const get = async (p) => {
      const r = await app.request(p);
      return [r.status, await r.json()];
    };
    const [, b] = await get("/api/chart/BTCUSDT?tf=H1");
    assert.deepEqual(b, { source: "Binance", live: true, candles: [[1, 1, 2, 0.5, 1.5]] });
    await get("/api/chart/BTCUSDT?tf=H1");
    assert.equal(asked, 1, "the backup is fetched once for everyone");
    const now = Math.floor(Date.now() / M) * M;
    const lines = (k, n) => Array.from({ length: n }, (_, i) => `${k}|${now - (n - 1 - i) * M}|5|6|4|5`).join("\n");
    readFeed(`Q|BTCUSD|5|5|6|4\n${lines("K|BTCUSD", 20)}\n${lines("H|BTCUSD|M1", 20)}`);
    const [, o] = await get("/api/chart/BTCUSDT?tf=M1");
    assert.equal(o.source, "Orbex");
    assert.equal(o.candles.length, 20);
    assert.equal((await get("/api/chart/AUDUSD"))[0], 404);
    assert.equal((await get("/api/chart/BTCUSDT?tf=W1"))[0], 404);
    assert.deepEqual((await get("/api/calendar"))[1], { events: null });
  } finally {
    globalThis.fetch = real;
  }
});
