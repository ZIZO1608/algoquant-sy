import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const dir = process.env.DATA_DIR || "./data";
mkdirSync(dir, { recursive: true });

export const db = new Database(join(dir, "algoquant.db"));
db.pragma("journal_mode = WAL");
// wait up to 5 s for a lock (the hourly backup, a long admin query) instead of failing the write with SQLITE_BUSY
db.pragma("busy_timeout = 5000");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS bots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('MQL4', 'MQL5')),
  market TEXT NOT NULL DEFAULT '',
  desc_en TEXT NOT NULL DEFAULT '',
  desc_ar TEXT NOT NULL DEFAULT '',
  file_url TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  visible INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS prices (
  key TEXT PRIMARY KEY,
  value_en TEXT NOT NULL DEFAULT '',
  value_ar TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site TEXT NOT NULL,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  service TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS chats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  site TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS chats_session ON chats (session_id);
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  visitor_id TEXT,
  site TEXT NOT NULL,
  type TEXT NOT NULL,
  path TEXT,
  ref TEXT,
  lang TEXT,
  device TEXT,
  country TEXT,
  meta TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS events_time ON events (created_at);
CREATE INDEX IF NOT EXISTS events_type_time ON events (type, created_at);
`);

// Columns added after launch: add them to old databases too.
function addColumn(table, name, ddl) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
}
// Answers from the quote questions, stored as JSON [{ q, a }].
addColumn("leads", "details", "details TEXT NOT NULL DEFAULT '[]'");
// "ad", "social"…, from the tags on the link a visitor came by.
addColumn("events", "src", "src TEXT");
// Simple pipeline for each lead, managed from the admin.
addColumn("leads", "status", "status TEXT NOT NULL DEFAULT 'new'");
addColumn("leads", "notes", "notes TEXT NOT NULL DEFAULT ''");
addColumn("leads", "updated_at", "updated_at TEXT");
// when the admin was last reminded about this lead still being New (one reminder per lead)
addColumn("leads", "reminded_at", "reminded_at TEXT");

db.exec(`
-- Web Push subscriptions. One browser can be both a visitor and the admin on the same site, so the key is (endpoint, audience).
CREATE TABLE IF NOT EXISTS push_subs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  audience TEXT NOT NULL CHECK (audience IN ('admin', 'visitor')),
  site TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  last_ok_at TEXT,
  UNIQUE (endpoint, audience)
);
CREATE INDEX IF NOT EXISTS push_subs_audience ON push_subs (audience);
-- Admin inbox: new leads, new chats, system messages. Shown under the bell in the admin.
CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  link TEXT NOT NULL DEFAULT '',
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS notifications_read ON notifications (read, id);
-- Push messages the admin sent to visitors.
CREATE TABLE IF NOT EXISTS broadcasts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title_en TEXT NOT NULL DEFAULT '',
  title_ar TEXT NOT NULL DEFAULT '',
  body_en TEXT NOT NULL DEFAULT '',
  body_ar TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '/',
  site TEXT NOT NULL DEFAULT 'all',
  sent INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
-- What was changed in the admin, and when.
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_status ON leads (status);
-- the admin stats count leads and chats by date
CREATE INDEX IF NOT EXISTS leads_time ON leads (created_at);
CREATE INDEX IF NOT EXISTS chats_time ON chats (created_at);
-- Extra services for the AI site, added from the admin (the built-in ones live in src/content/ai.ts).
CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL CHECK (category IN ('agents', 'systems', 'websites', 'automations')),
  title_en TEXT NOT NULL DEFAULT '',
  title_ar TEXT NOT NULL DEFAULT '',
  tag_en TEXT NOT NULL DEFAULT '',
  tag_ar TEXT NOT NULL DEFAULT '',
  desc_en TEXT NOT NULL DEFAULT '',
  desc_ar TEXT NOT NULL DEFAULT '',
  price_en TEXT NOT NULL DEFAULT '',
  price_ar TEXT NOT NULL DEFAULT '',
  visible INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
`);

// Topics a visitor follows: 'all' (everything on their site, also every subscription made before topics existed),
// or a comma list such as 'bots,market'.
addColumn("push_subs", "topics", "topics TEXT NOT NULL DEFAULT 'all'");
// Bot results, shown on the bot card and announced to visitors who follow "Bot results".
addColumn("bots", "profit_pct", "profit_pct REAL");
addColumn("bots", "win_rate", "win_rate REAL");
addColumn("bots", "max_dd", "max_dd REAL");
addColumn("bots", "results_period", "results_period TEXT NOT NULL DEFAULT ''");
addColumn("bots", "results_at", "results_at TEXT");
// which trading style a bot is for: scalp, day, swing or both (shown with any)
addColumn("bots", "style", "style TEXT NOT NULL DEFAULT 'both'");
// manual = written in the admin, suggested = drafted after a change and approved, auto = market alert
addColumn("broadcasts", "topic", "topic TEXT NOT NULL DEFAULT ''");
addColumn("broadcasts", "kind", "kind TEXT NOT NULL DEFAULT 'manual'");
addColumn("broadcasts", "ref", "ref TEXT NOT NULL DEFAULT ''");
// times a visitor tapped the notification (reported by the service worker)
addColumn("broadcasts", "clicks", "clicks INTEGER NOT NULL DEFAULT 0");
db.exec("CREATE INDEX IF NOT EXISTS broadcasts_kind ON broadcasts (kind, ref, id)");

db.exec(`
-- Emails sent from the admin's Email page, one row per recipient. subject and body are stored after
-- {{name}} / {{service}} were filled in, so the history shows exactly what each person got.
CREATE TABLE IF NOT EXISTS emails (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  to_addr TEXT NOT NULL,
  to_name TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  lang TEXT NOT NULL DEFAULT 'en' CHECK (lang IN ('en', 'ar')),
  template TEXT NOT NULL DEFAULT '',
  lead_id INTEGER REFERENCES leads (id) ON DELETE SET NULL,
  status TEXT NOT NULL CHECK (status IN ('sent', 'failed')),
  error TEXT NOT NULL DEFAULT '',
  message_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS emails_time ON emails (created_at);
CREATE INDEX IF NOT EXISTS emails_lead ON emails (lead_id);
-- 1-minute candles of spot gold and silver, built by server/market.mjs from live prices (no free history exists)
CREATE TABLE IF NOT EXISTS metal_candles (
  symbol TEXT NOT NULL,
  t INTEGER NOT NULL,
  o REAL NOT NULL,
  h REAL NOT NULL,
  l REAL NOT NULL,
  c REAL NOT NULL,
  PRIMARY KEY (symbol, t)
) WITHOUT ROWID;
`);

// One admin per site (server/admins.mjs): which site each of these belongs to. '' is the owner's.
const hasColumn = (table, name) => db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === name);
addColumn("audit_log", "who", "who TEXT NOT NULL DEFAULT ''");
addColumn("push_subs", "scope", "scope TEXT NOT NULL DEFAULT ''");
if (!hasColumn("notifications", "site")) {
  addColumn("notifications", "site", "site TEXT NOT NULL DEFAULT ''");
  // alerts from before the split that clearly belong to one site; the rest stay with the owner
  db.exec("UPDATE notifications SET site = 'trading' WHERE type IN ('submission', 'opportunity', 'brief')");
  db.exec("UPDATE notifications SET site = 'ai' WHERE type = 'instagram'");
}
if (!hasColumn("emails", "site")) {
  addColumn("emails", "site", "site TEXT NOT NULL DEFAULT ''");
  db.exec("UPDATE emails SET site = COALESCE((SELECT site FROM leads WHERE leads.id = emails.lead_id), '')");
}

// Price slots the website shows. Empty value = "Contact us" on the site.
const PRICE_KEYS = [
  "agent_dine", "agent_stay", "agent_route", "agent_care", "agent_retail", "agent_persona",
  "core_crm", "core_erp", "core_pos",
  "launch_landing", "launch_company", "launch_store", "launch_menu",
  "reach_comment_dm", "reach_auto_replies", "reach_lead_capture", "reach_followups", "social_agent",
];
const seed = db.prepare("INSERT OR IGNORE INTO prices (key, value_en, value_ar) VALUES (?, '', '')");
for (const k of PRICE_KEYS) seed.run(k);

const seedSetting = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
seedSetting.run("practice_trades", "4");
seedSetting.run("email", "info@algoquant-sy.com");
seedSetting.run("notify_lead", "1");
seedSetting.run("notify_chat", "1");
seedSetting.run("notify_stale", "1");
// Market move alerts: a push when a market moves more than this % within an hour.
seedSetting.run("market_alerts", "1");
seedSetting.run("market_th_BTC", "3");
seedSetting.run("market_th_ETH", "4");
seedSetting.run("market_th_GOLD", "1.5");
seedSetting.run("market_cooldown_h", "6");
seedSetting.run("market_daily_max", "3");
// Most OpenRouter calls a day for Algo chat and the demo together (see aiCallAllowed in index.mjs).
seedSetting.run("ai_daily_cap", "400");
seedSetting.run("session_epoch", "1");
// Sections of the trading site. The MetaTrader link stays off until its connector was tried on a demo account.
for (const f of ["opportunities", "insights", "submissions"]) seedSetting.run(`feature_${f}`, "1");
seedSetting.run("feature_mt5", "0");
// Results of the research engine (server/research.mjs): off until its first model is approved.
seedSetting.run("feature_quant", "0");
seedSetting.run("opps_mode", "review");
seedSetting.run("brief_mode", "review");
// The first version published both by itself. Switched once to "wait for approval"; a later choice in Settings stays.
if (db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('review_first', '1')").run().changes)
  db.prepare("UPDATE settings SET value = 'review' WHERE key IN ('opps_mode', 'brief_mode')").run();
seedSetting.run("notify_submission", "1");

export function getSettings() {
  return Object.fromEntries(db.prepare("SELECT key, value FROM settings").all().map((r) => [r.key, r.value]));
}
export function setSetting(key, value) {
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}
