// node --test server/instagram.test.mjs
// Runs the Instagram agent against a temporary database, with OpenRouter and ManyChat replaced by fakes.

import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, test } from "node:test";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-ig-"));
process.env.OPENROUTER_API_KEY = "test-key";
const { Hono } = await import("hono");
const { db, setSetting } = await import("./db.mjs");
const brain = await import("./ig-brain.mjs");
const mc = await import("./manychat.mjs");
const ig = await import("./instagram.mjs");

const SECRET = "s".repeat(48);
const app = new Hono();
const admin = new Hono();
ig.addInstagram(app, admin, { audit: () => {}, model: () => "test/model", limited: () => false, ipOf: () => "test" });
app.route("/api/admin", admin);

/** What the fakes answer next, and what they were asked. */
let ai;
let manychat;
let prompts;
let sends;
const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const says = (reply, more = {}) => json({ choices: [{ message: { content: JSON.stringify({ reply, handoff: false, lead: {}, ...more }) } }] });
globalThis.fetch = async (url, init) => {
  if (String(url).includes("openrouter.ai")) {
    prompts.push(JSON.parse(init.body).messages);
    return ai(prompts.length);
  }
  if (String(url).includes("sendContent")) sends.push(init.body);
  return manychat(String(url));
};

beforeEach(() => {
  db.exec("DELETE FROM ig_jobs; DELETE FROM ig_messages; DELETE FROM ig_contacts; DELETE FROM leads; DELETE FROM notifications; DELETE FROM settings WHERE key LIKE 'ig_%'");
  mc.webhookSecret.set(SECRET);
  mc.apiToken.set("token-token-token");
  setSetting("ig_mode", "auto");
  ai = () => says("أهلين! كيف فيني ساعدك؟");
  manychat = () => json({ status: "success", data: { name: "AlgoQuant" } });
  prompts = [];
  sends = [];
});

const hook = (body, secret = SECRET) => app.request("/api/manychat/webhook", { method: "POST", headers: { "X-AlgoQuant-Secret": secret }, body: typeof body === "string" ? body : JSON.stringify(body) });
const post = (path, body = {}) => app.request(`/api/admin${path}`, { method: "POST", body: JSON.stringify(body) });
const makeDue = () => db.exec("UPDATE ig_jobs SET due = 0");
const run = () => (makeDue(), ig.tick(() => "test/model"));
const messages = (id = "7") => db.prepare("SELECT role, content, status FROM ig_messages WHERE contact_id = ? ORDER BY id").all(id);
const contact = (id = "7") => db.prepare("SELECT * FROM ig_contacts WHERE id = ?").get(id);
const jobs = () => db.prepare("SELECT COUNT(*) AS n FROM ig_jobs").get().n;

test("webhook: wrong secret and bad bodies are refused", async () => {
  assert.equal((await hook({ id: 7, text: "hi" }, "nope")).status, 401);
  assert.equal((await hook("{not json")).status, 400);
  assert.equal((await hook({ text: "no id" })).status, 400);
  assert.equal(contact(), undefined);
});

test("auto: several quick messages get one reply", async () => {
  await hook({ id: 7, name: "Sara", last_input_text: "مرحبا" });
  await hook({ id: 7, name: "Sara", last_input_text: "بدي موقع" });
  await run();
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].at(-1).content, "مرحبا\nبدي موقع");
  assert.equal(sends.length, 1);
  assert.equal(messages().at(-1).status, "sent");
  assert.equal(jobs(), 0);
});

test("the same request repeated by ManyChat is ignored", async () => {
  await hook({ id: 7, text: "hi" });
  assert.equal((await (await hook({ id: 7, text: "hi" })).json()).result, "repeat");
  assert.equal(messages().length, 1);
});

test("a contact id longer than a JavaScript number stays exact, in and out", async () => {
  await hook('{"id": 17841400000000123, "text": "hi"}');
  await run();
  assert.match(sends[0], /"subscriber_id":17841400000000123,/);
});

test("draft: nothing is sent until approved, and only once", async () => {
  setSetting("ig_mode", "draft");
  await hook({ id: 7, text: "مرحبا" });
  await run();
  assert.equal(sends.length, 0);
  const { id } = db.prepare("SELECT id FROM ig_messages WHERE status = 'draft'").get();
  const [a, b] = await Promise.all([post("/ig/contacts/7/send", { text: "أهلين", draft: id }), post("/ig/contacts/7/send", { text: "أهلين", draft: id })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal(sends.length, 1);
});

test("a newer message replaces an unsent draft", async () => {
  setSetting("ig_mode", "draft");
  await hook({ id: 7, text: "one" });
  await run();
  await hook({ id: 7, text: "two" });
  assert.equal(messages().find((m) => m.role === "agent").status, "discarded");
});

test("a message that arrives while the model writes is answered together with the first", async () => {
  await hook({ id: 7, text: "one" });
  ai = async (n) => {
    if (n === 1) await hook({ id: 7, text: "two" });
    return says(`reply ${n}`);
  };
  await run();
  assert.equal(sends.length, 0);
  assert.equal(jobs(), 1);
  await run();
  assert.equal(sends.length, 1);
  assert.match(sends[0], /reply 2/);
});

test("handoff: the customer is told, the agent pauses, the admin is alerted", async () => {
  ai = () => says("رح يحكي معك حدا من الفريق", { handoff: true, reason: "Wants a person" });
  await hook({ id: 7, text: "بدي احكي مع شخص" });
  await run();
  assert.equal(sends.length, 1);
  assert.ok(contact().paused_until > Date.now());
  assert.equal(contact().attention, "Wants a person");
  assert.equal((await (await hook({ id: 7, text: "وينكم" })).json()).result, "paused");
  assert.equal(jobs(), 0);
  assert.equal(ig.igWaiting(), 1);
  // handing the chat back answers the message that was waiting
  await post("/ig/contacts/7/resume");
  assert.equal(jobs(), 1);
});

test("an invented price is never sent", async () => {
  ai = () => says("السعر 350$ بس");
  await hook({ id: 7, text: "قديش السعر؟" });
  await run();
  assert.equal(prompts.length, 2);
  assert.doesNotMatch(sends[0], /350/);
  assert.match(contact().attention, /blocked/);
});

test("OpenRouter down: tries again later, then asks a person; a bad key is not retried", async () => {
  ai = () => json({ error: { message: "busy" } }, 503);
  await hook({ id: 7, text: "hi" });
  for (let i = 0; i < 3; i++) {
    await run();
    assert.equal(jobs(), 1);
  }
  await run();
  assert.equal(jobs(), 0);
  assert.match(contact().attention, /503/);
  assert.equal(sends.length, 0);

  ai = () => json({ error: { message: "no credit" } }, 402);
  await hook({ id: 8, text: "hi" });
  await run();
  assert.equal(jobs(), 0);
  assert.match(contact("8").attention, /no credit/);
});

test("ManyChat timeout: not sent twice, reported to a person", async () => {
  manychat = () => Promise.reject(new DOMException("timeout", "TimeoutError"));
  await hook({ id: 7, text: "hi" });
  await run();
  assert.equal(sends.length, 1);
  assert.equal(messages().at(-1).status, "failed");
  assert.match(contact().attention, /not delivered/);
});

test("a restart keeps queued replies and reports the one that was being sent", async () => {
  await hook({ id: 7, text: "hi" });
  db.prepare("INSERT INTO ig_messages (contact_id, role, content, status, created_at) VALUES ('7', 'agent', 'x', 'sending', 1)").run();
  ig.recoverInterrupted();
  assert.equal(messages().at(-1).status, "failed");
  assert.equal(jobs(), 1);
});

test("limits: daily cap, replies per customer, 24-hour window", async () => {
  setSetting("ig_daily_cap", "0");
  await hook({ id: 7, text: "hi" });
  await run();
  assert.equal(prompts.length, 0);
  assert.match(contact().attention, /limit/);

  setSetting("ig_daily_cap", "100");
  setSetting("ig_contact_cap", "1");
  await hook({ id: 8, text: "a" });
  await run();
  await hook({ id: 8, text: "b" });
  await run();
  assert.equal(sends.length, 1);

  await hook({ id: 9, text: "old" });
  db.prepare("UPDATE ig_messages SET created_at = ? WHERE contact_id = '9'").run(Date.now() - 23.5 * 3600_000);
  await run();
  assert.equal(sends.length, 1);
});

test("lead: saved once, only with a number the customer typed", async () => {
  ai = () => says("تمام", { lead: { name: "Sara", phone: "+963944123456", service: "Website", need: "Shop" } });
  await hook({ id: 7, text: "بدي موقع" });
  await run();
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM leads").get().n, 0);
  await hook({ id: 7, username: "sara", text: "رقمي ٩٦٣ ٩٤٤ ١٢٣ ٤٥٦" });
  await run();
  await hook({ id: 7, text: "شكرا" });
  await run();
  const leads = db.prepare("SELECT * FROM leads").all();
  assert.equal(leads.length, 1);
  assert.equal(leads[0].contact, "+963944123456 · @sara");
  assert.equal(leads[0].site, "ai");
});

test("off: messages are saved, nobody is answered", async () => {
  setSetting("ig_mode", "off");
  assert.equal((await (await hook({ id: 7, text: "hi" })).json()).result, "saved");
  assert.equal(jobs(), 0);
});

test("checks on replies", () => {
  const facts = "launch_landing: $200 / 200$; store 500,000 SYP; https://partner.com/x";
  const bad = (s) => assert.notEqual(brain.checkReply(s, facts), "", s);
  const ok = (s) => assert.equal(brain.checkReply(s, facts), "", s);
  ok("السعر ٢٠٠ دولار");
  ok("السعر 500 ألف ليرة");
  ok("منرد عليك 24/7 عالرقم +963 984 623 568");
  ok("ما في ربح مضمون بالتداول");
  ok("Profits are never guaranteed, and https://ai.algoquant-sy.com/contact is the form");
  bad("السعر ٣٠٠ دولار");
  bad("خصم 20%");
  bad("ربح مضمون معنا");
  bad("Guaranteed profit!");
  bad("شوف evil-site.com");
  bad("");
});

test("answers the model gets slightly wrong are still read", () => {
  assert.equal(brain.parseAnswer('```json\n{"reply":"**hi**"}\n```').reply, "hi");
  assert.equal(brain.parseAnswer("just text").reply, "just text");
  assert.equal(brain.parseAnswer('{"reply": '), null);
  assert.equal(brain.parseAnswer(""), null);
});

test("long Arabic replies are split under Instagram's 1000 bytes without losing text", () => {
  for (const text of ["كلمة طويلة شوي. ".repeat(150).trim(), "م".repeat(1500)]) {
    const parts = mc.splitText(text);
    assert.ok(parts.length > 1);
    for (const p of parts) assert.ok(Buffer.byteLength(p) <= 1000);
    assert.equal(parts.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
  }
});

test("photos and unfilled fields become [attachment]", () => {
  for (const t of ["", "{{last_input_text}}", "https://lookaside.fbsbx.com/ig/x?y=1"]) assert.equal(mc.readWebhook(JSON.stringify({ id: 7, text: t })).text, "[attachment]");
});

test("settings: automatic needs a token, numbers are checked", async () => {
  const put = (b) => app.request("/api/admin/ig/settings", { method: "PUT", body: JSON.stringify(b) });
  assert.equal((await put({ ig_wait_s: "900" })).status, 400);
  assert.equal((await put({ ig_mode: "x" })).status, 400);
  mc.apiToken.set("");
  assert.equal((await put({ ig_mode: "auto" })).status, 400);
  assert.equal((await put({ ig_mode: "draft", ig_knowledge: "x" })).status, 200);
});
