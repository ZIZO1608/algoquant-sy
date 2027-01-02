// AlgoQuant server: serves the built site and the API for all three hostnames.
import { createPageRenderer, seoFiles } from "./seo.mjs";
import { serve } from "@hono/node-server";
import { getConnInfo } from "@hono/node-server/conninfo";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { db, getSettings, setSetting } from "./db.mjs";
import { adminAlert, notifyAdmin, parseSubscription, removeSubscription, saveSubscription, sendToRows, vapidKeys } from "./push.mjs";
import {
  checkMarkets, cleanTopics, deliver, draftBotResults, draftNewBot, draftNewService, draftPrices, lastSentAt, marketStatus,
  siteOfTopic, startMarketWatch, subscribersFor, topicCounts,
} from "./autopush.mjs";
import { buildSystemPrompt } from "./prompt.mjs";
import { DEMO_AGENTS, demoPrompt } from "./demo.mjs";
import { isEmail, mailEnabled, MAX_RECIPIENTS, renderCustom, sendCustomEmail, sendLeadEmails, sendTestEmail, teamAddress } from "./mail.mjs";
import { EMAIL_TEMPLATES } from "./emails.mjs";
import { offsiteBackupStatus, startBackups } from "./backup.mjs";
import { startLeadReminders } from "./reminders.mjs";
import { indexingStatus, indexNowKey, pagesChanged, startIndexing, submitAll } from "./indexing.mjs";
import { addMarketRoutes, startMetals } from "./market.mjs";
import { addOrbexRoutes } from "./orbex.mjs";
import { addChartRoutes } from "./chart.mjs";
import { retention, SOURCES } from "./retention.mjs";
import { addUsCalendarRoute } from "./uscalendar.mjs";
import { addIndicatorRoutes, runStudy, startIndicatorStudy, studyStatus } from "./indicators.mjs";
import { addSignalAdminRoutes, addSignalRoutes, MODES, onSignals, startLevels, startScalps, startSignals, tradeOpen } from "./signals.mjs";
import { accessOf, addAccessAdminRoutes, addProfileRoutes, checkSignalAlerts, profileOf, startAlerts } from "./profile.mjs";
import { addBriefAdminRoutes, addBriefRoutes, marketContext, startBriefs } from "./brief.mjs";
import { addSubmissionAdminRoutes, addSubmissionRoutes, TERMS_VERSION } from "./submissions.mjs";
import { stopOnSignal } from "./shutdown.mjs";
import { addAccountAdminRoutes, addAccountRoutes } from "./accounts.mjs";
import {
  addAdminRoutes, cleanUsername, endSiteSessions, mayOpen, mayUseHost, ownerUsername, setSitePassword, settingsFor, signedIn,
  siteByLogin, siteEpoch, sitePasswordOk, SITES, usernameOf,
} from "./admins.mjs";
import { addBotFileAdminRoutes, addBotFileRoutes, beforeBotDelete, botExtras, isFree } from "./botfiles.mjs";
import { addOptimizeRoutes } from "./optimize.mjs";
import { addResearchAdminRoutes, addResearchRoutes, hasModels, startEngineNews, startModels } from "./research.mjs";
import { addMt5AdminRoutes, addMt5Routes } from "./mt5.mjs";
import { addCatalogAdminRoutes, publicIndicators } from "./catalog.mjs";
import { addAiAdminRoutes, LIMIT_TEXT, openrouterKey, questionsLeft, takeQuestion, TRADING_LIMIT_TEXT } from "./ai.mjs";
import { addInstagram, igWaiting, startInstagram } from "./instagram.mjs";

const PORT = Number(process.env.PORT || 3000);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SESSION_SECRET = process.env.SESSION_SECRET || "dev-secret-change-me";
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";
// the key can be set in the admin (server/ai.mjs) or with OPENROUTER_API_KEY
const aiModel = () => getSettings().openrouter_model || OPENROUTER_MODEL;
const IS_PROD = process.env.NODE_ENV === "production";

// In production the admin needs a long password and a real session secret (with the default one anyone could
// sign their own admin cookie). Until both are set, login is refused.
const MIN_PASSWORD = 16;

// A password set in the admin (Settings → Security) is kept as a scrypt hash and replaces ADMIN_PASSWORD.
// Forgotten? Restart once with ADMIN_PASSWORD_RESET=1: the stored one is dropped and ADMIN_PASSWORD works again.
if (process.env.ADMIN_PASSWORD_RESET === "1" && (getSettings().admin_password_hash || getSettings().admin_username)) {
  setSetting("admin_password_hash", "");
  setSetting("admin_username", ""); // back to "owner"
  console.warn("[warn] ADMIN_PASSWORD_RESET=1: the password set in the admin was removed; ADMIN_PASSWORD works again. Remove the variable now.");
}
const storedPasswordHash = () => getSettings().admin_password_hash || "";
const hashPassword = (pw) => {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("hex")}:${scryptSync(pw, salt, 64).toString("hex")}`;
};
function passwordMatches(pw) {
  const given = String(pw ?? "");
  const stored = storedPasswordHash();
  if (stored) {
    const [, salt, hash] = stored.split(":");
    const a = scryptSync(given, Buffer.from(salt, "hex"), 64);
    const e = Buffer.from(hash, "hex");
    return a.length === e.length && timingSafeEqual(a, e);
  }
  if (!ADMIN_PASSWORD) return false;
  const a = Buffer.from(given);
  const e = Buffer.from(ADMIN_PASSWORD);
  return a.length === e.length && timingSafeEqual(a, e);
}
const loginBlocked = () =>
  IS_PROD && (SESSION_SECRET === "dev-secret-change-me" || (!storedPasswordHash() && ADMIN_PASSWORD.length < MIN_PASSWORD));
if (loginBlocked()) {
  console.warn(`[warn] Set ADMIN_PASSWORD (at least ${MIN_PASSWORD} characters) and SESSION_SECRET in production. Admin login is disabled until then.`);
}

const app = new Hono();

// ---------- helpers ----------
const now = () => new Date().toISOString();
/** Links typed in the admin end up on the public site: only https:// addresses (and, where allowed, /paths on this site). */
const isHttpsUrl = (v) => {
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
};
const isSitePath = (v) => /^\/(?!\/)[^\s\\]*$/.test(v);
const clean = (v, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const siteOf = (c) => {
  const host = (c.req.header("host") || "").toLowerCase();
  if (host.startsWith("trading.")) return "trading";
  return "ai";
};

// The bare domain has no page of its own any more: send it to the AI site.
const ROOT_DOMAIN = (process.env.ROOT_DOMAIN || "").toLowerCase();
// One address per page for search engines, always in a single permanent (301) hop:
// http:// → https://, www.ai. / www.trading. → ai. / trading., and /agents/ → /agents.
// Coolify's proxy (Traefik) tells us the visitor's scheme in X-Forwarded-Proto. For http:// to reach this code,
// "Redirect HTTP to HTTPS" must be off for this app in Coolify (its own redirect is a temporary 302).
// /api/ is left alone (a redirected POST loses its body); the container's own health check has no header.
app.use("*", async (c, next) => {
  const host = (c.req.header("host") || "").toLowerCase().split(":")[0];
  const url = new URL(c.req.url);
  const api = c.req.path.startsWith("/api/");
  if (ROOT_DOMAIN && !api) {
    if (host === ROOT_DOMAIN || host === `www.${ROOT_DOMAIN}`) return c.redirect(`https://ai.${ROOT_DOMAIN}${url.pathname}${url.search}`, 301);
    const proto = (c.req.header("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
    const bare = host.replace(/^www\./, "");
    if (bare.endsWith(`.${ROOT_DOMAIN}`) && (proto === "http" || bare !== host)) {
      const path = url.pathname.length > 1 && !/^\/admin(\/|$)/.test(url.pathname) ? url.pathname.replace(/\/+$/, "") || "/" : url.pathname;
      return c.redirect(`https://${bare}${path}${url.search}`, 301);
    }
  }
  // a page address with a slash at the end: the same page without it
  if (!api && (c.req.method === "GET" || c.req.method === "HEAD") && url.pathname.length > 1 && url.pathname.endsWith("/") && !/^\/admin(\/|$)/.test(url.pathname))
    return c.redirect(`${url.pathname.replace(/\/+$/, "") || "/"}${url.search}`, 301);
  await next();
});

// Security headers on every page and file. The page renderer (server/seo.mjs) adds the Content-Security-Policy,
// which needs the nonce of that page's inline scripts.
app.use("*", async (c, next) => {
  await next();
  if (c.req.path.startsWith("/api/")) return;
  const proto = (c.req.header("x-forwarded-proto") || new URL(c.req.url).protocol.replace(":", "")).split(",")[0].trim().toLowerCase();
  if (proto === "https") c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("X-Frame-Options", "DENY");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
});

// tiny in-memory rate limiter: `limit` hits per `windowMs` per key
const buckets = new Map();
function limited(key, limit, windowMs) {
  const t = Date.now();
  const b = buckets.get(key);
  if (!b || t > b.reset) {
    buckets.set(key, { n: 1, reset: t + windowMs });
    return false;
  }
  b.n += 1;
  return b.n > limit;
}
// drop expired counters so the map doesn't grow forever
setInterval(() => {
  const t = Date.now();
  for (const [k, b] of buckets) if (t > b.reset) buckets.delete(k);
}, 10 * 60_000).unref();
// The client can put anything at the start of X-Forwarded-For; the proxy (Traefik on Coolify) adds the real
// address at the end. CF-Connecting-IP and CF-IPCountry are only true when Cloudflare sits in front of the site;
// without it any visitor can send them, so they are read only with TRUST_CLOUDFLARE=1.
const TRUST_CLOUDFLARE = process.env.TRUST_CLOUDFLARE === "1";
const ipOf = (c) =>
  (TRUST_CLOUDFLARE && c.req.header("cf-connecting-ip")) ||
  (c.req.header("x-forwarded-for") || "").split(",").pop().trim() ||
  c.req.header("x-real-ip") ||
  socketIp(c) ||
  "local";
function socketIp(c) {
  try {
    return getConnInfo(c).remote.address || "";
  } catch {
    return "";
  }
}
const countryOf = (c) => (TRUST_CLOUDFLARE ? c.req.header("cf-ipcountry") : "");

// ---------- admin session (signed cookie) ----------
// Each token carries the session epoch from settings. "Sign out of all devices" raises the epoch,
// which turns every cookie handed out before it into a dead one.
const sign = (payload) => createHmac("sha256", SESSION_SECRET).update(payload).digest("hex");
const sessionEpoch = () => getSettings().session_epoch || "1";
// The first part says who: "admin" is the owner, "trading" and "ai" are the two site admins (server/admins.mjs).
const epochOf = (who) => (who === "admin" ? sessionEpoch() : `${sessionEpoch()}-${siteEpoch(who)}`);
function makeToken(who = "admin") {
  const exp = Date.now() + 1000 * 60 * 60 * 24 * 7;
  const payload = `${who}.${exp}.${epochOf(who)}`;
  return `${payload}.${sign(payload)}`;
}
/** "owner", "trading" or "ai" for a good token, otherwise null. */
function roleOf(token) {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  const payload = token.slice(0, i);
  const sig = token.slice(i + 1);
  const expected = sign(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const [who, exp, epoch] = payload.split(".");
  if (!(Number(exp) > Date.now())) return null;
  if (who === "admin") return epoch === epochOf(who) ? "owner" : null;
  // a site admin who was removed has no epoch, so their old cookie is dead too
  return SITES.includes(who) && siteEpoch(who) > 0 && epoch === epochOf(who) ? who : null;
}
const requireAdmin = async (c, next) => {
  const role = roleOf(getCookie(c, "aq_admin"));
  if (!role || !mayUseHost(role, c.req.header("host"))) return c.json({ error: "unauthorized" }, 401);
  if (!mayOpen(role, c.req.path)) return c.json({ error: "This page belongs to another admin." }, 403);
  c.set("role", role);
  await next();
};
/** The site this admin is limited to, or "" for the owner. */
const scopeOf = (c) => (c.get("role") === "owner" ? "" : c.get("role"));

// ---------- public API ----------
app.get("/api/health", (c) => c.json({ ok: true }));

// live prices for the trading site (server/market.mjs); 30 snapshots a minute per visitor is plenty
addMarketRoutes(app, (c) => limited(`market:${ipOf(c)}`, 30, 60_000));
// prices sent by our own MT5 terminal at Orbex (server/orbex.mjs)
addOrbexRoutes(app, { limited, ipOf });
addChartRoutes(app, (c) => limited(`chart:${ipOf(c)}`, 60, 60_000));
addUsCalendarRoute(app, (c) => limited(`chart:${ipOf(c)}`, 60, 60_000));
// indicator study results (server/indicators.mjs); a visitor browsing markets and trade lists stays far below this
// the price of a signal that opened a trade is that trade's entry: hidden wherever the levels are (the trade is looked up first,
// because accessOf() starts a free trial for a new visitor)
const hidden = (c, symbol, tf) => tradeOpen(symbol, tf) && !accessOf(c).full;
addIndicatorRoutes(app, (c) => limited(`indicators:${ipOf(c)}`, 90, 60_000), hidden);

// the visitor's saved desk, opportunities, market view, developer submissions and the MetaTrader link
const roomy = (name, n) => (c) => limited(`${name}:${ipOf(c)}`, n, 60_000);
addProfileRoutes(app, { tooMany: roomy("my", 120) });
addSignalRoutes(app, { tooMany: roomy("opps", 60), accessOf });
addBriefRoutes(app, { tooMany: roomy("insights", 60) });
addSubmissionRoutes(app, { limited, ipOf, clean });
addMt5Routes(app, { limited, ipOf, clean });
// "Find the best numbers", accounts, and the bots people get with one
addOptimizeRoutes(app, { limited, ipOf, hidden });
addResearchRoutes(app, { limited, ipOf });
addAccountRoutes(app, { limited, ipOf, clean });
addBotFileRoutes(app, { limited, ipOf });

/** What the public pages need: contact details, bots, prices and added services. Also sent inline with each page. */
function publicConfig() {
  const s = getSettings();
  const extras = botExtras();
  const bots = db
    .prepare(
      "SELECT id, name, platform, desc_en, desc_ar, market, style, file_url, image_url, profit_pct, win_rate, max_dd, results_period, developer, price, created_at FROM bots WHERE visible = 1 ORDER BY sort, id",
    )
    .all()
    // a bot with a price is sold by message: its file link stays with the team
    .map((b) => {
      const paid = !isFree(b.price);
      const { locked = false, hosted = false } = extras.get(b.id) ?? {};
      // files uploaded here are got with an account, so the old outside link steps aside
      return { ...b, file_url: paid || hosted ? "" : b.file_url, paid, locked, hosted };
    });
  const prices = Object.fromEntries(db.prepare("SELECT key, value_en, value_ar FROM prices").all().map((p) => [p.key, p]));
  const services = db
    .prepare("SELECT id, category, title_en, title_ar, tag_en, tag_ar, desc_en, desc_ar, created_at FROM services WHERE visible = 1 ORDER BY sort, id")
    .all();
  // added services use the same price display as the built-in ones, under the key svc_<id>
  for (const r of db.prepare("SELECT id, price_en, price_ar FROM services WHERE visible = 1").all())
    prices[`svc_${r.id}`] = { key: `svc_${r.id}`, value_en: r.price_en, value_ar: r.price_ar };
  return {
    whatsapp: s.whatsapp || "+963 984 623 568",
    email: s.email || "",
    instagram: s.instagram || "",
    practiceTrades: Number(s.practice_trades || 4),
    bots,
    prices,
    services,
    indicators: publicIndicators(),
    features: { opportunities: s.feature_opportunities !== "0", insights: s.feature_insights !== "0", submissions: s.feature_submissions !== "0", mt5: s.feature_mt5 === "1", quant: s.feature_quant === "1", models: s.feature_quant === "1" && hasModels() },
    oppsLine: { en: s.opps_line_en || "", ar: s.opps_line_ar || "" },
    legal: { entity: s.legal_entity || "", law: s.legal_law || "", version: TERMS_VERSION },
  };
}
app.get("/api/public/config", (c) => c.json(publicConfig()));

// AlgoQuant's own Orbex referral link. The admin can save another one; an empty field falls back to this.
const ORBEX_REFERRAL_DEFAULT = "https://www.orbex.com/en/open-real-account?ref_id=1001872";
// http:// is upgraded to https://; anything that still isn't a valid https link falls back to ours,
// so an Orbex button never lands on the home page by mistake
const toHttps = (v) => String(v ?? "").trim().replace(/^http:\/\//i, "https://");
function orbexUrl(s = getSettings()) {
  const saved = toHttps(s.orbex_referral_url);
  return isHttpsUrl(saved) ? saved : ORBEX_REFERRAL_DEFAULT;
}

// Every Orbex button and logo links here, so clicks are counted and the referral link can change from the admin.
// /practice was removed from the trading site: send old links and search results to the home page
app.get("/practice", (c) => {
  const url = new URL(c.req.url);
  return c.redirect(`/${url.search}`, 301);
});

// the market view is part of the opportunities page now
app.get("/insights", (c) => {
  if (siteOf(c) !== "trading" && c.req.query("site") !== "trading" && ROOT_DOMAIN) return c.notFound();
  return c.redirect(`/opportunities${new URL(c.req.url).search}#view`, 301);
});

app.get("/go/orbex", (c) => {
  const url = orbexUrl();
  c.header("X-Robots-Tag", "noindex, nofollow");
  // same limit as /api/track: past it the visitor is still sent on, only the click isn't counted
  if (!limited(`track:${ipOf(c)}`, 120, 60_000)) db.prepare("INSERT INTO events (visitor_id, site, type, path, created_at) VALUES (?, ?, 'orbex_click', ?, ?)").run(
    clean(c.req.query("v"), 64) || null,
    clean(c.req.query("s"), 16) || "trading",
    clean(c.req.query("from"), 200),
    now(),
  );
  return c.redirect(url, 302);
});

app.post("/api/leads", async (c) => {
  if (limited(`lead:${ipOf(c)}`, 5, 60_000)) return c.json({ error: "slow down" }, 429);
  const b = await c.req.json().catch(() => ({}));
  const name = clean(b.name, 120);
  // the form sends WhatsApp and email separately; older clients send one "contact" field
  const legacy = clean(b.contact, 160);
  const email = [clean(b.email, 160), legacy].find(isEmail) || "";
  const phone = clean(b.phone, 40) || (legacy && !isEmail(legacy) ? legacy : "");
  const contact = [phone, email].filter(Boolean).join(" · ");
  if (!name || !contact) return c.json({ error: "name and contact are required" }, 400);
  const pairs = (v) =>
    (Array.isArray(v) ? v : [])
      .slice(0, 20)
      .map((d) => ({ q: clean(d?.q, 200), a: clean(d?.a, 1000) }))
      .filter((d) => d.q && d.a);
  const details = pairs(b.details);
  // the same answers in the visitor's language, only used for their confirmation email
  const detailsLocal = pairs(b.detailsLocal);
  const service = clean(b.service, 120);
  const site = siteOf(c);
  const r = db.prepare("INSERT INTO leads (site, name, contact, service, message, lang, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(
    siteOf(c),
    name,
    contact,
    service,
    clean(b.message, 2000),
    clean(b.lang, 4),
    JSON.stringify(details),
    now(),
  );
  notifyAdmin({
    type: "lead", site,
    title: `New lead: ${name}`,
    body: [service, contact].filter(Boolean).join(" · "),
    link: `/admin?tab=leads&lead=${r.lastInsertRowid}`,
  });
  sendLeadEmails({
    id: r.lastInsertRowid,
    site: siteOf(c),
    name,
    email,
    phone,
    service: clean(b.serviceLocal, 120) && clean(b.lang, 4) === "ar" ? clean(b.serviceLocal, 120) : service,
    teamService: service,
    details,
    detailsLocal,
    message: clean(b.message, 2000),
    lang: clean(b.lang, 4),
  });
  return c.json({ ok: true, emailed: Boolean(email) });
});

// Visitor analytics. A visitor id is only sent after the visitor accepts cookies;
// without consent we store an anonymous page view with no id.
app.post("/api/track", async (c) => {
  if (limited(`track:${ipOf(c)}`, 120, 60_000)) return c.json({ ok: true });
  const b = await c.req.json().catch(() => ({}));
  const consent = b.consent === true;
  db.prepare(
    "INSERT INTO events (visitor_id, site, type, path, ref, src, lang, device, country, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    consent ? clean(b.visitorId, 64) || null : null,
    clean(b.site, 16) || siteOf(c),
    clean(b.type, 32) || "pageview",
    clean(b.path, 200),
    consent ? clean(b.ref, 300) : null,
    consent && SOURCES.includes(b.src) ? b.src : null,
    clean(b.lang, 4),
    consent ? clean(b.device, 16) : null,
    consent ? clean(countryOf(c), 4) || null : null,
    consent ? clean(typeof b.meta === "string" ? b.meta : JSON.stringify(b.meta ?? ""), 500) : null,
    now(),
  );
  return c.json({ ok: true });
});

// Spend cap: per-address limits don't stop many addresses at once, so /api/chat and /api/demo together
// get at most `ai_daily_cap` OpenRouter calls a day (UTC). The count lives in settings so a restart keeps it.
const BUSY = {
  demo: { en: "That's a lot of demo for today 🙂 Carry on with us on WhatsApp or get a quote.", ar: "جرّبت كتير اليوم 🙂 كمّل معنا عالواتساب أو اطلب عرض سعر." },
  chat: { en: "Algo is busy right now 🙂 Message us on WhatsApp or get a quote.", ar: "Algo مشغول هلق 🙂 راسلنا عالواتساب أو اطلب عرض سعر." },
};
function aiCallAllowed() {
  const s = getSettings();
  const cap = Number.isFinite(Number(s.ai_daily_cap)) && s.ai_daily_cap !== "" ? Number(s.ai_daily_cap) : 400;
  const today = now().slice(0, 10);
  let use = { day: today, n: 0, alerted: false };
  try {
    const saved = JSON.parse(s.ai_usage || "{}");
    if (saved.day === today) use = { ...use, ...saved };
  } catch {
    /* start the day fresh */
  }
  if (use.n >= cap) {
    if (!use.alerted) {
      use.alerted = true;
      notifyAdmin({
        type: "security", site: "ai",
        title: "AI chat reached today's limit",
        body: `${use.n} calls to OpenRouter today (limit ${cap}). Algo and the demo answer "busy" until midnight UTC. Change the limit in Settings.`,
        link: "/admin?tab=settings",
      });
      setSetting("ai_usage", JSON.stringify(use));
    }
    return false;
  }
  use.n += 1;
  setSetting("ai_usage", JSON.stringify(use));
  return true;
}

/** The visitor has no free questions left with this bot: a 429 the pages recognise by X-Limit-Reached. */
function limitReached(c, lang, text = LIMIT_TEXT) {
  c.header("X-Limit-Reached", "1");
  c.header("X-Questions-Left", "0");
  return c.text(text[lang](), 429);
}
/** An access code (given once the visitor opens an Orbex account) lifts Algo's question limit on the trading site. */
const algoFree = (c, site) => site === "trading" && Boolean(profileOf(c)?.unlocked_at);
/** Passes on the AI stream with the visitor's cookie (set by takeQuestion) and how many questions are left. */
function withQuota(c, res, left) {
  const headers = new Headers(res.headers);
  if (left !== null) headers.set("X-Questions-Left", String(left));
  const cookie = c.res.headers.get("set-cookie");
  if (cookie) headers.append("Set-Cookie", cookie);
  return new Response(res.body, { status: res.status, headers });
}

// Algo guide agent: streams plain text from OpenRouter and saves the conversation.
// Only the new user message comes from the browser; earlier turns are read from the chats table,
// so a visitor can't put words in the assistant's mouth.
const CHAT_HISTORY = 12;
app.post("/api/chat", async (c) => {
  if (limited(`chat:${ipOf(c)}`, 20, 60_000)) return c.text("Too many messages, please wait a minute.", 429);
  if (!openrouterKey()) return c.text("The Algo assistant is not configured yet.", 503);
  const b = await c.req.json().catch(() => ({}));
  const sessionId = clean(b.sessionId, 64) || randomUUID();
  const site = ["ai", "trading", "hub"].includes(b.site) ? b.site : siteOf(c);
  const lang = b.lang === "ar" ? "ar" : "en";
  const sent = Array.isArray(b.messages) ? b.messages[b.messages.length - 1] : null;
  const text = sent?.role === "user" ? clean(sent.content, 1500) : clean(b.message, 1500);
  if (!text) return c.text("No message.", 400);
  const last = { role: "user", content: text };
  const past = db
    .prepare("SELECT role, content FROM chats WHERE session_id = ? ORDER BY id DESC LIMIT ?")
    .all(sessionId, CHAT_HISTORY)
    .reverse()
    .map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
  const history = [...past, last];
  if (!aiCallAllowed()) return c.text(BUSY.chat[lang], 429);
  const q = takeQuestion(c, "algo", ipOf(c), algoFree(c, site));
  if (!q.ok) return limitReached(c, lang, site === "trading" ? TRADING_LIMIT_TEXT : LIMIT_TEXT);

  const insert = db.prepare("INSERT INTO chats (session_id, site, role, content, created_at) VALUES (?, ?, ?, ?, ?)");
  const isNew = past.length === 0;
  insert.run(sessionId, site, "user", last.content, now());
  if (isNew) {
    notifyAdmin({
      type: "chat", site: site === "trading" ? "trading" : "ai",
      title: `New Algo chat · ${site === "trading" ? "Trading" : "AI"}`,
      body: last.content.slice(0, 140),
      link: `/admin?tab=chats&chat=${encodeURIComponent(sessionId)}`,
    });
  }

  const res = await streamCompletion({
    messages: [{ role: "system", content: buildSystemPrompt({ site, lang, market: site === "trading" ? marketContext() : "", style: Object.hasOwn(MODES, b.style) ? b.style : "" }) }, ...history],
    maxTokens: 600,
    temperature: 0.5,
    onDone: (full) => insert.run(sessionId, site, "assistant", full, now()),
  });
  if (!res) {
    q.refund();
    return c.text(lang === "ar" ? "صار في مشكلة، جرّب كمان شوي." : "Something went wrong, please try again.", 502);
  }
  res.headers.set("X-Session-Id", sessionId);
  return withQuota(c, res, q.left);
});

/** Calls OpenRouter and streams the reply back as plain text. Returns null if the call fails. */
async function streamCompletion({ messages, maxTokens, temperature, onDone }) {
  const upstream = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${openrouterKey()}`,
      "Content-Type": "application/json",
      "HTTP-Referer": `https://${process.env.ROOT_DOMAIN || "algoquant-sy.com"}`,
      "X-Title": "AlgoQuant",
    },
    body: JSON.stringify({
      model: aiModel(),
      stream: true,
      max_tokens: maxTokens,
      temperature,
      messages,
    }),
  }).catch(() => null);

  if (!upstream || !upstream.ok || !upstream.body) {
    const detail = upstream ? await upstream.text().catch(() => "") : "network error";
    console.error("[ai] OpenRouter error", upstream?.status, detail.slice(0, 300));
    return null;
  }

  let full = "";
  const decoder = new TextDecoder();
  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body.getReader();
      let buf = "";
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += decoder.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const t = line.trim();
            if (!t.startsWith("data:")) continue;
            const data = t.slice(5).trim();
            if (data === "[DONE]") continue;
            try {
              const delta = JSON.parse(data).choices?.[0]?.delta?.content;
              if (delta) {
                full += delta;
                controller.enqueue(new TextEncoder().encode(delta));
              }
            } catch {
              /* keep-alive comments and partial lines */
            }
          }
        }
      } finally {
        if (full && onDone) onDone(full);
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" } });
}

// Live agent demo on the AI home page. Short replies and tight limits keep the cost small.
const DEMO_MAX_REPLY = 600;
const DEMO_MAX_CHARS = 3000;
app.post("/api/demo", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const lang = b.lang === "ar" ? "ar" : "en";
  const busy = BUSY.demo[lang];
  // flood guard only: many phones in Syria share one IP address. Fair use is the per-visitor question limit (server/ai.mjs).
  if (limited(`demo:${ipOf(c)}`, 40, 10 * 60_000)) return c.text(busy, 429);
  if (!openrouterKey()) return c.text("The demo is not configured yet.", 503);
  const agent = DEMO_AGENTS.includes(b.agent) ? b.agent : null;
  if (!agent) return c.text("Unknown agent.", 400);
  // Nothing is stored for the demo, so the history comes from the browser. Real demo replies are short
  // (250 tokens), so a long "assistant" turn was written by the visitor: drop it, and keep the total small.
  const history = (Array.isArray(b.messages) ? b.messages : [])
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .filter((m) => m.role === "user" || m.content.length <= DEMO_MAX_REPLY)
    .slice(-10)
    .map((m) => ({ role: m.role, content: clean(m.content, 400) }));
  while (history.length > 1 && history.reduce((n, m) => n + m.content.length, 0) > DEMO_MAX_CHARS) history.shift();
  if (history[history.length - 1]?.role !== "user") return c.text("No message.", 400);
  if (!aiCallAllowed()) return c.text(busy, 429);
  const q = takeQuestion(c, agent, ipOf(c));
  if (!q.ok) return limitReached(c, lang);

  const res = await streamCompletion({
    messages: [{ role: "system", content: demoPrompt(agent, lang) }, ...history],
    maxTokens: 250,
    temperature: 0.6,
  });
  if (!res) {
    q.refund();
    return c.text(lang === "ar" ? "صار في مشكلة، جرّب كمان شوي." : "Something went wrong, please try again.", 502);
  }
  return withQuota(c, res, q.left);
});

// Free questions left per bot for this visitor (the pages show it under the chat box).
app.get("/api/ai/quota", (c) => {
  const bots = String(c.req.query("bots") || "")
    .split(",")
    .filter((b) => b === "algo" || DEMO_AGENTS.includes(b))
    .slice(0, 10);
  c.header("Cache-Control", "no-store");
  const left = questionsLeft(c, bots, ipOf(c));
  if ("algo" in left && algoFree(c, c.req.query("site"))) left.algo = null;
  return c.json(left);
});

// The Content-Security-Policy runs in report-only mode: browsers send what it would have blocked here.
app.post("/api/csp-report", async (c) => {
  if (!limited(`csp:${ipOf(c)}`, 20, 60 * 60_000)) {
    const body = await c.req.text().catch(() => "");
    console.warn("[csp]", body.slice(0, 600));
  }
  return c.body(null, 204);
});

// Web Push for visitors: they opt in from the footer ("Get updates").
app.get("/api/push/key", (c) => c.json({ publicKey: vapidKeys().publicKey }));
app.post("/api/push/subscribe", async (c) => {
  if (limited(`push:${ipOf(c)}`, 10, 60 * 60_000)) return c.json({ error: "slow down" }, 429);
  const b = await c.req.json().catch(() => ({}));
  const sub = parseSubscription(b.subscription);
  if (!sub) return c.json({ error: "invalid subscription" }, 400);
  const site = ["ai", "trading"].includes(b.site) ? b.site : siteOf(c);
  saveSubscription(sub, "visitor", { site, lang: b.lang === "ar" ? "ar" : "en", device: clean(b.device, 16) });
  db.prepare("UPDATE push_subs SET topics = ? WHERE endpoint = ? AND audience = 'visitor'").run(cleanTopics(site, b.topics), sub.endpoint);
  return c.json({ ok: true });
});
// What this browser follows. The endpoint is the browser's own secret, so it doubles as the key.
app.post("/api/push/me", async (c) => {
  if (limited(`push-me:${ipOf(c)}`, 60, 60 * 60_000)) return c.json({ error: "slow down" }, 429);
  const b = await c.req.json().catch(() => ({}));
  const row = db.prepare("SELECT site, topics FROM push_subs WHERE endpoint = ? AND audience = 'visitor'").get(clean(b.endpoint, 1000));
  return c.json(row ? { subscribed: true, site: row.site, topics: row.topics } : { subscribed: false });
});
app.post("/api/push/topics", async (c) => {
  if (limited(`push-topics:${ipOf(c)}`, 60, 60 * 60_000)) return c.json({ error: "slow down" }, 429);
  const b = await c.req.json().catch(() => ({}));
  const row = db.prepare("SELECT id, site FROM push_subs WHERE endpoint = ? AND audience = 'visitor'").get(clean(b.endpoint, 1000));
  if (!row) return c.json({ error: "not subscribed" }, 404);
  const topics = cleanTopics(row.site, b.topics);
  db.prepare("UPDATE push_subs SET topics = ? WHERE id = ?").run(topics, row.id);
  return c.json({ ok: true, topics });
});
// The service worker reports a tap on a visitor notification, for the open counts in the admin.
app.post("/api/push/click", async (c) => {
  if (limited(`push-click:${ipOf(c)}`, 30, 60 * 60_000)) return c.json({ ok: true });
  const b = await c.req.json().catch(() => ({}));
  const id = Number(b.id);
  if (Number.isInteger(id) && id > 0) db.prepare("UPDATE broadcasts SET clicks = clicks + 1 WHERE id = ?").run(id);
  return c.json({ ok: true });
});
app.post("/api/push/unsubscribe", async (c) => {
  if (limited(`push-unsub:${ipOf(c)}`, 60, 60 * 60_000)) return c.json({ error: "slow down" }, 429);
  const b = await c.req.json().catch(() => ({}));
  removeSubscription(clean(b.endpoint, 1000), "visitor");
  return c.json({ ok: true });
});

// ---------- admin API ----------
const audit = (c, action, detail = "", who = c.get("role") ?? "") =>
  db.prepare("INSERT INTO audit_log (action, detail, ip, who, created_at) VALUES (?, ?, ?, ?, ?)").run(action, String(detail).slice(0, 500), ipOf(c), who, now());

// On top of the per-address limit: if many addresses fail together (more than 20 in an hour),
// login closes for everyone for 15 minutes.
const GLOBAL_FAILS = 20;
const LOCKOUT_MS = 15 * 60_000;
let loginFails = [];
let loginLockedUntil = 0;
function loginFailed(c) {
  const t = Date.now();
  loginFails = loginFails.filter((x) => t - x < 60 * 60_000);
  loginFails.push(t);
  if (loginFails.length <= GLOBAL_FAILS) return;
  loginFails = [];
  loginLockedUntil = t + LOCKOUT_MS;
  audit(c, "login.lockout", `more than ${GLOBAL_FAILS} failed logins in an hour; locked for 15 minutes`);
  notifyAdmin({
    type: "security",
    title: "Admin login locked for 15 minutes",
    body: `More than ${GLOBAL_FAILS} wrong passwords in the last hour. Someone may be guessing it.`,
    link: "/admin?tab=activity",
  });
}

const COOKIE_OPTS = { httpOnly: true, secure: IS_PROD, sameSite: "Lax", path: "/", maxAge: 60 * 60 * 24 * 7 };
app.post("/api/admin/login", async (c) => {
  if (Date.now() < loginLockedUntil) return c.json({ error: "Login is locked for a few minutes after too many wrong passwords." }, 429);
  if (limited(`login:${ipOf(c)}`, 8, 15 * 60_000)) return c.json({ error: "too many attempts" }, 429);
  if (!ADMIN_PASSWORD && !storedPasswordHash()) return c.json({ error: "ADMIN_PASSWORD is not set on the server" }, 503);
  if (loginBlocked()) return c.json({ error: `Login is off: set ADMIN_PASSWORD (at least ${MIN_PASSWORD} characters) and SESSION_SECRET on the server.` }, 503);
  const { username, password } = await c.req.json().catch(() => ({}));
  const who = cleanUsername(username) === ownerUsername() ? (passwordMatches(password) ? "admin" : null) : await siteByLogin(username, password);
  if (!who) {
    audit(c, "login.failed");
    loginFailed(c);
    return c.json({ error: "wrong username or password" }, 401);
  }
  const role = who === "admin" ? "owner" : who;
  // said only after the right password, so it tells a stranger nothing
  if (!mayUseHost(role, c.req.header("host"))) return c.json({ error: "This account belongs to the other site. Sign in there.", site: role }, 403);
  if (role !== "owner") signedIn(role);
  audit(c, "login", "", role);
  setCookie(c, "aq_admin", makeToken(who), COOKIE_OPTS);
  return c.json({ ok: true, role });
});
app.post("/api/admin/logout", (c) => {
  deleteCookie(c, "aq_admin", { path: "/" });
  return c.json({ ok: true });
});

const admin = new Hono();
admin.use("*", requireAdmin);
admin.get("/me", (c) => c.json({ ok: true, role: c.get("role"), username: usernameOf(c.get("role")) }));
addAdminRoutes(admin, { audit, clean, minPassword: MIN_PASSWORD, ownerPassword: passwordMatches });
addAccountAdminRoutes(admin, { audit, clean });
addAiAdminRoutes(admin, { audit, model: aiModel });
addInstagram(app, admin, { audit, model: aiModel, limited, ipOf });
addSignalAdminRoutes(admin, { audit, clean });
addBriefAdminRoutes(admin, { audit, clean });
addAccessAdminRoutes(admin, { audit, clean });
addMt5AdminRoutes(admin);
addResearchAdminRoutes(admin, { audit });
addCatalogAdminRoutes(admin, { audit, clean, isHttpsUrl, isSitePath });
addSubmissionAdminRoutes(admin, {
  audit,
  clean,
  // hidden until the admin adds the file link and switches it on, which is also when visitors are told about it
  publish: (b) =>
    Number(
      db
        .prepare(
          `INSERT INTO bots (name, platform, market, desc_en, desc_ar, visible, sort, profit_pct, win_rate, max_dd, results_period, results_at, developer, price, created_at)
           VALUES (?, ?, ?, ?, ?, 0, 99, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          b.name, b.platform, b.market, b.lang === "en" ? b.description.slice(0, 1500) : "", b.lang === "ar" ? b.description.slice(0, 1500) : "",
          optNum(b.tests.profit), optNum(b.tests.win), optNum(b.tests.dd), clean(b.tests.period, 40), b.tests.profit != null ? now() : null, b.developer, b.price, now(),
        ).lastInsertRowid,
    ),
});
// Ends every admin session, this one included. A site admin ends only their own.
admin.post("/logout-all", (c) => {
  if (scopeOf(c)) endSiteSessions(scopeOf(c));
  else setSetting("session_epoch", String(Number(sessionEpoch()) + 1));
  audit(c, "logout.all");
  deleteCookie(c, "aq_admin", { path: "/" });
  return c.json({ ok: true });
});
// Changes the admin password. Every other device is signed out; this one gets a fresh cookie.
admin.post("/password", async (c) => {
  if (limited(`password:${ipOf(c)}`, 5, 15 * 60_000)) return c.json({ error: "Too many tries. Wait 15 minutes." }, 429);
  const b = await c.req.json().catch(() => ({}));
  const next = typeof b.next === "string" ? b.next : "";
  const site = scopeOf(c);
  const right = site ? await sitePasswordOk(site, b.current) : passwordMatches(b.current);
  if (!right) {
    audit(c, "password.failed");
    return c.json({ error: "Your current password is wrong." }, 400);
  }
  if (next.length < MIN_PASSWORD) return c.json({ error: `The new password needs at least ${MIN_PASSWORD} characters.` }, 400);
  if (next.length > 200) return c.json({ error: "The new password is too long (200 characters at most)." }, 400);
  if (next === b.current) return c.json({ error: "Choose a different password." }, 400);
  if (site) await setSitePassword(site, next);
  else {
    setSetting("admin_password_hash", hashPassword(next));
    setSetting("session_epoch", String(Number(sessionEpoch()) + 1));
  }
  audit(c, "password.change");
  setCookie(c, "aq_admin", makeToken(site || "admin"), COOKIE_OPTS);
  return c.json({ ok: true });
});

// Badge counts for the sidebar and the bell.
admin.get("/summary", (c) => {
  const s = scopeOf(c);
  return c.json({
    newLeads: db.prepare("SELECT COUNT(*) AS n FROM leads WHERE status = 'new' AND ? IN ('', site)").get(s).n,
    unread: db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE read = 0 AND ? IN ('', site)").get(s).n,
    igWaiting: s === "trading" ? 0 : igWaiting(),
    newSubmissions: s === "ai" ? 0 : db.prepare("SELECT COUNT(*) AS n FROM submissions WHERE status = 'new'").get().n,
  });
});

// ----- settings -----
const SETTING_KEYS = [
  "orbex_referral_url", "whatsapp", "email", "instagram", "practice_trades", "openrouter_model", "notify_lead", "notify_chat", "notify_stale",
  "google_site_verification", "bing_site_verification",
  "market_alerts", "market_th_BTC", "market_th_ETH", "market_th_GOLD", "market_cooldown_h", "market_daily_max",
  "ai_daily_cap", "ai_questions_per_bot", "ai_questions_algo", "ai_questions_scope",
  "feature_opportunities", "feature_insights", "feature_submissions", "feature_mt5", "feature_quant", "mt5_download_url",
  "opps_mode", "brief_mode", "opps_line_en", "opps_line_ar", "legal_entity", "legal_law", "notify_submission", "feature_trial", "trial_days", "licence_brokers",
];
admin.get("/settings", (c) => {
  const s = getSettings();
  let aiToday = 0;
  try {
    const use = JSON.parse(s.ai_usage || "{}");
    if (use.day === now().slice(0, 10)) aiToday = use.n;
  } catch {
    /* none today */
  }
  const mine = Object.fromEntries(settingsFor(c.get("role"), SETTING_KEYS).map((k) => [k, s[k] ?? ""]));
  return c.json({ ...mine, ...(scopeOf(c) === "trading" ? {} : { ai_calls_today: aiToday }), ...(scopeOf(c) ? {} : { offsite_backup: offsiteBackupStatus() }) });
});
admin.put("/settings", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const orbex = toHttps(clean(String(b.orbex_referral_url ?? ""), 1000));
  if ("orbex_referral_url" in b) b.orbex_referral_url = orbex;
  if (orbex && !isHttpsUrl(orbex)) return c.json({ error: "The Orbex referral link must start with https://" }, 400);
  if (b.mt5_download_url && !isHttpsUrl(String(b.mt5_download_url).trim())) return c.json({ error: "The connector download link must start with https://" }, 400);
  if ("ai_daily_cap" in b && !/^\d{1,6}$/.test(String(b.ai_daily_cap).trim())) return c.json({ error: "The daily AI limit must be a whole number (0 turns the AI off)." }, 400);
  if ("ai_questions_per_bot" in b && String(b.ai_questions_per_bot).trim() !== "" && !/^\d{1,3}$/.test(String(b.ai_questions_per_bot).trim()))
    return c.json({ error: "Questions per bot must be a whole number (0 means no limit)." }, 400);
  if ("ai_questions_algo" in b && !/^\d{0,3}$/.test(String(b.ai_questions_algo).trim()))
    return c.json({ error: "Algo questions must be a whole number (0 means no limit)." }, 400);
  if ("trial_days" in b && String(b.trial_days).trim() !== "" && !/^\d{1,3}$/.test(String(b.trial_days).trim())) return c.json({ error: "Free days must be a whole number." }, 400);
  if ("ai_questions_scope" in b && !["all", "mobile", ""].includes(String(b.ai_questions_scope))) return c.json({ error: "Unknown setting for who gets the question limit." }, 400);
  const changed = [];
  const s = getSettings();
  for (const k of settingsFor(c.get("role"), SETTING_KEYS)) {
    if (!(k in b)) continue;
    const v = clean(String(b[k] ?? ""), 1000);
    if ((s[k] ?? "") !== v) changed.push(k);
    setSetting(k, v);
  }
  if (changed.length) audit(c, "settings.update", changed.join(", "));
  return c.json({ ok: true });
});

// ----- bots -----
admin.get("/bots", (c) =>
  c.json(
    db
      .prepare(
        `SELECT b.*, (SELECT COUNT(*) FROM bot_files f WHERE f.bot_id = b.id) AS files,
           (SELECT COUNT(*) FROM bot_grants g WHERE g.bot_id = b.id AND g.revoked_at IS NULL) AS customers FROM bots b ORDER BY b.sort, b.id`,
      )
      .all()
      // the lock's secret only leaves inside the licence code file
      .map(({ lock_secret, ...b }) => b),
  ),
);
addBotFileAdminRoutes(admin, { audit, clean, onChange: () => pagesChanged("trading", ["/bots"]) });
/** A number with up to 2 decimals, or null when empty. */
const optNum = (v) => (v === "" || v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 100) / 100);
const botFields = (b) => ({
  name: clean(b.name, 120),
  platform: b.platform === "MQL4" ? "MQL4" : "MQL5",
  market: clean(b.market, 80),
  style: Object.hasOwn(MODES, b.style) ? b.style : "both",
  desc_en: clean(b.desc_en, 1500),
  desc_ar: clean(b.desc_ar, 1500),
  file_url: clean(b.file_url, 500),
  image_url: clean(b.image_url, 500),
  visible: b.visible ? 1 : 0,
  sort: Number.isFinite(Number(b.sort)) ? Number(b.sort) : 0,
  profit_pct: optNum(b.profit_pct),
  win_rate: optNum(b.win_rate),
  max_dd: optNum(b.max_dd),
  results_period: clean(b.results_period, 40),
  developer: clean(b.developer, 120),
  price: clean(b.price, 60),
});
const RESULT_KEYS = ["profit_pct", "win_rate", "max_dd", "results_period"];
/** The file and image links show on the public Bot Vault. */
function botUrlError(f) {
  if (f.file_url && !isHttpsUrl(f.file_url)) return "The file link must start with https://";
  if (f.image_url && !isHttpsUrl(f.image_url) && !isSitePath(f.image_url)) return "The image link must start with https:// (or be a path on this site, like /brand/bot.png)";
  return "";
}
admin.post("/bots", async (c) => {
  const f = botFields(await c.req.json().catch(() => ({})));
  if (!f.name) return c.json({ error: "name is required" }, 400);
  if (botUrlError(f)) return c.json({ error: botUrlError(f) }, 400);
  const r = db
    .prepare(
      `INSERT INTO bots (name, platform, market, style, desc_en, desc_ar, file_url, image_url, visible, sort, profit_pct, win_rate, max_dd, results_period, results_at, developer, price, created_at)
       VALUES (@name, @platform, @market, @style, @desc_en, @desc_ar, @file_url, @image_url, @visible, @sort, @profit_pct, @win_rate, @max_dd, @results_period, @results_at, @developer, @price, @created_at)`,
    )
    .run({ ...f, results_at: f.profit_pct != null ? now() : null, created_at: now() });
  audit(c, "bot.create", f.name);
  if (f.visible) pagesChanged("trading", ["/bots"]);
  // a new bot that shows on the site: offer to tell visitors
  return c.json({ id: r.lastInsertRowid, push: f.visible ? draftNewBot(f) : null });
});
admin.put("/bots/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const b = await c.req.json().catch(() => ({}));
  const f = botFields(b);
  if (!f.name) return c.json({ error: "name is required" }, 400);
  if (botUrlError(f)) return c.json({ error: botUrlError(f) }, 400);
  const old = db.prepare("SELECT * FROM bots WHERE id = ?").get(id);
  if (!old) return c.json({ error: "not found" }, 404);
  const resultsChanged = RESULT_KEYS.some((k) => (old[k] ?? null) !== (f[k] ?? null) && !(k === "results_period" && !old[k] && !f[k]));
  db.prepare(
    `UPDATE bots SET name=@name, platform=@platform, market=@market, style=@style, desc_en=@desc_en, desc_ar=@desc_ar, file_url=@file_url, image_url=@image_url,
       visible=@visible, sort=@sort, profit_pct=@profit_pct, win_rate=@win_rate, max_dd=@max_dd, results_period=@results_period, results_at=@results_at, developer=@developer, price=@price WHERE id=@id`,
  ).run({ ...f, style: b.style === undefined ? old.style : f.style, results_at: resultsChanged ? now() : old.results_at, id }); // an admin page opened before the style existed doesn't send it
  audit(c, "bot.update", f.name);
  if (f.visible || old.visible) pagesChanged("trading", ["/bots"]);
  // Offer a notification only for news: the bot just went live, or it has new results. Other edits stay quiet.
  let push = null;
  if (f.visible && !old.visible) push = draftNewBot(f);
  else if (f.visible && resultsChanged && f.profit_pct != null) push = draftBotResults(f);
  return c.json({ ok: true, push });
});
admin.delete("/bots/:id", (c) => {
  const bot = db.prepare("SELECT name FROM bots WHERE id = ?").get(Number(c.req.param("id")));
  const files = beforeBotDelete(Number(c.req.param("id")));
  if (files.error) return c.json({ error: files.error }, 409);
  db.prepare("DELETE FROM bots WHERE id = ?").run(Number(c.req.param("id")));
  files.cleanup();
  if (bot) audit(c, "bot.delete", bot.name);
  pagesChanged("trading", ["/bots"]);
  return c.json({ ok: true });
});

// ----- prices -----
admin.get("/prices", (c) => c.json(db.prepare("SELECT * FROM prices ORDER BY key").all()));
admin.put("/prices", async (c) => {
  const rows = await c.req.json().catch(() => []);
  const before = Object.fromEntries(db.prepare("SELECT key, value_en, value_ar FROM prices").all().map((p) => [p.key, p]));
  const up = db.prepare(
    "INSERT INTO prices (key, value_en, value_ar) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value_en = excluded.value_en, value_ar = excluded.value_ar",
  );
  db.transaction(() => {
    for (const r of Array.isArray(rows) ? rows : []) if (r?.key) up.run(clean(r.key, 60), clean(r.value_en, 80), clean(r.value_ar, 80));
  })();
  audit(c, "prices.update");
  pagesChanged("ai", ["/agents", "/systems", "/websites", "/automations"]);
  // prices that were set or changed (a cleared price is not news)
  const changes = (Array.isArray(rows) ? rows : [])
    .map((r) => ({ key: clean(r?.key, 60), value_en: clean(r?.value_en, 80), value_ar: clean(r?.value_ar, 80) }))
    .filter((r) => r.key && (r.value_en || r.value_ar))
    .filter((r) => r.value_en !== (before[r.key]?.value_en ?? "") || r.value_ar !== (before[r.key]?.value_ar ?? ""));
  return c.json({ ok: true, push: changes.length ? draftPrices(changes) : null });
});

// ----- AI services added from the admin -----
const SERVICE_CATEGORIES = ["agents", "systems", "websites", "automations"];
const serviceFields = (b) => ({
  category: SERVICE_CATEGORIES.includes(b.category) ? b.category : "agents",
  title_en: clean(b.title_en, 80),
  title_ar: clean(b.title_ar, 80),
  tag_en: clean(b.tag_en, 60),
  tag_ar: clean(b.tag_ar, 60),
  desc_en: clean(b.desc_en, 600),
  desc_ar: clean(b.desc_ar, 600),
  price_en: clean(b.price_en, 80),
  price_ar: clean(b.price_ar, 80),
  visible: b.visible ? 1 : 0,
  sort: Number.isFinite(Number(b.sort)) ? Number(b.sort) : 0,
});
admin.get("/services", (c) => c.json(db.prepare("SELECT * FROM services ORDER BY category, sort, id").all()));
admin.post("/services", async (c) => {
  const f = serviceFields(await c.req.json().catch(() => ({})));
  if (!f.title_en && !f.title_ar) return c.json({ error: "Write a name in English or Arabic." }, 400);
  const r = db
    .prepare(
      `INSERT INTO services (category, title_en, title_ar, tag_en, tag_ar, desc_en, desc_ar, price_en, price_ar, visible, sort, created_at)
       VALUES (@category, @title_en, @title_ar, @tag_en, @tag_ar, @desc_en, @desc_ar, @price_en, @price_ar, @visible, @sort, @created_at)`,
    )
    .run({ ...f, created_at: now() });
  audit(c, "service.create", f.title_en || f.title_ar);
  if (f.visible) pagesChanged("ai", [`/${f.category}`]);
  return c.json({ id: r.lastInsertRowid, push: f.visible ? draftNewService(f) : null });
});
admin.put("/services/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const f = serviceFields(await c.req.json().catch(() => ({})));
  if (!f.title_en && !f.title_ar) return c.json({ error: "Write a name in English or Arabic." }, 400);
  const old = db.prepare("SELECT visible FROM services WHERE id = ?").get(id);
  if (!old) return c.json({ error: "not found" }, 404);
  db.prepare(
    `UPDATE services SET category=@category, title_en=@title_en, title_ar=@title_ar, tag_en=@tag_en, tag_ar=@tag_ar, desc_en=@desc_en,
       desc_ar=@desc_ar, price_en=@price_en, price_ar=@price_ar, visible=@visible, sort=@sort WHERE id=@id`,
  ).run({ ...f, id });
  audit(c, "service.update", f.title_en || f.title_ar);
  pagesChanged("ai", [`/${f.category}`]);
  return c.json({ ok: true, push: f.visible && !old.visible ? draftNewService(f) : null });
});
admin.delete("/services/:id", (c) => {
  const s = db.prepare("SELECT title_en, title_ar FROM services WHERE id = ?").get(Number(c.req.param("id")));
  db.prepare("DELETE FROM services WHERE id = ?").run(Number(c.req.param("id")));
  if (s) audit(c, "service.delete", s.title_en || s.title_ar);
  pagesChanged("ai", ["/agents", "/systems", "/websites", "/automations"]);
  return c.json({ ok: true });
});

// ----- leads -----
const LEAD_STATUSES = ["new", "contacted", "qualified", "won", "lost"];
admin.get("/leads", (c) => c.json(db.prepare("SELECT * FROM leads WHERE ? IN ('', site) ORDER BY id DESC LIMIT 2000").all(scopeOf(c))));
admin.patch("/leads/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const b = await c.req.json().catch(() => ({}));
  const lead = db.prepare("SELECT * FROM leads WHERE id = ? AND ? IN ('', site)").get(id, scopeOf(c));
  if (!lead) return c.json({ error: "not found" }, 404);
  const status = LEAD_STATUSES.includes(b.status) ? b.status : lead.status;
  const notes = "notes" in b ? clean(String(b.notes ?? ""), 4000) : lead.notes;
  db.prepare("UPDATE leads SET status = ?, notes = ?, updated_at = ? WHERE id = ?").run(status, notes, now(), id);
  if (status !== lead.status) audit(c, "lead.status", `${lead.name}: ${lead.status} → ${status}`);
  return c.json({ ok: true });
});
admin.delete("/leads/:id", (c) => {
  const lead = db.prepare("DELETE FROM leads WHERE id = ? AND ? IN ('', site) RETURNING name").get(Number(c.req.param("id")), scopeOf(c));
  if (lead) audit(c, "lead.delete", lead.name);
  return c.json({ ok: true });
});

// ----- chats -----
admin.get("/chats", (c) => {
  const q = clean(c.req.query("q"), 100);
  const where = q ? "AND session_id IN (SELECT session_id FROM chats WHERE content LIKE ? ESCAPE '\\')" : "";
  const args = q ? [`%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`] : [];
  const sessions = db
    .prepare(
      `SELECT session_id, site, MIN(created_at) AS started, MAX(created_at) AS last, COUNT(*) AS messages,
        (SELECT content FROM chats c2 WHERE c2.session_id = chats.session_id AND c2.role = 'user' ORDER BY id LIMIT 1) AS preview
       FROM chats WHERE (? = '' OR CASE WHEN site = 'trading' THEN 'trading' ELSE 'ai' END = ?) ${where} GROUP BY session_id ORDER BY last DESC LIMIT 300`,
    )
    .all(scopeOf(c), scopeOf(c), ...args);
  return c.json(sessions);
});
/** A conversation started on the old hub page counts as the AI site's. */
const CHAT_MINE = "(? = '' OR CASE WHEN site = 'trading' THEN 'trading' ELSE 'ai' END = ?)";
admin.get("/chats/:id", (c) =>
  c.json(db.prepare(`SELECT role, content, created_at FROM chats WHERE session_id = ? AND ${CHAT_MINE} ORDER BY id`).all(c.req.param("id"), scopeOf(c), scopeOf(c))),
);
admin.delete("/chats/:id", (c) => {
  const n = db.prepare(`DELETE FROM chats WHERE session_id = ? AND ${CHAT_MINE}`).run(c.req.param("id"), scopeOf(c), scopeOf(c)).changes;
  if (n) audit(c, "chat.delete", `${n} messages`);
  return c.json({ ok: true });
});

// ----- stats -----
/** How many visitors follow each topic: every site's for the owner, their own for a site admin. */
const topicsFor = (scope) => (scope ? { [scope]: topicCounts()[scope] ?? {} } : topicCounts());
admin.get("/stats", (c) => {
  const days = Math.min(Math.max(Number(c.req.query("days") || 30), 1), 365);
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const prevSince = new Date(Date.now() - 2 * days * 864e5).toISOString();
  const scope = scopeOf(c);
  // one of two fixed words, never text from a request
  const mine = SITES.includes(scope) ? `AND site = '${scope}'` : "";
  const q = (sql) => db.prepare(sql).all(since);
  const totalsSql = `SELECT
      COALESCE(SUM(type = 'pageview'), 0) AS pageviews,
      COUNT(DISTINCT visitor_id) AS visitors,
      COALESCE(SUM(type = 'orbex_click'), 0) AS orbex_clicks,
      COALESCE(SUM(type = 'practice_trade'), 0) AS practice_trades,
      COALESCE(SUM(type = 'consent' AND meta = 'accepted'), 0) AS consent_accepted,
      COALESCE(SUM(type = 'consent' AND meta = 'essential'), 0) AS consent_essential
    FROM events WHERE created_at >= ? AND created_at < ? ${mine}`;
  const end = "9999";
  const totals = db.prepare(totalsSql).get(since, end);
  const prevTotals = db.prepare(totalsSql).get(prevSince, since);
  const count = (sql, a, b) => db.prepare(sql).get(a, b).n;
  totals.leads = count(`SELECT COUNT(*) AS n FROM leads WHERE created_at >= ? AND created_at < ? ${mine}`, since, end);
  prevTotals.leads = count(`SELECT COUNT(*) AS n FROM leads WHERE created_at >= ? AND created_at < ? ${mine}`, prevSince, since);
  totals.chats = count(`SELECT COUNT(DISTINCT session_id) AS n FROM chats WHERE created_at >= ? AND created_at < ? ${mine}`, since, end);
  prevTotals.chats = count(`SELECT COUNT(DISTINCT session_id) AS n FROM chats WHERE created_at >= ? AND created_at < ? ${mine}`, prevSince, since);
  // one row per visitor and day (Syria's), with what came with that day's first event. Any event counts: someone who
  // accepts cookies on the first page and leaves has only the "consent" one.
  const visits = db
    .prepare(`SELECT visitor_id, MIN(created_at) AS created_at, src, ref FROM events WHERE visitor_id IS NOT NULL ${mine} GROUP BY visitor_id, date(created_at, '+3 hours') ORDER BY created_at`)
    .all();
  const views = db.prepare(`SELECT COUNT(visitor_id) AS withId, COUNT(*) AS views FROM events WHERE type = 'pageview' AND created_at >= ? ${mine}`).get(since);
  return c.json({
    days,
    totals,
    retention: { ...retention(visits, days), ...views },
    prevTotals,
    // kept for older admin builds
    leads: totals.leads,
    chats: totals.chats,
    bySite: q(`SELECT site, COUNT(*) AS n FROM events WHERE type = 'pageview' AND created_at >= ? ${mine} GROUP BY site`),
    byDay: q(
      `SELECT substr(created_at, 1, 10) AS day, SUM(type = 'pageview') AS n, COUNT(DISTINCT visitor_id) AS visitors,
        SUM(type = 'orbex_click') AS orbex FROM events WHERE created_at >= ? ${mine} GROUP BY day ORDER BY day`,
    ),
    leadsByDay: q(`SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM leads WHERE created_at >= ? ${mine} GROUP BY day ORDER BY day`),
    topPages: q(
      `SELECT site, path, COUNT(*) AS n FROM events WHERE type = 'pageview' AND created_at >= ? ${mine} GROUP BY site, path ORDER BY n DESC LIMIT 12`,
    ),
    referrers: q(
      `SELECT ref, COUNT(*) AS n FROM events WHERE type = 'pageview' AND ref IS NOT NULL AND ref != '' AND created_at >= ? ${mine} GROUP BY ref ORDER BY n DESC LIMIT 10`,
    ),
    countries: q(
      `SELECT country, COUNT(DISTINCT visitor_id) AS n FROM events WHERE country IS NOT NULL AND created_at >= ? ${mine} GROUP BY country ORDER BY n DESC LIMIT 10`,
    ),
    devices: q(
      `SELECT device, COUNT(DISTINCT visitor_id) AS n FROM events WHERE device IS NOT NULL AND created_at >= ? ${mine} GROUP BY device ORDER BY n DESC`,
    ),
    langs: q(`SELECT lang, COUNT(*) AS n FROM events WHERE type = 'pageview' AND lang IS NOT NULL AND lang != '' AND created_at >= ? ${mine} GROUP BY lang ORDER BY n DESC`),
    leadsByStatus: db.prepare(`SELECT status, COUNT(*) AS n FROM leads WHERE 1 ${mine} GROUP BY status`).all(),
    leadsByService: q(`SELECT service, COUNT(*) AS n FROM leads WHERE created_at >= ? AND service != '' ${mine} GROUP BY service ORDER BY n DESC LIMIT 8`),
    recentLeads: db.prepare(`SELECT id, name, contact, service, site, status, created_at FROM leads WHERE 1 ${mine} ORDER BY id DESC LIMIT 6`).all(),
    pushSubscribers: db.prepare(`SELECT COUNT(*) AS n FROM push_subs WHERE audience = 'visitor' ${mine}`).get().n,
    pushBySite: db.prepare(`SELECT site, COUNT(*) AS n FROM push_subs WHERE audience = 'visitor' ${mine} GROUP BY site`).all(),
    pushTopics: topicsFor(scope),
    recentBroadcasts: db.prepare("SELECT id, title_en, title_ar, site, kind, sent, clicks, created_at FROM broadcasts WHERE ? = '' OR site IN (?, 'all') ORDER BY id DESC LIMIT 5").all(scope, scope),
    staleLeads: db.prepare(`SELECT COUNT(*) AS n FROM leads WHERE status = 'new' AND created_at <= ? ${mine}`).get(new Date(Date.now() - 864e5).toISOString()).n,
  });
});

// ----- notifications: inbox, devices, broadcasts -----
admin.get("/notifications", (c) => {
  const limit = Math.min(Number(c.req.query("limit") || 30), 200);
  const s = scopeOf(c);
  return c.json({
    unread: db.prepare("SELECT COUNT(*) AS n FROM notifications WHERE read = 0 AND ? IN ('', site)").get(s).n,
    items: db.prepare("SELECT * FROM notifications WHERE ? IN ('', site) ORDER BY id DESC LIMIT ?").all(s, limit),
  });
});
admin.post("/notifications/read", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (Number.isFinite(Number(b.id))) db.prepare("UPDATE notifications SET read = 1 WHERE id = ? AND ? IN ('', site)").run(Number(b.id), scopeOf(c));
  else db.prepare("UPDATE notifications SET read = 1 WHERE read = 0 AND ? IN ('', site)").run(scopeOf(c));
  return c.json({ ok: true });
});
admin.delete("/notifications", (c) => {
  db.prepare("DELETE FROM notifications WHERE ? IN ('', site)").run(scopeOf(c));
  return c.json({ ok: true });
});

admin.get("/push/status", (c) => {
  const s = scopeOf(c);
  return c.json({
    publicKey: vapidKeys().publicKey,
    adminDevices: db.prepare("SELECT id, site, device, created_at, last_ok_at FROM push_subs WHERE audience = 'admin' AND ? IN ('', scope) ORDER BY id DESC").all(s),
    visitors: {
      total: db.prepare("SELECT COUNT(*) AS n FROM push_subs WHERE audience = 'visitor' AND ? IN ('', site)").get(s).n,
      bySite: db.prepare("SELECT site, COUNT(*) AS n FROM push_subs WHERE audience = 'visitor' AND ? IN ('', site) GROUP BY site").all(s),
      byLang: db.prepare("SELECT lang, COUNT(*) AS n FROM push_subs WHERE audience = 'visitor' AND ? IN ('', site) GROUP BY lang").all(s),
      byTopic: topicsFor(s),
    },
  });
});
const adminLang = (v) => (v === "ar" ? "ar" : "en");
admin.post("/push/check", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const row = db.prepare("SELECT id FROM push_subs WHERE endpoint = ? AND audience = 'admin' AND scope = ?").get(clean(b.endpoint, 1000), scopeOf(c));
  // the device follows the language its admin is used in
  if (row && b.lang) db.prepare("UPDATE push_subs SET lang = ? WHERE id = ?").run(adminLang(b.lang), row.id);
  return c.json({ registered: Boolean(row), id: row?.id ?? null });
});
admin.post("/push/subscribe", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const sub = parseSubscription(b.subscription);
  if (!sub) return c.json({ error: "invalid subscription" }, 400);
  saveSubscription(sub, "admin", { site: siteOf(c), lang: adminLang(b.lang), device: clean(b.device, 40) });
  db.prepare("UPDATE push_subs SET scope = ? WHERE endpoint = ? AND audience = 'admin'").run(scopeOf(c), sub.endpoint);
  audit(c, "push.device_added", clean(b.device, 40));
  return c.json({ ok: true });
});
admin.post("/push/unsubscribe", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  if (Number.isFinite(Number(b.id))) db.prepare("DELETE FROM push_subs WHERE id = ? AND audience = 'admin' AND ? IN ('', scope)").run(Number(b.id), scopeOf(c));
  else removeSubscription(clean(b.endpoint, 1000), "admin");
  audit(c, "push.device_removed");
  return c.json({ ok: true });
});
admin.post("/push/test", async (c) => {
  const rows = db.prepare("SELECT * FROM push_subs WHERE audience = 'admin' AND ? IN ('', scope)").all(scopeOf(c));
  if (!rows.length) return c.json({ error: "No devices are set up for alerts yet." }, 400);
  const r = await sendToRows(rows, (row) => adminAlert(row, { type: "test", title: "AlgoQuant Admin", body: "Test alert: notifications are working ✅" }, "/admin?tab=notifications"));
  return c.json(r);
});

admin.get("/broadcasts", (c) => c.json(db.prepare("SELECT * FROM broadcasts WHERE ? = '' OR site IN (?, 'all') ORDER BY id DESC LIMIT 100").all(scopeOf(c), scopeOf(c))));
admin.post("/broadcasts", async (c) => {
  if (limited("broadcast", 10, 60 * 60_000)) return c.json({ error: "Too many broadcasts this hour." }, 429);
  const b = await c.req.json().catch(() => ({}));
  const topic = siteOfTopic(b.topic) ? b.topic : "";
  const m = {
    title_en: clean(b.title_en, 80),
    title_ar: clean(b.title_ar, 80),
    body_en: clean(b.body_en, 240),
    body_ar: clean(b.body_ar, 240),
    url: clean(b.url, 300) || "/",
    // a topic belongs to one site, so it decides where the message goes
    site: topic ? siteOfTopic(topic) : ["ai", "trading"].includes(b.site) ? b.site : "all",
    topic,
    kind: b.kind === "suggested" ? "suggested" : "manual",
  };
  // a site admin writes to their own visitors only
  if (scopeOf(c) && topic && m.site !== scopeOf(c)) return c.json({ error: "That topic belongs to the other site." }, 403);
  if (scopeOf(c)) m.site = scopeOf(c);
  if (!m.title_en && !m.title_ar) return c.json({ error: "Write a title in English or Arabic." }, 400);
  // links must stay on our own sites
  if (!m.url.startsWith("/") || m.url.startsWith("//")) return c.json({ error: "The link must be a path on the site, like /bots" }, 400);
  const r = await deliver(m);
  audit(c, "broadcast.send", `${m.title_en || m.title_ar} → ${r.sent} sent`);
  return c.json(r);
});
// How many visitors a message would reach, and when that site last got one.
admin.get("/push/audience", (c) => {
  const topic = siteOfTopic(c.req.query("topic")) ? c.req.query("topic") : "";
  let site = topic ? siteOfTopic(topic) : ["ai", "trading"].includes(c.req.query("site")) ? c.req.query("site") : "all";
  if (scopeOf(c) && site !== scopeOf(c)) {
    if (topic) return c.json({ n: 0, lastSentAt: null });
    site = scopeOf(c);
  }
  return c.json({ n: subscribersFor(site, topic).length, lastSentAt: site === "all" ? null : lastSentAt(site) });
});

// ----- market move alerts -----
admin.get("/market", async (c) => c.json(await marketStatus()));
admin.post("/market/check", async (c) => {
  if (limited("market-check", 6, 60_000)) return c.json({ error: "slow down" }, 429);
  await checkMarkets();
  return c.json(await marketStatus());
});

// ----- indicator study -----
admin.get("/indicators", (c) => c.json(studyStatus()));
admin.post("/indicators/run", (c) => {
  if (limited("indicators-run", 3, 60 * 60_000)) return c.json({ error: "Already run several times this hour. Try later." }, 429);
  if (studyStatus().running) return c.json({ error: "The study is already running." }, 409);
  runStudy().catch((e) => console.error("[indicators]", e));
  audit(c, "indicators.run");
  return c.json(studyStatus());
});

// ----- search engines -----
admin.get("/indexing", (c) => c.json(indexingStatus()));
admin.post("/indexing/submit", async (c) => {
  if (limited("indexing-submit", 3, 60 * 60_000)) return c.json({ error: "Already sent several times this hour. Try later." }, 429);
  const r = await submitAll();
  audit(c, "indexing.submit", r.ok ? "all pages" : r.reason);
  return r.ok ? c.json({ ...r, status: indexingStatus() }) : c.json({ error: r.reason }, 400);
});

// ----- email: write and send from the admin -----
const EMAIL_PAGE = 30;
/** subject 1–200, body 1–20000, lang en|ar. Returns the clean values or { error }. */
function emailInput(b) {
  const subject = typeof b?.subject === "string" ? b.subject.replace(/[\r\n]+/g, " ").trim() : "";
  const body = typeof b?.body === "string" ? b.body.replace(/\r\n/g, "\n").trim() : "";
  if (!subject || subject.length > 200) return { error: "The subject must be 1 to 200 characters." };
  if (!body || body.length > 20000) return { error: "The message must be 1 to 20,000 characters." };
  if (b?.lang !== "en" && b?.lang !== "ar") return { error: "Language must be en or ar." };
  return { subject, body, lang: b.lang };
}
const templateId = (v) => (Object.hasOwn(EMAIL_TEMPLATES, v) ? v : "");

admin.get("/email/templates", (c) =>
  c.json({ templates: EMAIL_TEMPLATES, mailEnabled, team: teamAddress(), maxRecipients: MAX_RECIPIENTS }),
);
admin.post("/email/preview", async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const v = emailInput(b);
  if (v.error) return c.json({ error: v.error }, 400);
  const m = renderCustom({ ...v, name: clean(b.name, 120), service: clean(b.service, 120) });
  return c.json({ html: m.html, subject: m.subject });
});
admin.post("/email/test", async (c) => {
  if (limited("email-test", 10, 60_000)) return c.json({ error: "Too many test emails. Wait a minute." }, 429);
  const b = await c.req.json().catch(() => ({}));
  const v = emailInput(b);
  if (v.error) return c.json({ error: v.error }, 400);
  const r = await sendTestEmail({ ...v, name: clean(b.name, 120), site: scopeOf(c) });
  if (r.error) return c.json({ error: r.error }, mailEnabled ? 502 : 503);
  audit(c, "email.test", `${v.subject} → ${r.to}`);
  return c.json(r);
});
admin.post("/email/send", async (c) => {
  if (limited("email-send", 10, 60_000)) return c.json({ error: "Too many sends. Wait a minute." }, 429);
  const b = await c.req.json().catch(() => ({}));
  const v = emailInput(b);
  if (v.error) return c.json({ error: v.error }, 400);
  if (!Array.isArray(b.recipients) || !b.recipients.length) return c.json({ error: "Add at least one recipient." }, 400);
  if (b.recipients.length > MAX_RECIPIENTS * 2) return c.json({ error: `At most ${MAX_RECIPIENTS} people per send.` }, 400);
  const r = sendCustomEmail({ ...v, recipients: b.recipients, template: templateId(b.template), site: scopeOf(c) });
  if (r.error) return c.json({ error: r.error, skipped: r.skipped ?? [] }, mailEnabled ? 400 : 503);
  audit(c, "email.send", `${v.subject} → ${r.queued} queued`);
  return c.json(r);
});
admin.get("/emails", (c) => {
  const page = Math.max(1, Math.floor(Number(c.req.query("page")) || 1));
  const q = clean(c.req.query("q"), 100);
  const status = ["sent", "failed"].includes(c.req.query("status")) ? c.req.query("status") : "";
  const where = [];
  const args = [];
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push("(to_addr LIKE ? ESCAPE '\\' OR subject LIKE ? ESCAPE '\\')");
    args.push(like, like);
  }
  if (status) {
    where.push("status = ?");
    args.push(status);
  }
  if (scopeOf(c)) {
    where.push("site = ?");
    args.push(scopeOf(c));
  }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const total = db.prepare(`SELECT COUNT(*) AS n FROM emails ${w}`).get(...args).n;
  const items = db
    .prepare(`SELECT id, to_addr, to_name, subject, lang, template, lead_id, status, error, created_at FROM emails ${w} ORDER BY id DESC LIMIT ? OFFSET ?`)
    .all(...args, EMAIL_PAGE, (page - 1) * EMAIL_PAGE);
  return c.json({ items, total, page, pages: Math.max(1, Math.ceil(total / EMAIL_PAGE)) });
});
admin.get("/emails/:id", (c) => {
  const row = db.prepare("SELECT * FROM emails WHERE id = ? AND ? IN ('', site)").get(Number(c.req.param("id")), scopeOf(c));
  if (!row) return c.json({ error: "not found" }, 404);
  const site = row.site || (row.lead_id ? db.prepare("SELECT site FROM leads WHERE id = ?").get(row.lead_id)?.site : "ai");
  // subject and body were stored already filled in, so this shows what the person got
  const m = renderCustom({ subject: row.subject, body: row.body, lang: row.lang, name: row.to_name, site });
  return c.json({ ...row, html: m.html });
});

// ----- activity log & backup -----
admin.get("/audit", (c) => c.json(db.prepare("SELECT * FROM audit_log WHERE ? IN ('', who) ORDER BY id DESC LIMIT 300").all(scopeOf(c))));

admin.get("/backup", async (c) => {
  const dir = mkdtempSync(join(tmpdir(), "aq-backup-"));
  const file = join(dir, "algoquant.db");
  try {
    await db.backup(file);
    const data = readFileSync(file);
    audit(c, "backup.download");
    const stamp = new Date().toISOString().slice(0, 10);
    return new Response(data, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="algoquant-backup-${stamp}.db"`,
        "Cache-Control": "no-store",
      },
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

app.route("/api/admin", admin);
app.all("/api/*", (c) => c.json({ error: "not found" }, 404));

// ---------- static site (production) ----------
// robots.txt, sitemap.xml and llms.txt are written per site (ai. / trading.)
app.get("/robots.txt", seoFiles.robots);
app.get("/sitemap.xml", seoFiles.sitemap);
app.get("/llms.txt", (c) => seoFiles.llms(c, publicConfig));
// IndexNow key file: proves to Bing and others that the pings come from this site
app.get("/indexnow.txt", (c) => c.text(indexNowKey()));
// the same key at the standard place, /<key>.txt at the root (where IndexNow looks when no keyLocation is given)
app.use("*", async (c, next) => {
  const m = c.req.path.match(/^\/([0-9a-f]{32})\.txt$/);
  if (m && m[1] === indexNowKey()) return c.text(indexNowKey());
  await next();
});

if (existsSync("./dist/index.html")) {
  const renderPage = createPageRenderer(readFileSync("./dist/index.html", "utf8"), publicConfig);
  // build files the browser never needs
  app.get("/.vite/*", (c) => c.notFound());
  // the home page must go through the renderer, not the plain index.html file
  app.get("/", renderPage);
  app.get("/index.html", renderPage);
  // precompressed: sends the .br/.gz copies made by scripts/compress.mjs when the browser accepts them
  app.use("/assets/*", serveStatic({ root: "./dist", precompressed: true, onFound: (_p, c) => c.header("Cache-Control", "public, max-age=31536000, immutable") }));
  app.use("/brand/*", serveStatic({ root: "./dist", precompressed: true, onFound: (_p, c) => c.header("Cache-Control", "public, max-age=604800") }));
  // the service worker and manifests must always be fresh, or phones keep an old version
  const fresh = (_p, c) => c.header("Cache-Control", "no-cache");
  app.use("/sw.js", serveStatic({ root: "./dist", onFound: (_p, c) => (fresh(_p, c), c.header("Service-Worker-Allowed", "/")) }));
  app.use("/manifest.webmanifest", serveStatic({ root: "./dist", onFound: fresh }));
  app.use("/admin.webmanifest", serveStatic({ root: "./dist", onFound: fresh }));
  app.use("*", serveStatic({ root: "./dist", precompressed: true }));
  app.get("*", renderPage);
}

startBackups();
startMetals();
startMarketWatch();
startIndicatorStudy();
onSignals(checkSignalAlerts);
startSignals();
startScalps();
startLevels();
startAlerts();
startBriefs({ model: aiModel, allowed: aiCallAllowed });
startLeadReminders();
startEngineNews();
startModels();
startInstagram(aiModel);
startIndexing(publicConfig);
const server = serve({ fetch: app.fetch, port: PORT }, () => console.log(`AlgoQuant server on http://localhost:${PORT}`));
stopOnSignal(server);
