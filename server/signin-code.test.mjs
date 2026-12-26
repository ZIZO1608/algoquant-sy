// node --test server/signin-code.test.mjs
// Signing up with email on: nobody is in before they type the code. A small local SMTP server receives the emails.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const mails = [];
const smtp = createServer((s) => {
  let data = null;
  s.write("220 test\r\n");
  s.on("error", () => {});
  s.on("data", (chunk) => {
    if (data === null) {
      const line = String(chunk);
      if (/^DATA/i.test(line)) (data = ""), s.write("354 go\r\n");
      else if (/^EHLO/i.test(line)) s.write("250-test\r\n250 AUTH PLAIN\r\n");
      else if (/^AUTH/i.test(line)) s.write("235 ok\r\n");
      else s.write("250 ok\r\n");
      return;
    }
    data += chunk;
    if (data.endsWith("\r\n.\r\n")) {
      mails.push({ to: data.match(/^To:.*?([\w.+-]+@[\w.-]+)/im)[1], code: data.match(/^Subject: (\d{6})/im)?.[1] });
      data = null;
      s.write("250 ok\r\n");
    }
  });
}).listen(0, "127.0.0.1");
await new Promise((r) => smtp.once("listening", r));

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-code-"));
Object.assign(process.env, { SMTP_USER: "site@example.com", SMTP_PASS: "x", SMTP_HOST: "127.0.0.1", SMTP_PORT: String(smtp.address().port) });
const { Hono } = await import("hono");
const { db } = await import("./db.mjs");
const { addProfileRoutes } = await import("./profile.mjs");
const { addAccountRoutes } = await import("./accounts.mjs");
const { addBotFileRoutes } = await import("./botfiles.mjs");
const { TERMS_VERSION } = await import("./submissions.mjs");
// the connection pool to the test server would keep the process open
after(() => setTimeout(() => process.exit(), 50));

const app = new Hono();
const tools = { limited: () => false, ipOf: () => "test", clean: (v, n) => String(v ?? "").trim().slice(0, n) };
addProfileRoutes(app, { tooMany: () => false });
addAccountRoutes(app, tools);
addBotFileRoutes(app, tools);

function browser(jar = {}) {
  const call = async (method, path, body) => {
    const r = await app.request(path, { method, headers: { "Content-Type": "application/json", cookie: Object.entries(jar).map((x) => x.join("=")).join("; ") }, body: body && JSON.stringify(body) });
    for (const s of r.headers.getSetCookie()) {
      const [k, v] = s.split(";")[0].split("=");
      if (v) jar[k] = v;
      else delete jar[k];
    }
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { jar, get: (p) => call("GET", p), post: (p, b = {}) => call("POST", p, b) };
}
let n = 0;
const person = () => ({ name: "Test", email: `code${++n}@example.com`, password: "long-enough-password", terms: TERMS_VERSION, lang: "en" });
const GOLD = { kind: "market", ref: "XAUUSD", on: true };
/** The nth code this address got. */
async function codeFor(email, nth = 1) {
  for (let i = 0; i < 100; i++) {
    const m = mails.filter((x) => x.to === email);
    if (m.length >= nth) return m[nth - 1].code;
    await new Promise((r) => setTimeout(r, 20));
  }
  throw new Error(`no email ${nth} for ${email}`);
}
const other = (code) => (code === "111111" ? "222222" : "111111");

test("after sign-up nothing opens until the right code is typed", async () => {
  const b = browser(), p = person();
  const r = await b.post("/api/account/signup", p);
  assert.deepEqual([r.status, r.body.signedIn, r.body.pending, r.body.email], [200, false, true, p.email]);
  const closed = async () => {
    assert.equal((await b.get("/api/account/me")).body.signedIn, false);
    assert.equal((await b.post("/api/my/favorite", GOLD)).status, 401);
    assert.equal((await b.get("/api/account/bots")).status, 401);
    assert.equal((await b.post("/api/account/password", { current: p.password, next: "another-long-password" })).status, 401);
  };
  await closed();
  const code = await codeFor(p.email);
  assert.equal((await b.post("/api/account/verify", { code: other(code) })).status, 400);
  await closed();
  const ok = await b.post("/api/account/verify", { code });
  assert.deepEqual([ok.status, ok.body.signedIn, ok.body.verified], [200, true, true]);
  assert.equal((await b.post("/api/my/favorite", GOLD)).status, 200);
  assert.equal((await b.get("/api/account/bots")).status, 200);
});

test("signing in before the code was typed asks for it again; afterwards it doesn't", async () => {
  const p = person();
  await browser().post("/api/account/signup", p);
  await codeFor(p.email);
  const b = browser();
  assert.equal((await b.post("/api/account/login", { ...p, password: "not-the-password" })).status, 401);
  const r = await b.post("/api/account/login", p);
  assert.deepEqual([r.body.signedIn, r.body.pending], [false, true]);
  assert.equal((await b.post("/api/account/verify", { code: await codeFor(p.email, 2) })).body.signedIn, true);
  assert.equal((await browser().post("/api/account/login", p)).body.signedIn, true);
});

test("an address nobody confirmed can sign up again, and the first try is out", async () => {
  const p = person();
  const stranger = browser(), owner = browser();
  await stranger.post("/api/account/signup", p);
  await codeFor(p.email);
  const mine = { ...p, name: "Owner", password: "the-owners-password" };
  assert.equal((await owner.post("/api/account/signup", mine)).body.pending, true);
  const code = await codeFor(p.email, 2);
  assert.equal((await stranger.post("/api/account/verify", { code })).status, 401);
  assert.equal((await owner.post("/api/account/verify", { code })).body.name, "Owner");
  assert.equal((await browser().post("/api/account/login", p)).status, 401, "the stranger's password");
  assert.equal((await browser().post("/api/account/signup", p)).status, 409, "taken once confirmed");
});

test("this browser's desk stays its own until the code, then joins the account", async () => {
  const token = randomBytes(32).toString("base64url"), at = new Date().toISOString();
  const id = db.prepare("INSERT INTO profiles (token_hash, lang, created_at, seen_at, trial_from) VALUES (?, 'en', ?, ?, ?)").run(createHash("sha256").update(token).digest("hex"), at, at, at).lastInsertRowid;
  db.prepare("INSERT INTO favorites (profile_id, kind, ref, created_at) VALUES (?, 'market', 'BTCUSD', ?)").run(id, at);
  const b = browser({ aq_p: token }), p = person();
  const desk = async (x) => (await x.get("/api/my/desk")).body.favorites;
  await b.post("/api/account/signup", p);
  assert.deepEqual(await desk(b), ["market:BTCUSD"]);
  await b.post("/api/account/logout");
  assert.deepEqual(await desk(b), ["market:BTCUSD"], "backing out loses nothing");
  await b.post("/api/account/login", p);
  await b.post("/api/account/verify", { code: await codeFor(p.email, 2) });
  assert.deepEqual(await desk(b), ["market:BTCUSD"]);
  assert.deepEqual(await desk(browser({ aq_p: token })), [], "the old cookie no longer opens it");
});
