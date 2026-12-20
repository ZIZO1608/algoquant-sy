// Automatic notifications for visitors.
// - Topics: what each visitor follows on their site.
// - Drafts: when the admin adds a bot, updates bot results, changes prices or adds a service, the server
//   writes a ready-to-send notification. The admin sees it, can edit it, and decides to send or skip.
// - Market alerts: sent on their own when BTC, ETH or gold moves sharply within an hour.
import { db, getSettings } from "./db.mjs";
import { sendToRows } from "./push.mjs";

const now = () => new Date().toISOString();

// ---------- topics ----------
export const TOPICS = {
  trading: ["opportunities", "bots", "results", "market"],
  ai: ["services", "prices"],
};
export const siteOfTopic = (topic) => Object.keys(TOPICS).find((s) => TOPICS[s].includes(topic)) || null;

/** 'all', or a comma list of the site's topics (possibly empty) from what the browser sent. */
export function cleanTopics(site, raw) {
  if (!Array.isArray(raw)) return "all";
  const valid = TOPICS[site] || [];
  const picked = valid.filter((t) => raw.includes(t));
  return picked.length === valid.length ? "all" : picked.join(",");
}

/**
 * Visitor subscriptions that should get a message for `site` ('all' for both) and `topic` ('' for a general announcement).
 * Visitors who unticked every topic get nothing.
 */
export function subscribersFor(site, topic = "") {
  const where = ["audience = 'visitor'", "topics != ''"];
  const args = [];
  if (site !== "all") {
    where.push("site = ?");
    args.push(site);
  }
  if (topic) {
    where.push("(topics = 'all' OR instr(',' || topics || ',', ',' || ? || ',') > 0)");
    args.push(topic);
  }
  return db.prepare(`SELECT * FROM push_subs WHERE ${where.join(" AND ")}`).all(...args);
}

/** Subscriber counts per site and topic, for the admin. */
export function topicCounts() {
  const rows = db.prepare("SELECT site, topics FROM push_subs WHERE audience = 'visitor'").all();
  const out = {};
  for (const [site, list] of Object.entries(TOPICS)) {
    out[site] = {};
    for (const t of list) out[site][t] = rows.filter((r) => r.site === site && (r.topics === "all" || r.topics.split(",").includes(t))).length;
  }
  return out;
}

/** When anything was last sent to this site, so the admin can avoid sending too often. */
export function lastSentAt(site) {
  return db.prepare("SELECT created_at FROM broadcasts WHERE site IN (?, 'all') AND sent > 0 ORDER BY id DESC LIMIT 1").get(site)?.created_at ?? null;
}

const pick = (ar, en, lang) => (lang === "ar" ? ar || en : en || ar);

/** Sends one bilingual message, records it under Sent notifications, and returns { sent, failed }. */
export async function deliver(m) {
  const rows = subscribersFor(m.site, m.topic || "");
  // recorded first so each notification carries its id, which the phone reports back when it's tapped
  const { lastInsertRowid: id } = db.prepare(
    `INSERT INTO broadcasts (title_en, title_ar, body_en, body_ar, url, site, topic, kind, ref, sent, failed, created_at)
     VALUES (@title_en, @title_ar, @body_en, @body_ar, @url, @site, @topic, @kind, @ref, 0, 0, @created_at)`,
  ).run({
    title_en: m.title_en || "",
    title_ar: m.title_ar || "",
    body_en: m.body_en || "",
    body_ar: m.body_ar || "",
    url: m.url || "/",
    site: m.site,
    topic: m.topic || "",
    kind: m.kind || "manual",
    ref: m.ref || "",
    created_at: now(),
  });
  const r = await sendToRows(rows, (row) => ({
    title: pick(m.title_ar, m.title_en, row.lang),
    body: pick(m.body_ar, m.body_en, row.lang),
    url: m.url || "/",
    tag: m.tag || `aq-${m.topic || "broadcast"}-${Date.now()}`,
    bid: Number(id),
  }));
  db.prepare("UPDATE broadcasts SET sent = ?, failed = ? WHERE id = ?").run(r.sent, r.failed, id);
  return r;
}

// ---------- drafts ----------
const cut = (s, n) => {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t;
};
/** The first sentence of a description, for a short notification body. */
const firstSentence = (s) => cut(String(s || "").split(/(?<=[.!?؟])\s/)[0], 160);
const pct = (n) => `${n > 0 ? "+" : ""}${Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 })}%`;

function draft(site, topic, m) {
  return {
    site,
    topic,
    title_en: cut(m.title_en, 80),
    title_ar: cut(m.title_ar, 80),
    body_en: cut(m.body_en, 240),
    body_ar: cut(m.body_ar, 240),
    url: m.url,
    audience: subscribersFor(site, topic).length,
    lastSentAt: lastSentAt(site),
  };
}

export function draftNewBot(bot) {
  const meta = [bot.platform, bot.market].filter(Boolean).join(" · ");
  return draft("trading", "bots", {
    title_en: `New bot: ${bot.name}`,
    title_ar: `بوت جديد: ${bot.name}`,
    body_en: `${meta}. ${firstSentence(bot.desc_en) || "Now in the Bot Vault. Test it on a demo account first."}`,
    body_ar: `${meta}. ${firstSentence(bot.desc_ar) || "صار متاح بالـ Bot Vault. جرّبه عحساب تجريبي أول."}`,
    url: "/bots",
  });
}

export function draftBotResults(bot) {
  const period = bot.results_period ? ` (${bot.results_period})` : "";
  const stats = (win, dd) =>
    [bot.win_rate != null && `${win} ${bot.win_rate}%`, bot.max_dd != null && `${dd} ${bot.max_dd}%`].filter(Boolean).join(" · ");
  const en = stats("Win rate", "Max drawdown");
  const ar = stats("نسبة الربح", "أقصى تراجع");
  return draft("trading", "results", {
    title_en: `${bot.name} results: ${pct(bot.profit_pct)}${period}`,
    title_ar: `نتائج ${bot.name}: ${pct(bot.profit_pct)}${period}`,
    body_en: `${en ? `${en}. ` : ""}Past results don't guarantee future returns.`,
    body_ar: `${ar ? `${ar}. ` : ""}النتائج السابقة ما بتضمن نتائج المستقبل.`,
    url: "/bots",
  });
}

// Names and pages of the built-in AI services that have a price slot (see src/content/ai.ts).
const PRICE_INFO = {
  agent_dine: ["Dine Agent", "Dine Agent", "/agents"],
  agent_stay: ["Stay Agent", "Stay Agent", "/agents"],
  agent_route: ["Route Agent", "Route Agent", "/agents"],
  agent_care: ["Care Agent", "Care Agent", "/agents"],
  agent_retail: ["Retail Agent", "Retail Agent", "/agents"],
  agent_persona: ["Persona Agent", "Persona Agent", "/agents"],
  core_crm: ["Core CRM", "Core CRM", "/systems"],
  core_erp: ["Core ERP", "Core ERP", "/systems"],
  core_pos: ["Core POS", "Core POS", "/systems"],
  launch_landing: ["Landing Page", "صفحة هبوط", "/websites"],
  launch_company: ["Company Website", "موقع شركة", "/websites"],
  launch_store: ["E-commerce Store", "متجر إلكتروني", "/websites"],
  launch_menu: ["Digital Menu", "منيو ديجيتال", "/websites"],
  reach_comment_dm: ["Comment-to-DM", "Comment-to-DM", "/automations"],
  reach_auto_replies: ["Auto Replies", "ردود تلقائية", "/automations"],
  reach_lead_capture: ["Lead Capture", "جمع العملاء", "/automations"],
  reach_followups: ["Follow-up Flows", "رسائل متابعة", "/automations"],
  social_agent: ["Social Agent", "Social Agent", "/automations"],
};

/** `changes` = [{ key, value_en, value_ar }] for prices that were set or changed (not cleared). */
export function draftPrices(changes) {
  const items = changes.filter((c) => PRICE_INFO[c.key]).map((c) => ({ ...c, info: PRICE_INFO[c.key] }));
  if (!items.length) return null;
  const pages = [...new Set(items.map((i) => i.info[2]))];
  const url = pages.length === 1 ? pages[0] : "/";
  if (items.length === 1) {
    const [{ info, value_en, value_ar }] = items;
    return draft("ai", "prices", {
      title_en: `${info[0]} now from ${value_en || value_ar}`,
      title_ar: `${info[1]} صار يبدأ من ${value_ar || value_en}`,
      body_en: "See what's included and get a quote in a minute.",
      body_ar: "شوف شو بيتضمّن واطلب عرض سعر بدقيقة.",
      url,
    });
  }
  const list = (lang) =>
    items
      .slice(0, 2)
      .map((i) => (lang === "ar" ? `${i.info[1]} من ${i.value_ar || i.value_en}` : `${i.info[0]} from ${i.value_en || i.value_ar}`))
      .join(lang === "ar" ? "، " : ", ");
  const more = items.length - 2;
  return draft("ai", "prices", {
    title_en: "New prices at AlgoQuant",
    title_ar: "أسعار جديدة عند AlgoQuant",
    body_en: `${list("en")}${more > 0 ? ` and ${more} more` : ""}. Take a look and get a quote.`,
    body_ar: `${list("ar")}${more > 0 ? ` و${more} غيرهم` : ""}. شوف التفاصيل واطلب عرض سعر.`,
    url,
  });
}

export function draftNewService(s) {
  const price = (v, from) => (v ? ` ${from} ${v}.` : "");
  return draft("ai", "services", {
    title_en: `New: ${s.title_en || s.title_ar}`,
    title_ar: `جديد: ${s.title_ar || s.title_en}`,
    body_en: `${firstSentence(s.desc_en) || "A new service from AlgoQuant."}${price(s.price_en, "From")}`,
    body_ar: `${firstSentence(s.desc_ar) || "خدمة جديدة من AlgoQuant."}${price(s.price_ar || s.price_en, "يبدأ من")}`,
    url: `/${s.category}`,
  });
}

// ---------- market alerts ----------
// Same markets as the live chart on the trading site.
// `match` finds bots in the Bot Vault that trade this market (from the bot's Market field).
export const MARKETS = [
  { id: "BTC", pair: "BTCUSDT", en: "Bitcoin", ar: "البيتكوين", digits: 0, match: /BTC|BITCOIN|بيتكوين/i },
  { id: "ETH", pair: "ETHUSDT", en: "Ethereum", ar: "الإيثيريوم", digits: 2, match: /\bETH|ETHEREUM|إيثيريوم/i },
  { id: "GOLD", pair: "PAXGUSDT", en: "Gold", ar: "الذهب", digits: 2, match: /XAU|GOLD|ذهب/i },
];

/** The first visible bot that trades this market, if any. */
const botFor = (m) => db.prepare("SELECT name, market FROM bots WHERE visible = 1 ORDER BY sort, id").all().find((b) => m.match.test(b.market || ""));
// The public market-data host first: api.binance.com refuses some server regions.
const HOSTS = ["https://data-api.binance.vision", "https://api.binance.com"];

/** Change over the last hour from twelve 5-minute candles, or null when Binance can't be reached. */
async function hourChange(pair) {
  for (const host of HOSTS) {
    try {
      const res = await fetch(`${host}/api/v3/klines?symbol=${pair}&interval=5m&limit=12`, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const k = await res.json();
      const from = Number(k?.[0]?.[1]);
      const price = Number(k?.[k.length - 1]?.[4]);
      if (!(from > 0) || !(price > 0)) continue;
      return { from, price, pct: ((price - from) / from) * 100 };
    } catch {
      /* try the next host */
    }
  }
  return null;
}

const clamp = (v, lo, hi, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.max(n, lo), hi) : fallback;
};

export function marketSettings(s = getSettings()) {
  return {
    on: s.market_alerts !== "0",
    cooldownH: clamp(s.market_cooldown_h, 1, 72, 6),
    dailyMax: clamp(s.market_daily_max, 1, 20, 3),
    thresholds: Object.fromEntries(MARKETS.map((m) => [m.id, clamp(s[`market_th_${m.id}`], 0.1, 50, 0)])),
  };
}

const money = (n, digits) => `$${n.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;

export function marketMessage(m, change, bot = botFor(m)) {
  const up = change.pct > 0;
  const p = Math.abs(change.pct).toFixed(1);
  const price = money(change.price, m.digits);
  // with a matching bot, point to it in the Bot Vault; otherwise to the live chart
  if (bot) {
    return {
      site: "trading",
      topic: "market",
      kind: "auto",
      ref: m.id,
      title_en: `${up ? "📈" : "📉"} ${m.en} ${up ? "up" : "down"} ${p}% in the last hour`,
      title_ar: `${up ? "📈" : "📉"} ${m.ar} ${up ? "طلع" : "نزل"} ${p}% بآخر ساعة`,
      body_en: `Now at ${price}. Our ${bot.name} bot trades ${m.id === "GOLD" ? "gold" : m.en}: see it in the Bot Vault. Not investment advice.`,
      body_ar: `السعر هلق ${price}. بوت ${bot.name} تبعنا بيتداول على ${m.ar}، شوفه بالـ Bot Vault. هاد مو نصيحة استثمارية.`,
      url: "/bots",
      tag: `aq-market-${m.id}`,
    };
  }
  return {
    site: "trading",
    topic: "market",
    kind: "auto",
    ref: m.id,
    title_en: `${up ? "📈" : "📉"} ${m.en} ${up ? "up" : "down"} ${p}% in the last hour`,
    title_ar: `${up ? "📈" : "📉"} ${m.ar} ${up ? "طلع" : "نزل"} ${p}% بآخر ساعة`,
    body_en: `Now at ${price}. Markets move fast, so manage your risk. Not investment advice.`,
    body_ar: `السعر هلق ${price}. السوق سريع، فانتبه للمخاطرة. هاد مو نصيحة استثمارية.`,
    url: "/",
    tag: `aq-market-${m.id}`,
  };
}

const lastAlert = (id) => db.prepare("SELECT created_at FROM broadcasts WHERE kind = 'auto' AND ref = ? ORDER BY id DESC LIMIT 1").get(id)?.created_at ?? null;

/** Live view for the admin: each market's last-hour move next to its alert level. */
export async function marketStatus() {
  const cfg = marketSettings();
  const markets = await Promise.all(
    MARKETS.map(async (m) => {
      const ch = await hourChange(m.pair);
      return {
        id: m.id,
        name: m.en,
        threshold: cfg.thresholds[m.id],
        pct: ch?.pct ?? null,
        price: ch?.price ?? null,
        lastAlertAt: lastAlert(m.id),
        bot: botFor(m)?.name ?? null,
      };
    }),
  );
  const since = new Date(Date.now() - 864e5).toISOString();
  const today = db.prepare("SELECT COUNT(*) AS n FROM broadcasts WHERE kind = 'auto' AND created_at >= ?").get(since).n;
  return { ...cfg, markets, sentLast24h: today, subscribers: subscribersFor("trading", "market").length };
}

let checking = false;
/** One pass: sends an alert for every market past its level, within the cooldown and daily cap. */
export async function checkMarkets() {
  if (checking) return;
  checking = true;
  try {
    const cfg = marketSettings();
    if (!cfg.on) return;
    const since = new Date(Date.now() - 864e5).toISOString();
    let sent = db.prepare("SELECT COUNT(*) AS n FROM broadcasts WHERE kind = 'auto' AND created_at >= ?").get(since).n;
    for (const m of MARKETS) {
      if (sent >= cfg.dailyMax) break;
      const th = cfg.thresholds[m.id];
      if (!th) continue;
      const last = lastAlert(m.id);
      if (last && Date.now() - new Date(last).getTime() < cfg.cooldownH * 3600_000) continue;
      const ch = await hourChange(m.pair);
      if (!ch || Math.abs(ch.pct) < th) continue;
      const r = await deliver(marketMessage(m, ch));
      sent += 1;
      console.log(`[market] ${m.id} ${ch.pct.toFixed(2)}% → ${r.sent} sent`);
    }
  } catch (e) {
    console.error("[market] check failed", e);
  } finally {
    checking = false;
  }
}

export function startMarketWatch() {
  if (process.env.MARKET_ALERTS === "off") return;
  setTimeout(checkMarkets, 30_000);
  setInterval(checkMarkets, 2 * 60_000);
}
