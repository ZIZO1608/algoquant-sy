// node --test server/accounts.test.mjs
// Accounts over HTTP, on a temporary database and without SMTP.
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-accounts-"));
for (const k of ["SMTP_USER", "SMTP_PASS"]) process.env[k] = "";
const { Hono } = await import("hono");
const { createHash, randomBytes } = await import("node:crypto");
const { db } = await import("./db.mjs");
const { addProfileRoutes } = await import("./profile.mjs");
const { addAccountRoutes, MIN_PASSWORD } = await import("./accounts.mjs");
const { TERMS_VERSION } = await import("./submissions.mjs");

const app = new Hono();
addProfileRoutes(app, { tooMany: () => false });
addAccountRoutes(app, { limited: () => false, ipOf: () => "test", clean: (v, n) => String(v ?? "").trim().slice(0, n) });

/** A browser: keeps its cookies between requests. */
function browser(jar = {}) {
  const call = async (method, path, body, headers = { "Content-Type": "application/json" }) => {
    const r = await app.request(path, { method, headers: { ...headers, cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ") }, body: body ? JSON.stringify(body) : undefined });
    for (const s of r.headers.getSetCookie()) {
      const [k, v] = s.split(";")[0].split("=");
      if (v) jar[k] = v;
      else delete jar[k];
    }
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { jar, get: (p) => call("GET", p), post: (p, b = {}) => call("POST", p, b), raw: call };
}
let n = 0;
const person = (more = {}) => ({ name: "Test", email: `person${++n}@example.com`, password: "long-enough-password", terms: TERMS_VERSION, lang: "ar", ...more });
const GOLD = { kind: "market", ref: "XAUUSD", on: true };
const count = () => db.prepare("SELECT COUNT(*) AS n FROM accounts").get().n;
/** A browser that saved a favourite before accounts were needed for it. */
function oldBrowser(ref) {
  const token = randomBytes(32).toString("base64url");
  const at = new Date().toISOString();
  const id = db.prepare("INSERT INTO profiles (token_hash, lang, created_at, seen_at, trial_from) VALUES (?, 'ar', ?, ?, ?)").run(createHash("sha256").update(token).digest("hex"), at, at, at).lastInsertRowid;
  db.prepare("INSERT INTO favorites (profile_id, kind, ref, created_at) VALUES (?, 'market', ?, ?)").run(id, ref, at);
  return browser({ aq_p: token });
}

test("sign-up signs in, and no password or token is stored as it is", async () => {
  const b = browser();
  const p = person();
  const r = await b.post("/api/account/signup", p);
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.signedIn, r.body.email, r.body.verified, r.body.termsDue], [true, p.email, false, false]);
  assert.equal((await b.get("/api/account/me")).body.signedIn, true);
  assert.equal((await browser().get("/api/account/me")).body.signedIn, false);
  const row = db.prepare("SELECT password_hash FROM accounts WHERE email = ?").get(p.email);
  assert.ok(!row.password_hash.includes(p.password));
  assert.equal(db.prepare("SELECT 1 FROM account_sessions WHERE token_hash = ?").get(b.jar.aq_a), undefined);
});

test("sign-up refuses another terms version, a short password, a bad email and no name", async () => {
  const before = count();
  for (const [more, error] of [[{ terms: "2020-01-01" }, "terms"], [{ terms: undefined }, "terms"], [{ password: "x".repeat(MIN_PASSWORD - 1) }, "password"], [{ email: "not-an-email" }, "email"], [{ name: " " }, "name"]]) {
    const r = await browser().post("/api/account/signup", person(more));
    assert.deepEqual([r.status, r.body.error], [400, error]);
  }
  assert.equal(count(), before);
});

test("an email has one account, however it is typed", async () => {
  const p = person();
  await browser().post("/api/account/signup", p);
  const before = count();
  const r = await browser().post("/api/account/signup", { ...p, email: p.email.toUpperCase(), password: "another-long-password" });
  assert.deepEqual([r.status, r.body.error], [409, "taken"]);
  assert.equal(count(), before);
});

test("login: the right password only, the same answer for an unknown email, and logout ends it", async () => {
  const p = person();
  await browser().post("/api/account/signup", p);
  const b = browser();
  const wrong = await b.post("/api/account/login", { ...p, password: "not-the-password" });
  const nobody = await b.post("/api/account/login", { ...p, email: "nobody@example.com" });
  assert.deepEqual([wrong.status, wrong.body], [401, { error: "wrong" }]);
  assert.deepEqual([nobody.status, nobody.body], [wrong.status, wrong.body]);
  assert.equal((await b.post("/api/account/login", p)).status, 200);
  const session = { ...b.jar };
  await b.post("/api/account/logout");
  assert.equal((await b.get("/api/account/me")).body.signedIn, false);
  assert.equal((await browser(session).get("/api/account/me")).body.signedIn, false, "the old cookie is dead too");
});

test("a blocked account can't sign in, and its open session stops", async () => {
  const p = person();
  const b = browser();
  await b.post("/api/account/signup", p);
  db.prepare("UPDATE accounts SET blocked_at = ? WHERE email = ?").run(new Date().toISOString(), p.email);
  assert.equal((await b.get("/api/account/me")).body.signedIn, false);
  assert.equal((await browser().post("/api/account/login", p)).status, 403);
});

test("a post that isn't JSON is refused", async () => {
  const r = await browser().raw("POST", "/api/account/login", person(), { "Content-Type": "text/plain" });
  assert.equal(r.status, 415);
});

test("a guest can't save a favourite or an alert; browsing the desk is fine", async () => {
  const b = browser();
  const fav = await b.post("/api/my/favorite", GOLD);
  assert.deepEqual([fav.status, fav.body.error], [401, "sign_in"]);
  const alert = await b.post("/api/my/alerts", { kind: "price", symbol: "XAUUSD", price: 4000, dir: "above" });
  assert.deepEqual([alert.status, alert.body.error], [401, "sign_in"]);
  assert.equal((await b.get("/api/my/desk")).status, 200);
});

test("the desk is the account's, on every device", async () => {
  const p = person();
  const phone = browser();
  await phone.post("/api/account/signup", p);
  assert.equal((await phone.post("/api/my/favorite", GOLD)).status, 200);
  assert.equal((await phone.post("/api/my/alerts", { kind: "price", symbol: "XAUUSD", price: 4000, dir: "above" })).status, 200);
  const laptop = browser();
  await laptop.post("/api/account/login", p);
  const { body } = await laptop.get("/api/my/desk");
  assert.deepEqual([body.favorites, body.alerts.length], [["market:XAUUSD"], 1]);
});

test("what a browser saved before moves at sign-up, and the old cookie no longer opens it", async () => {
  const b = oldBrowser("BTCUSD");
  const old = b.jar.aq_p;
  assert.deepEqual((await b.get("/api/my/desk")).body.favorites, ["market:BTCUSD"]);
  await b.post("/api/account/signup", person());
  assert.deepEqual((await b.get("/api/my/desk")).body.favorites, ["market:BTCUSD"]);
  assert.deepEqual((await browser({ aq_p: old }).get("/api/my/desk")).body.favorites, []);
});

test("what a browser saved before joins the account's desk at sign-in", async () => {
  const p = person();
  const first = browser();
  await first.post("/api/account/signup", p);
  await first.post("/api/my/favorite", GOLD);
  const b = oldBrowser("BTCUSD");
  await b.post("/api/account/login", p);
  assert.deepEqual((await b.get("/api/my/desk")).body.favorites.sort(), ["market:BTCUSD", "market:XAUUSD"]);
});

test("without SMTP a forgotten password says so", async () => {
  const r = await browser().post("/api/account/forgot", { email: "nobody@example.com" });
  assert.deepEqual([r.status, r.body.error], [503, "no_mail"]);
});

test("the email code works once, and only for its own account", async () => {
  const code = "123456";
  const mk = async () => {
    const b = browser(), p = person();
    await b.post("/api/account/signup", p);
    return { b, id: db.prepare("SELECT id FROM accounts WHERE email = ?").get(p.email).id };
  };
  const one = await mk(), two = await mk();
  // no SMTP here, so put the code in the way sendVerify() does
  const put = (id, ms) => db.prepare("INSERT INTO account_tokens (token_hash, account_id, kind, expires_at) VALUES (?, ?, 'verify', ?)").run(createHash("sha256").update(`verify:${id}:${code}`).digest("hex"), id, new Date(Date.now() + ms).toISOString());
  put(one.id, 60_000);
  assert.equal((await two.b.post("/api/account/verify", { code })).status, 400, "someone else's code");
  assert.equal((await one.b.post("/api/account/verify", { code: "654321" })).status, 400);
  const ok = await one.b.post("/api/account/verify", { code });
  assert.deepEqual([ok.status, ok.body.verified], [200, true]);
  put(two.id, -1000);
  assert.equal((await two.b.post("/api/account/verify", { code })).status, 400, "expired");
});
