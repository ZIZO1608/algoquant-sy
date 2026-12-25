// OpenRouter key and per-visitor question limits for the AI chats (the Algo guide and the agent demos).
//
// Key: set in the admin (Settings → AI). It is stored encrypted with SESSION_SECRET (AES-256-GCM), so database
// backups don't carry it in plain text, and the admin only ever sees its last 4 characters. Without one, the
// OPENROUTER_API_KEY environment variable is used. Changing SESSION_SECRET makes a stored key unreadable: enter it again.
//
// Questions: each visitor gets N questions per bot (setting ai_questions_per_bot, default 3; 0 = no limit; Algo has
// its own number in ai_questions_algo, empty = same as the others) in a
// rolling 24 hours. Visitors are told apart by a random cookie (aq_v). Because a cookie can be cleared and many
// phones in Syria share one IP address, there is also a much looser cap per IP address (25 times N).

import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "node:crypto";
import { getCookie, setCookie } from "hono/cookie";
import { db, getSettings, setSetting } from "./db.mjs";

const ENV_KEY = process.env.OPENROUTER_API_KEY || "";
const box = createHash("sha256").update(`openrouter-key:${process.env.SESSION_SECRET || "dev-secret-change-me"}`).digest();

export function seal(plain) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", box, iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(".");
}
export function unseal(sealed) {
  try {
    const [v, iv, tag, enc] = sealed.split(".");
    if (v !== "v1") return "";
    const d = createDecipheriv("aes-256-gcm", box, Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(enc, "base64")), d.final()]).toString("utf8");
  } catch {
    return "";
  }
}

let cache = { sealed: null, plain: "" };
/** The key in use: the one from the admin, else the environment variable, else "". */
export function openrouterKey() {
  const sealed = getSettings().openrouter_key_sealed || "";
  if (sealed) {
    if (cache.sealed !== sealed) cache = { sealed, plain: unseal(sealed) };
    if (cache.plain) return cache.plain;
  }
  return ENV_KEY;
}

const hint = (k) => (k ? `${k.slice(0, 8)}…${k.slice(-4)}` : "");

/** For the admin: where the key comes from and how it ends. Never the key itself. */
export function keyStatus() {
  const sealed = getSettings().openrouter_key_sealed || "";
  const stored = sealed ? unseal(sealed) : "";
  if (stored) return { source: "admin", hint: hint(stored) };
  if (sealed && !stored) return { source: ENV_KEY ? "server" : "none", hint: hint(ENV_KEY), unreadable: true };
  if (ENV_KEY) return { source: "server", hint: hint(ENV_KEY) };
  return { source: "none", hint: "" };
}

/** Asks OpenRouter about a key: its label, spending limit and usage. Throws a readable message if it is refused. */
async function keyInfo(key) {
  const r = await fetch("https://openrouter.ai/api/v1/key", { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(10_000) }).catch(() => null);
  if (!r) throw new Error("Could not reach OpenRouter. Try again in a minute.");
  if (r.status === 401 || r.status === 403) throw new Error("OpenRouter refused this key. Check you copied all of it.");
  if (!r.ok) throw new Error(`OpenRouter answered ${r.status}. Try again in a minute.`);
  const d = (await r.json().catch(() => ({})))?.data || {};
  return {
    label: d.label || "",
    limit: d.limit ?? null, // dollars, null = no limit on the key
    usage: d.usage ?? null, // dollars spent so far
    limit_remaining: d.limit_remaining ?? null,
  };
}

// ---------- question limits ----------

db.exec("CREATE TABLE IF NOT EXISTS ai_quota (k TEXT PRIMARY KEY, n INTEGER NOT NULL, reset INTEGER NOT NULL)");
const WINDOW_MS = 24 * 60 * 60_000;
const IP_FACTOR = 25;
const getQ = db.prepare("SELECT n, reset FROM ai_quota WHERE k = ?");
const putQ = db.prepare("INSERT INTO ai_quota (k, n, reset) VALUES (?, ?, ?) ON CONFLICT (k) DO UPDATE SET n = excluded.n, reset = excluded.reset");
setInterval(() => db.prepare("DELETE FROM ai_quota WHERE reset < ?").run(Date.now()), 3600_000).unref();

const used = (k) => {
  const r = getQ.get(k);
  return r && r.reset > Date.now() ? r.n : 0;
};
const bump = (k, by) => {
  const r = getQ.get(k);
  const live = r && r.reset > Date.now();
  putQ.run(k, Math.max(0, (live ? r.n : 0) + by), live ? r.reset : Date.now() + WINDOW_MS);
};

/** Questions per bot from the admin (default 3, 0 = no limit), and whether only phones are limited. */
export function quotaSettings() {
  const s = getSettings();
  const n = /^\d{1,3}$/.test(String(s.ai_questions_per_bot ?? "")) ? Number(s.ai_questions_per_bot) : 3;
  const algo = /^\d{1,3}$/.test(String(s.ai_questions_algo ?? "")) ? Number(s.ai_questions_algo) : n;
  return { perBot: n, algo, scope: s.ai_questions_scope === "mobile" ? "mobile" : "all" };
}
const limitOf = (q, bot) => (bot === "algo" ? q.algo : q.perBot);
const isPhone = (c) => /Mobi|Android|iPhone|iPad|iPod/i.test(c.req.header("user-agent") || "");

/** The visitor's cookie id, set on first use. */
function visitorId(c) {
  let v = getCookie(c, "aq_v");
  if (!v || !/^[\w-]{20,64}$/.test(v)) {
    v = randomUUID();
    setCookie(c, "aq_v", v, { httpOnly: true, sameSite: "Lax", secure: new URL(c.req.url).protocol === "https:" || c.req.header("x-forwarded-proto") === "https", path: "/", maxAge: 400 * 24 * 3600 });
  }
  return v;
}

/**
 * Checks and counts one question to `bot` for this visitor.
 * Returns { ok, left, refund } — left is null when there is no limit; call refund() if the AI call then failed.
 * `free`: this visitor has no limit (they entered an access code).
 */
export function takeQuestion(c, bot, ip, free = false) {
  const q = quotaSettings();
  const { scope } = q;
  const perBot = limitOf(q, bot);
  if (free || !perBot || (scope === "mobile" && !isPhone(c))) return { ok: true, left: null, refund: () => {} };
  const kv = `v:${bot}:${visitorId(c)}`;
  const ki = `ip:${bot}:${ip}`;
  if (used(kv) >= perBot || used(ki) >= perBot * IP_FACTOR) return { ok: false, left: 0, refund: () => {} };
  bump(kv, 1);
  bump(ki, 1);
  return { ok: true, left: perBot - used(kv), refund: () => (bump(kv, -1), bump(ki, -1)) };
}

/** How many questions this visitor has left per bot (null = no limit). */
export function questionsLeft(c, bots, ip) {
  const q = quotaSettings();
  if (q.scope === "mobile" && !isPhone(c)) return Object.fromEntries(bots.map((b) => [b, null]));
  const vid = visitorId(c);
  return Object.fromEntries(
    bots.map((b) => {
      const n = limitOf(q, b);
      return [b, n ? Math.max(0, Math.min(n - used(`v:${b}:${vid}`), n * IP_FACTOR - used(`ip:${b}:${ip}`))) : null];
    }),
  );
}

export const LIMIT_TEXT = {
  en: () => "You have used your free questions with this agent for today. Want one like it answering your own customers? We will set it up for you.",
  ar: () => "خلصت أسئلتك المجانية مع هالوكيل لليوم. بدك واحد متله يرد على زباينك؟ منجهزلك ياه.",
};

/** Algo on the trading site: the way on is an Orbex account. The AI site never mentions Orbex. */
export const TRADING_LIMIT_TEXT = {
  en: () => "Open your account with Orbex and keep using all our services for free.",
  ar: () => "افتح حسابك مع Orbex وتابع استخدام خدماتنا كلها مجاناً.",
};

// ---------- admin ----------

/**
 * Admin routes on the (already protected) admin router:
 * PUT /ai/key {key} checks the key with OpenRouter and stores it; DELETE /ai/key removes it;
 * GET /ai/status shows where the key comes from and its spending; POST /ai/test sends one tiny message.
 */
export function addAiAdminRoutes(admin, { audit, model }) {
  admin.get("/ai/status", async (c) => {
    const st = keyStatus();
    let info = null;
    let error = "";
    const key = openrouterKey();
    if (key) {
      try {
        info = await keyInfo(key);
      } catch (e) {
        error = e.message;
      }
    }
    return c.json({ ...st, info, error, model: model(), ...quotaSettings() });
  });

  admin.put("/ai/key", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const key = typeof b.key === "string" ? b.key.trim() : "";
    if (!/^sk-or-[\w-]{20,200}$/.test(key)) return c.json({ error: "That doesn't look like an OpenRouter key. It starts with sk-or-." }, 400);
    let info;
    try {
      info = await keyInfo(key);
    } catch (e) {
      return c.json({ error: e.message }, 400);
    }
    setSetting("openrouter_key_sealed", seal(key));
    audit(c, "ai.key_set", hint(key));
    return c.json({ ok: true, ...keyStatus(), info });
  });

  admin.delete("/ai/key", (c) => {
    setSetting("openrouter_key_sealed", "");
    audit(c, "ai.key_removed", "");
    return c.json({ ok: true, ...keyStatus() });
  });

  admin.post("/ai/test", async (c) => {
    const key = openrouterKey();
    if (!key) return c.json({ error: "No key yet. Paste your OpenRouter key first." }, 400);
    const t0 = Date.now();
    const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "AlgoQuant" },
      body: JSON.stringify({ model: model(), max_tokens: 20, messages: [{ role: "user", content: "Reply with: OK, connected." }] }),
      signal: AbortSignal.timeout(30_000),
    }).catch(() => null);
    if (!r) return c.json({ error: "Could not reach OpenRouter." }, 502);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return c.json({ error: j?.error?.message ? `OpenRouter: ${j.error.message}` : `OpenRouter answered ${r.status}.` }, 400);
    return c.json({ ok: true, reply: j?.choices?.[0]?.message?.content?.trim() || "", model: j?.model || model(), ms: Date.now() - t0 });
  });
}
