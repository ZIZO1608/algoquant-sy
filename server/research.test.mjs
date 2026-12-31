// node --test server/research.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Hono } from "hono";

const KEY = "test-key-0123456789-abcdef";
process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-research-"));
process.env.AQRE_KEY = KEY;
const { addResearchAdminRoutes, addResearchRoutes, checkModels, hasModels, readEngineNews } = await import("./research.mjs");
const { db, getSettings, setSetting } = await import("./db.mjs");
const { readFeed } = await import("./orbex.mjs");

let asked = [];
let answer = () => [200, { ok: 1 }];
const engine = createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d)).on("end", () => {
    asked.push({ url: req.url, key: req.headers["x-aqre-key"], body: body ? JSON.parse(body) : null });
    const [status, j] = answer(req.url);
    res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(j));
  });
});
const app = new Hono();
const log = [];
const admin = new Hono();
admin.use("*", async (c, next) => (c.set("role", "trading"), next()));
addResearchRoutes(app, { limited: () => false, ipOf: () => "1.1.1.1" });
addResearchAdminRoutes(admin, { audit: (_, ...a) => log.push(a) });
app.route("/api/admin", admin);
const get = async (path, headers) => {
  const r = await app.request(path, { headers });
  return [r.status, await r.json()];
};
const post = async (path, body) => {
  const r = await app.request(path, { method: "POST", body: JSON.stringify(body) });
  return [r.status, await r.json()];
};
const WINNER = "/api/v1/winners?mode=long&symbol=XAUUSD&indicator=RSI";

before(() => new Promise((ok) => engine.listen(0, "127.0.0.1", () => ((process.env.AQRE_URL = `http://127.0.0.1:${engine.address().port}/`), ok()))));
after(() => engine.close());

test("visitors get nothing until the section is switched on", async () => {
  assert.equal((await get(WINNER))[0], 404);
  assert.equal(asked.length, 0);
  setSetting("feature_quant", "1");
  assert.deepEqual(await get(WINNER), [200, { ok: 1 }]);
  assert.deepEqual(asked, [{ url: "/v1/winners?mode=long&symbol=XAUUSD&indicator=RSI", key: KEY, body: null }]);
  await get(WINNER);
  assert.equal(asked.length, 1, "a few seconds of answers are shared");
});

test("only listed questions and clean values reach the engine", async () => {
  asked = [];
  for (const p of ["/api/v1/admin/overview", "/api/v1/runs", "/api/v1/winners", "/api/v1/winners?mode=long&symbol=X%26a%3D1&indicator=RSI", "/api/v1/signals/evt-1%2F..", "/api/v1/signals/1", "/api/v1/series?winner_version=../admin"])
    assert.ok([400, 404].includes((await app.request(p)).status), p);
  assert.equal(asked.length, 0);
  await get(`${WINNER.replace("long", "scalp")}&actor=x&limit=9`);
  assert.equal(asked[0].url, "/v1/winners?mode=scalp&symbol=XAUUSD&indicator=RSI");
});

test("an engine that is down says so without details, and is asked again", async () => {
  answer = () => [500, { detail: "Traceback secret" }];
  const url = WINNER.replace("RSI", "MACD");
  assert.deepEqual(await get(url), [503, { error: "unavailable" }]);
  answer = () => [200, { ok: 2 }];
  assert.deepEqual(await get(url), [200, { ok: 2 }]);
});

test("the admin's actions carry the signed-in admin and are logged once they worked", async () => {
  asked = [];
  answer = () => [200, { ok: true }];
  assert.equal((await post("/api/admin/research/winners", { version: "rsi-1", action: "publish", actor: "someone else" }))[0], 200);
  assert.deepEqual(asked[0].body, { version: "rsi-1", action: "publish", actor: "trading" });
  assert.deepEqual(log, [["research.publish", "rsi-1"]]);
  answer = () => [409, { detail: "Still to be decided by the owner: min_events." }];
  assert.deepEqual(await post("/api/admin/research/winners", { version: "rsi-1", action: "publish" }), [409, { error: "Still to be decided by the owner: min_events." }]);
  assert.equal(log.length, 1);
  answer = () => [401, { detail: "key" }];
  const [status, j] = await get("/api/admin/research/overview");
  assert.equal(status, 503, "never 401: the admin page would sign out");
  assert.match(j.error, /AQRE_KEY/);
});

test("prices for the engine need the key and Orbex's whole history", async () => {
  const url = "/api/engine/bars/XAUUSD?base=H1&provider=orbex";
  assert.equal((await get(url))[0], 401);
  assert.equal((await get(url, { "X-AQRE-Key": `${KEY}x` }))[0], 401);
  const h = { "X-AQRE-Key": KEY };
  assert.equal((await get(url, h))[0], 409);
  assert.equal((await get("/api/engine/bars/NOPE?base=H1", h))[0], 400);
  assert.equal((await get("/api/engine/bars/XAUUSD?base=M1", h))[0], 400);
  const STEP = { M5: 300_000, H1: 3600_000, D1: 86400_000 };
  for (const [tf, step] of Object.entries(STEP)) {
    const end = Math.floor(Date.now() / step) * step;
    readFeed([...Array.from({ length: 1500 }, (_, i) => `D|XAUUSD|${tf}|${end - (1499 - i) * step}|100|101|99|100`), `Y|XAUUSD|${tf}`].join("\n"));
  }
  const [status, { rows }] = await get(url, h);
  assert.equal(status, 200);
  assert.equal(rows.length, 1500);
  assert.ok(rows.at(-1)[0] + 3600_000 > Date.now(), "the forming candle is there");
  assert.deepEqual(rows[0].slice(1), [100, 101, 99, 100]);
  assert.equal((await get(`${url}&from=${rows.at(-3)[0]}`, h))[1].rows.length, 3);
});

test("the engine's news become notifications, each once", async () => {
  const b = { symbol: "XAUUSD", indicator: "RSI", timeframe: "H6", finished: 30, average_r: 0.05, expected_r: 0.077 };
  const all = [{ id: 1, kind: "trial_started", body: b }, { id: 2, kind: "something new", body: {} }, { id: 3, kind: "trial_ready", body: b }];
  answer = (url) => [200, { last: all.length, news: all.filter((n) => n.id > Number(url.split("after=")[1])) }];
  const inbox = () => db.prepare("SELECT title, body, site FROM notifications WHERE type = 'research' ORDER BY id").all();
  await readEngineNews();
  await readEngineNews();
  assert.deepEqual(inbox().map((n) => n.title), ["XAUUSD RSI H6 passed the study", "XAUUSD RSI H6: 30 finished trades"]);
  assert.match(inbox()[1].body, /\+0\.050 R per trade, \+0\.077 R in the study/);
  assert.equal(inbox()[0].site, "trading");
  all.length = 1; // a new database starts counting from the beginning
  await readEngineNews();
  assert.equal(inbox().length, 3);
  assert.equal(getSettings().aqre_news, "1");
  answer = () => [404, { detail: "Not Found" }];
  await assert.rejects(readEngineNews());
  assert.equal(getSettings().aqre_news, "1", "an older engine changes nothing");
});

test("the menu has Tested models only while a visitor would find one", async () => {
  setSetting("feature_quant", "1");
  let won = false;
  answer = (url) => [200, url.startsWith("/v1/symbols") ? { symbols: [{ id: "XAUUSD" }] } : { indicators: [{ id: "RSI", status: "NO_ELIGIBLE" }, { id: "MACD", status: won && url.includes("mode=long") ? "APPROVED" : "NO_ELIGIBLE" }] }];
  await checkModels();
  assert.equal(hasModels(), false);
  won = true;
  await checkModels();
  assert.equal(hasModels(), true);
  answer = () => [500, {}];
  await assert.rejects(checkModels());
  assert.equal(hasModels(), true, "an engine that doesn't answer changes nothing");
  setSetting("feature_quant", "0");
  await checkModels();
  assert.equal(hasModels(), false);
});
