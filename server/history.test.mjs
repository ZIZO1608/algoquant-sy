import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-history-"));
const { readFeed } = await import("./orbex.mjs");
const { barsOf, historyMissing, sourceOf } = await import("./history.mjs");
const { createOpportunity, outcome } = await import("./signals.mjs");
const { db } = await import("./db.mjs");
const { INSTRUMENTS } = await import("./indicators.mjs");

const MIN = 60_000, H = 60 * MIN, D = 24 * H;
const STEP = { M5: 5 * MIN, H1: H, D1: D };
const gold = INSTRUMENTS[0];
const lines = (kind, tf, n, { p = 100, back = 0 } = {}) => {
  const end = Math.floor(Date.now() / STEP[tf]) * STEP[tf] - back * STEP[tf];
  return Array.from({ length: n }, (_, i) => `${kind}|XAUUSD|${tf}|${end - (n - 1 - i) * STEP[tf]}|${p}|${p + 1}|${p - 1}|${p}`).join("\n");
};

test("the tests use Yahoo until all of Orbex's history is there", async () => {
  assert.equal(sourceOf("XAUUSD"), "yahoo");
  for (const tf of ["H1", "D1", "M5"]) readFeed(lines("H", tf, 300));
  assert.equal(historyMissing(), true);
  readFeed(`${lines("D", "H1", 1500)}\nY|XAUUSD|H1`);
  readFeed(`${lines("D", "D1", 1500)}\nY|XAUUSD|D1`);
  assert.equal(sourceOf("XAUUSD"), "yahoo");
  readFeed(`${lines("D", "M5", 1500)}\nY|XAUUSD|M5\nY|HACK|M5\nY|XAUUSD|W1`);
  assert.equal(sourceOf("XAUUSD"), "orbex");
  assert.equal(historyMissing(), false);
});

test("only closed bars, and longer ones built from shorter", async () => {
  const h1 = await barsOf(gold, "H1");
  assert.equal(h1.t.length, 1499, "the forming hour is left out");
  assert.ok(h1.t.at(-1) + H <= Date.now());
  assert.equal((await barsOf(gold, "H1", { span: 10 * D })).t.length, 239);
  const m30 = await barsOf(gold, "M30");
  assert.ok(m30.t.every((t, i) => t % (30 * MIN) === 0 && (!i || t > m30.t[i - 1])));
  assert.ok(m30.t.length >= 249 && m30.t.length <= 251);
  assert.ok((await barsOf(gold, "H4")).t.every((t) => t % (4 * H) === 0));
});

test("a history that arrived with a piece missing isn't used", () => {
  const silver = (s) => s.replaceAll("XAUUSD", "XAGUSD");
  for (const tf of ["D1", "M5"]) readFeed(silver(`${lines("H", tf, 300)}\n${lines("D", tf, 1500)}\nY|XAUUSD|${tf}`));
  readFeed(silver(`${lines("H", "H1", 300)}\n${lines("D", "H1", 1500, { back: 1500 })}\nY|XAUUSD|H1`));
  assert.equal(sourceOf("XAGUSD"), "yahoo");
  assert.equal(historyMissing(), true);
  readFeed(silver(`${lines("D", "H1", 3000)}\nY|XAUUSD|H1`));
  assert.equal(sourceOf("XAGUSD"), "orbex");
  assert.equal(historyMissing(), false);
});

test("the last bars keep it current; a hole asks for the history again", () => {
  readFeed(lines("B", "H1", 3, { p: 105 }));
  assert.equal(historyMissing(), false);
  const real = Date.now;
  try {
    // two weeks of silence, then 300 hourly bars that don't reach back to the old ones
    Date.now = () => real() + 20 * D;
    assert.equal(sourceOf("XAUUSD"), "yahoo");
    readFeed(lines("B", "H1", 3));
    assert.equal(historyMissing(), false, "three bars say nothing yet");
    readFeed(lines("H", "H1", 300));
    assert.equal(historyMissing(), true);
    assert.equal(sourceOf("XAUUSD"), "yahoo");
  } finally {
    Date.now = real;
  }
});

test("an opportunity remembers which prices it was made with", () => {
  const o = { symbol: "XAUUSD", tf: "H1", side: 1, entry: 100, stop: 95, target: 110 };
  const px = (id) => db.prepare("SELECT px FROM opportunities WHERE id = ?").get(id).px;
  assert.equal(px(createOpportunity({ ...o, px: "orbex" }).id), "orbex");
  assert.equal(px(createOpportunity({ ...o, tf: "H4" }).id), "yahoo");
  const at = Date.now();
  assert.equal(outcome({ ...o, opened_at: new Date(at - 2 * H).toISOString(), expires_at: new Date(at + D).toISOString() }, { t: [at - H], h: [111], l: [99], c: [110] }).status, "target");
});
