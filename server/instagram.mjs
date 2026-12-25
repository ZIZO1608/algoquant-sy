// Instagram agent: ManyChat sends us each direct message, the agent writes the reply, ManyChat delivers it.
//
//   ManyChat "External Request" → POST /api/manychat/webhook (saved and answered at once)
//   → ig_jobs waits a few seconds, so several quick messages get one reply
//   → ig-brain.mjs writes and checks the reply → draft for approval, or sent through manychat.mjs
//
// The queue is in the database, so a restart or deploy in the middle loses nothing. A reply is marked "sending"
// before the call: if the server dies right then, it is reported instead of sent again, so nobody gets it twice.

import { randomBytes } from "node:crypto";
import { openrouterKey } from "./ai.mjs";
import { db, getSettings, setSetting } from "./db.mjs";
import { AiError, customerPhone, think } from "./ig-brain.mjs";
import { accountName, apiToken, readWebhook, secretMatches, SendError, sendText, webhookSecret } from "./manychat.mjs";
import { notifyAdmin } from "./push.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS ig_contacts (
  id TEXT PRIMARY KEY, -- ManyChat contact id
  name TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  chat_url TEXT NOT NULL DEFAULT '',
  paused_until INTEGER NOT NULL DEFAULT 0, -- a person is handling this chat until then (ms)
  attention TEXT NOT NULL DEFAULT '', -- why a person should look; empty = nothing to do
  lead_id INTEGER REFERENCES leads (id) ON DELETE SET NULL,
  last_in INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ig_contacts_last ON ig_contacts (last_at);
CREATE INDEX IF NOT EXISTS ig_contacts_lead ON ig_contacts (lead_id);
CREATE TABLE IF NOT EXISTS ig_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  contact_id TEXT NOT NULL REFERENCES ig_contacts (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'agent', 'staff')),
  content TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('received', 'draft', 'sending', 'sent', 'failed', 'discarded')),
  error TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ig_messages_contact ON ig_messages (contact_id, id);
CREATE INDEX IF NOT EXISTS ig_messages_status ON ig_messages (status);
CREATE TABLE IF NOT EXISTS ig_jobs (
  contact_id TEXT PRIMARY KEY REFERENCES ig_contacts (id) ON DELETE CASCADE,
  due INTEGER NOT NULL,
  first_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
`);

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const MAX_WAIT = 25 * SEC; // a customer who keeps typing still gets a reply
const WINDOW = 23 * HOUR; // Instagram closes a chat for automatic replies 24 hours after the customer's last message
const REPEAT = 20 * SEC; // the same text again this soon is ManyChat repeating its request
const RETRY_AFTER = [10 * SEC, MIN, 5 * MIN];
const PARALLEL = 4;
const HISTORY = 16;

const DEFAULTS = {
  ig_mode: "draft", ig_scope: "both", ig_knowledge: "", ig_model: "", ig_wait_s: "8", ig_pause_h: "24",
  ig_daily_cap: "1000", ig_contact_cap: "30", notify_instagram: "1",
};
const ENUMS = { ig_mode: ["off", "draft", "auto"], ig_scope: ["ai", "trading", "both"], notify_instagram: ["0", "1"] };
const RANGES = { ig_wait_s: [2, 20], ig_pause_h: [1, 168], ig_daily_cap: [0, 100_000], ig_contact_cap: [1, 500] };
function config() {
  const s = getSettings();
  return Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, s[k] ?? d]));
}

// ---------- storage ----------

const q = {
  contact: db.prepare("SELECT * FROM ig_contacts WHERE id = ?"),
  upsert: db.prepare(`INSERT INTO ig_contacts (id, name, username, chat_url, last_in, last_at, created_at) VALUES (@id, @name, @username, @chatUrl, @t, @t, @iso)
    ON CONFLICT (id) DO UPDATE SET last_in = @t, last_at = @t,
      name = CASE WHEN @name != '' THEN @name ELSE name END,
      username = CASE WHEN @username != '' THEN @username ELSE username END,
      chat_url = CASE WHEN @chatUrl != '' THEN @chatUrl ELSE chat_url END`),
  add: db.prepare("INSERT INTO ig_messages (contact_id, role, content, status, created_at) VALUES (?, ?, ?, ?, ?)"),
  lastIn: db.prepare("SELECT id, content, created_at FROM ig_messages WHERE contact_id = ? AND role = 'user' ORDER BY id DESC LIMIT 1"),
  history: db.prepare("SELECT role, content FROM ig_messages WHERE contact_id = ? AND status IN ('received', 'sent') ORDER BY id DESC LIMIT ?"),
  status: db.prepare("UPDATE ig_messages SET status = ?, error = ? WHERE id = ?"),
  touch: db.prepare("UPDATE ig_contacts SET last_at = ? WHERE id = ?"),
  attention: db.prepare("UPDATE ig_contacts SET attention = ? WHERE id = ?"),
  pause: db.prepare("UPDATE ig_contacts SET paused_until = ? WHERE id = ?"),
  dropDrafts: db.prepare("UPDATE ig_messages SET status = 'discarded' WHERE contact_id = ? AND status = 'draft'"),
  enqueue: db.prepare(`INSERT INTO ig_jobs (contact_id, due, first_at) VALUES (@id, @due, @t)
    ON CONFLICT (contact_id) DO UPDATE SET attempts = 0, due = MAX(@t, MIN(@due, first_at + ${MAX_WAIT}))`),
  due: db.prepare("SELECT * FROM ig_jobs WHERE due <= ? ORDER BY due LIMIT 20"),
  endJob: db.prepare("DELETE FROM ig_jobs WHERE contact_id = ?"),
  repliesSince: db.prepare("SELECT COUNT(*) AS n FROM ig_messages WHERE contact_id = ? AND role = 'agent' AND created_at > ?"),
};

const who = (ct) => ct.name || (ct.username && `@${ct.username}`) || "Instagram customer";
const linkTo = (id) => `/admin?tab=instagram&ig=${id}`;
const paused = (ct) => ct.paused_until > Date.now();
const pauseFor = (id) => q.pause.run(Date.now() + Number(config().ig_pause_h) * HOUR, id);
function queueReply(id) {
  const t = Date.now();
  q.enqueue.run({ id, t, due: t + Number(config().ig_wait_s) * SEC });
}

const alertedAt = new Map();
/** True at most once per `every` ms for the same key, so one problem doesn't fill the phone with alerts. */
function firstAlert(key, every) {
  const t = Date.now();
  if (t - (alertedAt.get(key) || 0) < every) return false;
  if (alertedAt.size > 2000) alertedAt.clear();
  alertedAt.set(key, t);
  return true;
}
/** Marks a chat for a person and alerts the admin. */
function callPerson(ct, reason, body = "") {
  q.attention.run(reason.slice(0, 300), ct.id);
  if (!firstAlert(`person:${ct.id}`, 30 * MIN)) return;
  notifyAdmin({ type: "instagram", site: "ai", title: `Instagram: ${who(ct)} needs you`, body: [reason, body].filter(Boolean).join(" · ").slice(0, 200), link: linkTo(ct.id) });
}
/** Trouble that hits every chat (key, credit, daily limit). */
function alertProblem(key, title, body) {
  if (firstAlert(key, HOUR)) notifyAdmin({ type: "instagram", site: "ai", title, body: body.slice(0, 200), link: "/admin?tab=instagram" });
}

/** AI calls today (UTC), kept in settings so a restart doesn't reset them. */
function usedToday() {
  try {
    const u = JSON.parse(getSettings().ig_usage || "{}");
    return u.day === new Date().toISOString().slice(0, 10) ? u.n : 0;
  } catch {
    return 0;
  }
}
/** Counts one AI call against the agent's own daily limit (separate from the website chat). */
function aiCallAllowed() {
  const n = usedToday();
  if (n >= Number(config().ig_daily_cap)) return false;
  setSetting("ig_usage", JSON.stringify({ day: new Date().toISOString().slice(0, 10), n: n + 1 }));
  return true;
}

// ---------- incoming ----------

/** Saves an incoming message and queues the reply. Returns what happened. */
export const receive = db.transaction((m) => {
  const t = Date.now();
  const last = q.lastIn.get(m.id);
  if (last && last.content === m.text && t - last.created_at < REPEAT) return "repeat";
  q.upsert.run({ ...m, t, iso: new Date(t).toISOString() });
  q.add.run(m.id, "user", m.text, "received", t);
  q.dropDrafts.run(m.id); // it answered an older message
  const ct = q.contact.get(m.id);
  if (config().ig_mode === "off") return "saved";
  if (paused(ct)) {
    callPerson(ct, ct.attention || "New message while the agent is paused", m.text);
    return "paused";
  }
  queueReply(m.id);
  return "queued";
});

// ---------- replying ----------

function historyOf(id) {
  const out = [];
  for (const m of q.history.all(id, HISTORY).reverse()) {
    const role = m.role === "user" ? "user" : "assistant";
    const content = m.content.slice(0, 1500);
    if (out.at(-1)?.role === role) out.at(-1).content += `\n${content}`;
    else out.push({ role, content });
  }
  while (out[0]?.role === "assistant") out.shift();
  return out;
}

/** Which site a lead belongs to, when one account serves both. */
function leadSite(service = "") {
  const { ig_scope: scope } = config();
  if (scope !== "both") return scope;
  return /trad|\bbots?\b|orbex|metatrader|تداول|روبوت/i.test(service) && !/agent|وكيل/i.test(service) ? "trading" : "ai";
}

/** Puts the customer in Leads once they gave a phone number; later details are added to the same lead. */
function saveLead(ct, lead) {
  const at = new Date().toISOString();
  const service = lead.service ? `Instagram · ${lead.service}` : "Instagram";
  if (ct.lead_id) {
    if (lead.service) db.prepare("UPDATE leads SET service = ?, updated_at = ? WHERE id = ?").run(service, at, ct.lead_id);
    if (lead.need) db.prepare("UPDATE leads SET message = ?, updated_at = ? WHERE id = ?").run(lead.need, at, ct.lead_id);
    return;
  }
  const said = db.prepare("SELECT content FROM ig_messages WHERE contact_id = ? AND role = 'user' ORDER BY id DESC LIMIT 60").all(ct.id).map((m) => m.content).join("\n");
  const phone = customerPhone(lead.phone, said);
  if (!phone) return;
  const name = lead.name || who(ct);
  const contact = [phone.startsWith("0") ? phone : `+${phone}`, ct.username && `@${ct.username}`].filter(Boolean).join(" · ");
  const details = ct.username ? [{ q: "Instagram", a: `@${ct.username}` }] : [];
  const site = leadSite(lead.service);
  const r = db
    .prepare("INSERT INTO leads (site, name, contact, service, message, lang, details, created_at) VALUES (?, ?, ?, ?, ?, 'ar', ?, ?)")
    .run(site, name, contact, service, lead.need || "", JSON.stringify(details), at);
  db.prepare("UPDATE ig_contacts SET lead_id = ? WHERE id = ?").run(r.lastInsertRowid, ct.id);
  notifyAdmin({ type: "lead", site, title: `New lead: ${name}`, body: `${service} · ${contact}`, link: `/admin?tab=leads&lead=${r.lastInsertRowid}` });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Sends a stored message (already marked "sending"). Retries only when it certainly did not go out. */
async function deliver(ct, messageId, text) {
  for (let i = 0; ; i++) {
    try {
      await sendText(ct.id, text);
      q.status.run("sent", "", messageId);
      q.touch.run(Date.now(), ct.id);
      return;
    } catch (e) {
      if (e instanceof SendError && e.retry && i < 2) {
        await sleep((i + 1) * 2 * SEC);
        continue;
      }
      if (!(e instanceof SendError)) console.error("[ig] send", e);
      const why = e instanceof SendError ? e.message : "Sending failed.";
      q.status.run("failed", why, messageId);
      throw new SendError(why);
    }
  }
}

/** The model failed: try again later when that can help, otherwise leave the chat to a person. */
function aiFailed(job, e) {
  const id = job.contact_id;
  if (!(e instanceof AiError)) console.error("[ig] think", e);
  const why = e instanceof AiError ? e.message : "The agent hit an unexpected error.";
  const again = e instanceof AiError && e.retry ? RETRY_AFTER[job.attempts] : undefined;
  // "due" unchanged: no newer message has moved the job meanwhile
  if (again) {
    db.prepare("UPDATE ig_jobs SET attempts = attempts + 1, due = ? WHERE contact_id = ? AND due = ?").run(Date.now() + again, id, job.due);
    return;
  }
  q.endJob.run(id);
  q.attention.run(`The agent could not answer: ${why}`.slice(0, 300), id);
  alertProblem("ai", "Instagram agent can't answer", why);
}

/** Reasons not to answer at all. Returns true when the job was closed. */
function closedEarly(ct, newest) {
  const cfg = config();
  if (!ct) return true;
  if (!newest || cfg.ig_mode === "off" || paused(ct)) {
    q.endJob.run(ct.id);
    return true;
  }
  if (Date.now() - newest.created_at > WINDOW) {
    q.endJob.run(ct.id);
    callPerson(ct, "Not answered in time: Instagram's 24 hours are almost over", newest.content);
    return true;
  }
  if (q.repliesSince.get(ct.id, Date.now() - 24 * HOUR).n >= Number(cfg.ig_contact_cap)) {
    q.endJob.run(ct.id);
    pauseFor(ct.id);
    callPerson(ct, "Very long chat today, so the agent stepped back", newest.content);
    return true;
  }
  if (!aiCallAllowed()) {
    q.endJob.run(ct.id);
    q.attention.run("Not answered: the agent's daily limit was reached", ct.id);
    alertProblem("cap", "Instagram agent reached today's limit", "New messages are saved but not answered until midnight UTC. Raise the limit on the Instagram page.");
    return true;
  }
  return false;
}

async function reply(job, defaultModel) {
  const id = job.contact_id;
  const newest = q.lastIn.get(id);
  if (closedEarly(q.contact.get(id), newest)) return;

  let answer;
  try {
    answer = await think(historyOf(id), config().ig_model || defaultModel());
  } catch (e) {
    aiFailed(job, e);
    return;
  }

  // things may have changed while the model was writing
  const ct = q.contact.get(id);
  if (!ct) return;
  const { ig_mode: mode } = config();
  if (paused(ct) || mode === "off") {
    q.endJob.run(id);
    return;
  }
  const newer = q.lastIn.get(id).id !== newest.id;
  if (newer && Date.now() - job.first_at < 2 * MAX_WAIT) return; // the newer message's job answers both

  const auto = mode === "auto";
  const messageId = db.transaction(() => {
    q.endJob.run(id);
    q.dropDrafts.run(id);
    saveLead(ct, answer.lead);
    if (newer) queueReply(id);
    if (auto && answer.handoff) pauseFor(id);
    return q.add.run(id, "agent", answer.reply, auto ? "sending" : "draft", Date.now()).lastInsertRowid;
  })();

  if (answer.handoff) callPerson(ct, answer.reason || "The customer needs a person", newest.content);
  else q.attention.run("", id);
  if (!auto) {
    q.touch.run(Date.now(), id);
    if (!answer.handoff && firstAlert(`draft:${id}`, 10 * MIN)) notifyAdmin({ type: "instagram", site: "ai", title: `Instagram: reply to ${who(ct)} is ready`, body: answer.reply.slice(0, 200), link: linkTo(id) });
    return;
  }
  try {
    await deliver(ct, messageId, answer.reply);
  } catch (e) {
    callPerson(ct, `The reply was not delivered: ${e.message}`);
  }
}

const running = new Set();
/** Starts every reply that is due; the promise resolves when they are finished. */
export function tick(defaultModel) {
  const started = [];
  for (const job of q.due.all(Date.now())) {
    if (running.size >= PARALLEL) break;
    if (running.has(job.contact_id)) continue;
    running.add(job.contact_id);
    started.push(
      reply(job, defaultModel)
        .catch((e) => {
          console.error("[ig]", e);
          // never loop on a bug: drop the job and ask a person
          q.endJob.run(job.contact_id);
          const ct = q.contact.get(job.contact_id);
          if (ct) callPerson(ct, "The agent hit an unexpected error");
        })
        .finally(() => running.delete(job.contact_id)),
    );
  }
  return Promise.all(started);
}

/** Replies that were going out when the server stopped: nobody knows if they arrived, so a person checks. */
export function recoverInterrupted() {
  for (const m of db.prepare("SELECT id, contact_id FROM ig_messages WHERE status = 'sending'").all()) {
    q.status.run("failed", "The server restarted while sending. Check the chat before sending again.", m.id);
    callPerson(q.contact.get(m.contact_id), "A reply may not have arrived: the server restarted while sending it");
  }
}

export function startInstagram(model) {
  recoverInterrupted();
  setInterval(() => {
    try {
      tick(model);
    } catch (e) {
      console.error("[ig] queue", e);
    }
  }, SEC);
}

// ---------- routes ----------

/** Chats waiting for a person plus drafts to approve: the badge in the admin menu. */
export const igWaiting = () =>
  db.prepare("SELECT COUNT(*) AS n FROM ig_contacts WHERE attention != '' OR EXISTS (SELECT 1 FROM ig_messages m WHERE m.contact_id = ig_contacts.id AND m.status = 'draft')").get().n;

function status(model) {
  const s = getSettings();
  if (!webhookSecret.get()) webhookSecret.set(randomBytes(24).toString("hex"));
  const cfg = config();
  return {
    settings: cfg,
    secret: webhookSecret.get(),
    token: { saved: Boolean(apiToken.get()), unreadable: Boolean(s.manychat_token_sealed && !apiToken.get()), account: s.manychat_account || "" },
    ai: { key: Boolean(openrouterKey()), model: cfg.ig_model || model() },
    lastWebhook: s.ig_last_webhook || "",
    today: usedToday(),
    waiting: igWaiting(),
  };
}

const thread = (id) => ({
  contact: q.contact.get(id),
  messages: db
    .prepare("SELECT id, role, content, status, error, created_at FROM (SELECT * FROM ig_messages WHERE contact_id = ? AND status != 'discarded' ORDER BY id DESC LIMIT 300) ORDER BY id")
    .all(id),
  writing: Boolean(db.prepare("SELECT 1 FROM ig_jobs WHERE contact_id = ?").get(id)),
});

export function addInstagram(app, admin, { audit, model, limited, ipOf }) {
  app.post("/api/manychat/webhook", async (c) => {
    if (!secretMatches(c.req.header("x-algoquant-secret"))) {
      if (!limited(`ig-auth:${ipOf(c)}`, 5, HOUR)) console.warn("[ig] webhook call with a wrong or missing X-AlgoQuant-Secret");
      return c.json({ error: "unauthorized" }, 401);
    }
    const raw = await c.req.text();
    const m = raw.length < 200_000 ? readWebhook(raw) : null;
    if (!m) return c.json({ error: "Send the Full Contact Data as JSON (a contact id is required)." }, 400);
    if (limited(`ig:${m.id}`, 40, MIN)) return c.json({ ok: true, result: "ignored" });
    setSetting("ig_last_webhook", new Date().toISOString());
    return c.json({ ok: true, result: receive(m) });
  });

  // ----- connection and settings -----
  admin.get("/ig/status", (c) => {
    c.header("Cache-Control", "no-store");
    return c.json(status(model));
  });

  admin.put("/ig/settings", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const next = {};
    for (const k of Object.keys(DEFAULTS)) {
      if (!(k in b)) continue;
      const v = String(b[k] ?? "").trim();
      if (ENUMS[k] && !ENUMS[k].includes(v)) return c.json({ error: `Unknown value for ${k}.` }, 400);
      if (RANGES[k] && !(/^\d{1,6}$/.test(v) && Number(v) >= RANGES[k][0] && Number(v) <= RANGES[k][1])) return c.json({ error: `Choose a whole number from ${RANGES[k][0]} to ${RANGES[k][1]}.` }, 400);
      if (v.length > (k === "ig_knowledge" ? 20_000 : 200)) return c.json({ error: "That text is too long." }, 400);
      next[k] = v;
    }
    if (next.ig_mode === "auto" && !apiToken.get()) return c.json({ error: "Save the ManyChat API token before turning on automatic replies." }, 400);
    if (next.ig_mode && next.ig_mode !== "off" && !openrouterKey()) return c.json({ error: "Add the OpenRouter key in Settings first." }, 400);
    for (const [k, v] of Object.entries(next)) setSetting(k, v);
    audit(c, "instagram.settings", Object.entries(next).map(([k, v]) => (k === "ig_knowledge" ? k : `${k}=${v}`)).join(", "));
    return c.json(status(model));
  });

  admin.put("/ig/token", async (c) => {
    const token = String((await c.req.json().catch(() => ({}))).token || "").trim();
    if (!/^[\x21-\x7e]{10,300}$/.test(token)) return c.json({ error: "That doesn't look like a ManyChat API token." }, 400);
    let account;
    try {
      account = await accountName(token);
    } catch (e) {
      return c.json({ error: e.message }, 400);
    }
    apiToken.set(token);
    setSetting("manychat_account", account);
    audit(c, "instagram.token_set", account);
    return c.json(status(model));
  });
  admin.delete("/ig/token", (c) => {
    apiToken.set("");
    setSetting("manychat_account", "");
    if (config().ig_mode === "auto") setSetting("ig_mode", "draft");
    audit(c, "instagram.token_removed");
    return c.json(status(model));
  });
  admin.post("/ig/secret", (c) => {
    webhookSecret.set(randomBytes(24).toString("hex"));
    audit(c, "instagram.secret_changed");
    return c.json(status(model));
  });

  // Try the agent from the admin: same brain and checks, nothing is saved or sent.
  admin.post("/ig/try", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const history = (Array.isArray(b.messages) ? b.messages : [])
      .filter((m) => ["user", "assistant"].includes(m?.role) && typeof m.content === "string" && m.content.trim())
      .slice(-HISTORY)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
    if (history.at(-1)?.role !== "user") return c.json({ error: "Write a message first." }, 400);
    if (!aiCallAllowed()) return c.json({ error: "The agent's daily limit was reached." }, 429);
    try {
      return c.json(await think(history, config().ig_model || model()));
    } catch (e) {
      if (!(e instanceof AiError)) throw e;
      return c.json({ error: e.message }, 502);
    }
  });

  // ----- chats -----
  admin.get("/ig/contacts", (c) => {
    const find = `%${String(c.req.query("q") || "").trim().slice(0, 100).replace(/[\\%_]/g, "\\$&")}%`;
    return c.json(
      db
        .prepare(
          `SELECT ct.*, (SELECT content FROM ig_messages m WHERE m.contact_id = ct.id AND m.status != 'discarded' ORDER BY m.id DESC LIMIT 1) AS preview,
             (SELECT COUNT(*) FROM ig_messages m WHERE m.contact_id = ct.id AND m.status = 'draft') AS drafts
           FROM ig_contacts ct
           WHERE ct.name LIKE @find ESCAPE '\\' OR ct.username LIKE @find ESCAPE '\\'
             OR EXISTS (SELECT 1 FROM ig_messages m WHERE m.contact_id = ct.id AND m.content LIKE @find ESCAPE '\\')
           ORDER BY (ct.attention != '' OR drafts > 0) DESC, ct.last_at DESC LIMIT 300`,
        )
        .all({ find }),
    );
  });

  // every route below works on one existing chat
  const withContact = (fn) => async (c) => {
    const ct = q.contact.get(c.req.param("id"));
    return ct ? fn(c, ct) : c.json({ error: "This chat no longer exists." }, 404);
  };
  admin.get("/ig/contacts/:id", withContact((c, ct) => c.json(thread(ct.id))));
  admin.delete("/ig/contacts/:id", withContact((c, ct) => {
    db.prepare("DELETE FROM ig_contacts WHERE id = ?").run(ct.id);
    audit(c, "instagram.chat_deleted", who(ct));
    return c.json({ ok: true });
  }));
  admin.post("/ig/contacts/:id/pause", withContact((c, ct) => {
    pauseFor(ct.id);
    q.endJob.run(ct.id);
    return c.json(thread(ct.id));
  }));
  // Hands the chat back to the agent; a customer message still waiting gets its answer now.
  admin.post("/ig/contacts/:id/resume", withContact((c, ct) => {
    q.pause.run(0, ct.id);
    q.attention.run("", ct.id);
    if (config().ig_mode !== "off" && q.history.get(ct.id, 1)?.role === "user") queueReply(ct.id);
    return c.json(thread(ct.id));
  }));
  // Nothing left to do here: clears the flag and any draft.
  admin.post("/ig/contacts/:id/done", withContact((c, ct) => {
    q.dropDrafts.run(ct.id);
    q.attention.run("", ct.id);
    return c.json(thread(ct.id));
  }));
  // Sends a person's own message, or an approved (maybe edited) draft when `draft` is its id.
  admin.post("/ig/contacts/:id/send", withContact(async (c, ct) => {
    const b = await c.req.json().catch(() => ({}));
    const text = String(b.text || "").trim();
    if (!text || text.length > 3000) return c.json({ error: "Write a message of up to 3000 characters." }, 400);
    if (!apiToken.get()) return c.json({ error: "Save the ManyChat API token first (Connection)." }, 400);
    if (Date.now() - ct.last_in > 24 * HOUR) return c.json({ error: "Instagram's 24 hours are over for this chat. Reply from the Instagram app." }, 400);
    let messageId;
    if (b.draft) {
      messageId = Number(b.draft);
      // only one click can turn the draft into a message
      const r = db.prepare("UPDATE ig_messages SET status = 'sending', content = ?, created_at = ? WHERE id = ? AND contact_id = ? AND status = 'draft'").run(text, Date.now(), messageId, ct.id);
      if (!r.changes) return c.json({ error: "This draft was already sent, or a newer message replaced it." }, 409);
    } else {
      q.endJob.run(ct.id);
      q.dropDrafts.run(ct.id);
      pauseFor(ct.id);
      messageId = q.add.run(ct.id, "staff", text, "sending", Date.now()).lastInsertRowid;
    }
    try {
      await deliver(ct, messageId, text);
    } catch (e) {
      return c.json({ error: e.message }, 502);
    }
    q.attention.run("", ct.id);
    return c.json(thread(ct.id));
  }));
}
