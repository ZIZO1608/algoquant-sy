import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const dir = process.env.DATA_DIR || "./data";
mkdirSync(dir, { recursive: true });

export const db = new Database(join(dir, "algoquant.db"));
db.pragma("journal_mode = WAL");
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

// Answers from the quote questions, stored as JSON [{ q, a }]. Added after launch, so add it to old databases too.
if (!db.prepare("PRAGMA table_info(leads)").all().some((c) => c.name === "details")) {
  db.exec("ALTER TABLE leads ADD COLUMN details TEXT NOT NULL DEFAULT '[]'");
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

export function getSettings() {
  return Object.fromEntries(db.prepare("SELECT key, value FROM settings").all().map((r) => [r.key, r.value]));
}
export function setSetting(key, value) {
  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
}
