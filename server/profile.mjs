// "My desk": what a visitor saves on the trading site without signing up — favourites, alerts and their inbox.
//
// A visitor is a random token in an httpOnly cookie (aq_p), made the first time they save something. The database keeps
// only its SHA-256, so a copied backup can't be used to open anyone's desk.
import { createHash, randomBytes } from "node:crypto";
import { getCookie, setCookie } from "hono/cookie";
import { db, getSettings } from "./db.mjs";
import { sendToRows } from "./push.mjs";
import { INSTRUMENTS, SETTINGS, TFS } from "./indicators.mjs";
import { SOURCES, validParams } from "./optimizer.mjs";
import { flipOf, flipOfOwn, livePrices, MODES, settingLabel, sourceMoved } from "./signals.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  lang TEXT NOT NULL DEFAULT 'ar' CHECK (lang IN ('en', 'ar')),
  created_at TEXT NOT NULL,
  seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS favorites (
  profile_id INTEGER NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('market', 'indicator', 'bot', 'opportunity')),
  ref TEXT NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (profile_id, kind, ref)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('price', 'signal', 'opportunity')),
  symbol TEXT NOT NULL,
  spec TEXT NOT NULL DEFAULT '{}',
  active INTEGER NOT NULL DEFAULT 1,
  last_key TEXT NOT NULL DEFAULT '',
  fired_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS alerts_active ON alerts (active, kind);
CREATE INDEX IF NOT EXISTS alerts_profile ON alerts (profile_id);
CREATE TABLE IF NOT EXISTS profile_inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  title_en TEXT NOT NULL, title_ar TEXT NOT NULL,
  body_en TEXT NOT NULL DEFAULT '', body_ar TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL DEFAULT '/my',
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS profile_inbox_profile ON profile_inbox (profile_id, id);
`);
if (!db.prepare("PRAGMA table_info(push_subs)").all().some((c) => c.name === "profile_id"))
  db.exec("ALTER TABLE push_subs ADD COLUMN profile_id INTEGER REFERENCES profiles (id) ON DELETE SET NULL");
db.exec("CREATE INDEX IF NOT EXISTS push_subs_profile ON push_subs (profile_id)");

// The free trial: every visitor gets the whole site for a few days (5 by default). After that the opportunities still
// show the market, the direction and the reasons, but not the entry, stop and target, until the team gives the visitor
// an access code (for example once they open an Orbex account). Visitors who were here before the trial existed start
// their days now, not from their first visit.
const cols = db.prepare("PRAGMA table_info(profiles)").all().map((c) => c.name);
if (!cols.includes("trial_from")) {
  db.exec("ALTER TABLE profiles ADD COLUMN trial_from TEXT");
  db.prepare("UPDATE profiles SET trial_from = ?").run(new Date().toISOString());
}
if (!cols.includes("unlocked_at")) db.exec("ALTER TABLE profiles ADD COLUMN unlocked_at TEXT");
db.exec(`
CREATE TABLE IF NOT EXISTS access_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_hash TEXT NOT NULL UNIQUE,
  hint TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  used_by INTEGER REFERENCES profiles (id) ON DELETE SET NULL,
  used_at TEXT
);
`);

const now = () => new Date().toISOString();
const hash = (t) => createHash("sha256").update(t).digest("hex");
const MAX_FAVORITES = 200;
const MAX_ALERTS = 30;
const KINDS = ["market", "indicator", "bot", "opportunity"];
const known = (s) => INSTRUMENTS.some((i) => i.id === s);

let accountProfile = () => null;
/** server/accounts.mjs: fn(c) gives the profile id of the signed-in account, or null. */
export const onAccountProfile = (fn) => (accountProfile = fn);
const PROFILE = "SELECT id, lang, seen_at, created_at, trial_from, unlocked_at FROM profiles WHERE";

/** The visitor's profile row, or null. With `create`, makes one and sets the cookie. */
export function profileOf(c, { create = false, lang } = {}) {
  const token = getCookie(c, "aq_p");
  const mine = accountProfile(c);
  if (mine || (token && /^[\w-]{40,60}$/.test(token))) {
    const row = mine ? db.prepare(`${PROFILE} id = ?`).get(mine) : db.prepare(`${PROFILE} token_hash = ?`).get(hash(token));
    if (row) {
      if (row.seen_at.slice(0, 10) !== now().slice(0, 10)) db.prepare("UPDATE profiles SET seen_at = ? WHERE id = ?").run(now(), row.id);
      if (lang && lang !== row.lang) db.prepare("UPDATE profiles SET lang = ? WHERE id = ?").run(lang, row.id);
      return row;
    }
  }
  if (!create) return null;
  const fresh = randomBytes(32).toString("base64url");
  const at = now();
  const id = db.prepare("INSERT INTO profiles (token_hash, lang, created_at, seen_at, trial_from) VALUES (?, ?, ?, ?, ?)").run(hash(fresh), lang === "en" ? "en" : "ar", at, at, at).lastInsertRowid;
  const secure = new URL(c.req.url).protocol === "https:" || (c.req.header("x-forwarded-proto") || "").startsWith("https");
  setCookie(c, "aq_p", fresh, { httpOnly: true, sameSite: "Lax", secure, path: "/", maxAge: 400 * 24 * 3600 });
  return { id: Number(id), lang: lang === "en" ? "en" : "ar", created_at: at, trial_from: at, unlocked_at: null };
}

const DAY_MS = 24 * 3600 * 1000;
export const trialDays = (s = getSettings()) => {
  const n = Number(s.trial_days);
  return Number.isInteger(n) && n >= 0 && n <= 365 ? n : 5;
};

/**
 * What this visitor may see. full: the entry, stop and target too. Makes the visitor's profile on the first visit, so
 * the trial counts from then. With the trial switched off in Settings, everyone sees everything.
 */
export function accessOf(c) {
  const s = getSettings();
  if (s.feature_trial === "0") return { full: true, trial: false, unlocked: false, endsAt: null, daysLeft: null };
  const p = profileOf(c, { create: true });
  if (p.unlocked_at) return { full: true, trial: true, unlocked: true, endsAt: null, daysLeft: null };
  const ends = Date.parse(p.trial_from || p.created_at) + trialDays(s) * DAY_MS;
  const left = ends - Date.now();
  return { full: left > 0, trial: true, unlocked: false, endsAt: new Date(ends).toISOString(), daysLeft: Math.max(0, Math.ceil(left / DAY_MS)) };
}

/** Access codes look like AQ-7K3M-Q9TD: no 0/O or 1/I, so they read well over the phone. */
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const normCode = (v) => String(v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^AQ/, "");
function newCode() {
  const b = randomBytes(8);
  const raw = Array.from(b, (x) => CODE_CHARS[x % CODE_CHARS.length]).join("");
  return `AQ-${raw.slice(0, 4)}-${raw.slice(4)}`;
}

export function addAccessAdminRoutes(admin, { audit, clean }) {
  admin.get("/access", (c) => {
    const s = getSettings();
    const since = new Date(Date.now() - trialDays(s) * DAY_MS).toISOString();
    return c.json({
      trial: s.feature_trial !== "0",
      days: trialDays(s),
      visitors: db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(unlocked_at IS NOT NULL), 0) AS unlocked, COALESCE(SUM(unlocked_at IS NULL AND COALESCE(trial_from, created_at) > ?), 0) AS trying FROM profiles").get(since),
      codes: db.prepare("SELECT id, hint, note, created_at, used_at FROM access_codes ORDER BY id DESC LIMIT 200").all(),
    });
  });
  admin.post("/access/codes", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const code = newCode();
    db.prepare("INSERT INTO access_codes (code_hash, hint, note, created_at) VALUES (?, ?, ?, ?)").run(hash(normCode(code)), code.slice(-4), clean(b.note, 200), now());
    audit(c, "access.code", clean(b.note, 200));
    return c.json({ code });
  });
  admin.delete("/access/codes/:id", (c) => {
    const n = db.prepare("DELETE FROM access_codes WHERE id = ? AND used_at IS NULL").run(Number(c.req.param("id"))).changes;
    if (n) audit(c, "access.code.delete", c.req.param("id"));
    return c.json({ ok: true });
  });
}

/** Puts a message in one visitor's inbox and pushes it to the devices they turned notifications on with. */
export function notifyProfile(profileId, m) {
  db.prepare("INSERT INTO profile_inbox (profile_id, title_en, title_ar, body_en, body_ar, url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    profileId, m.title_en, m.title_ar, m.body_en || "", m.body_ar || "", m.url || "/my", now(),
  );
  db.prepare("DELETE FROM profile_inbox WHERE profile_id = ? AND id NOT IN (SELECT id FROM profile_inbox WHERE profile_id = ? ORDER BY id DESC LIMIT 100)").run(profileId, profileId);
  const rows = db.prepare("SELECT * FROM push_subs WHERE audience = 'visitor' AND profile_id = ?").all(profileId);
  if (!rows.length) return;
  sendToRows(rows, (r) => ({ title: r.lang === "ar" ? m.title_ar : m.title_en, body: r.lang === "ar" ? m.body_ar : m.body_en, url: m.url || "/my", tag: m.tag })).catch((e) => console.error("[push] profile", e));
}

const alertOut = (a) => ({ id: a.id, kind: a.kind, symbol: a.symbol, spec: JSON.parse(a.spec), active: !!a.active, firedAt: a.fired_at });

function deskOf(id) {
  return {
    favorites: db.prepare("SELECT kind, ref FROM favorites WHERE profile_id = ? ORDER BY created_at DESC").all(id).map((f) => `${f.kind}:${f.ref}`),
    alerts: db.prepare("SELECT * FROM alerts WHERE profile_id = ? ORDER BY id DESC").all(id).map(alertOut),
    inbox: db.prepare("SELECT id, title_en, title_ar, body_en, body_ar, url, read, created_at FROM profile_inbox WHERE profile_id = ? ORDER BY id DESC LIMIT 30").all(id),
    push: db.prepare("SELECT COUNT(*) AS n FROM push_subs WHERE profile_id = ? AND audience = 'visitor'").get(id).n > 0,
  };
}
const EMPTY = { favorites: [], alerts: [], inbox: [], push: false };

/** Which way the visitor wants to hear about: "buy" (it turned up), "sell" (it turned down) or "any". */
const sideOf = (b) => (["buy", "sell"].includes(b.side) ? b.side : "any");
const flipFor = (symbol, s) => (s.p ? flipOfOwn(symbol, s.tf, s.ind, s.p, s.src) : flipOf(symbol, s.tf, s.ind, s.k));
/** Marks an alert made before the first refresh: the next check only notes where the signal stands. */
const LATER = "later";
/** What makes two signal alerts the same one: everything but the side, so choosing another side changes the alert. */
const sameSignal = (a, b) => ["tf", "ind", "k", "src"].every((k) => a[k] === b[k]) && String(a.p) === String(b.p);

/** { spec } for a valid alert request, or { error }. */
function alertSpec(b) {
  if (!known(b.symbol)) return { error: "unknown market" };
  if (b.kind === "opportunity") return { spec: Object.hasOwn(MODES, b.style) ? { style: b.style } : {} };
  if (b.kind === "price") {
    const price = Number(b.price);
    if (!(price > 0) || price > 1e9 || !["above", "below"].includes(b.dir)) return { error: "price and direction are required" };
    return { spec: { price, dir: b.dir } };
  }
  // the visitor's own numbers, or the ones the optimizer found
  if (b.kind === "signal" && Array.isArray(b.p)) {
    const p = b.p.map(Number);
    if (!TFS.includes(b.tf) || !validParams(b.ind, p)) return { error: "unknown indicator setting" };
    return { spec: { tf: b.tf, ind: b.ind, p, src: SOURCES.includes(b.src) ? b.src : "close", side: sideOf(b), label: settingLabel(b.ind, p) } };
  }
  if (b.kind === "signal") {
    const k = Number(b.k);
    if (!TFS.includes(b.tf) || !Object.hasOwn(SETTINGS, b.ind) || !Number.isInteger(k) || !SETTINGS[b.ind][k]) return { error: "unknown indicator setting" };
    return { spec: { tf: b.tf, ind: b.ind, k, side: sideOf(b), label: settingLabel(b.ind, SETTINGS[b.ind][k]) } };
  }
  return { error: "unknown alert" };
}

export function addProfileRoutes(app, { tooMany }) {
  const body = (c) => c.req.json().catch(() => ({}));
  const langOf = (b) => (b.lang === "en" ? "en" : b.lang === "ar" ? "ar" : undefined);
  app.use("/api/my/*", async (c, next) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    c.header("Cache-Control", "no-store");
    await next();
  });

  app.get("/api/my/access", (c) => c.json(accessOf(c)));
  // One code opens one browser for good. Wrong codes count towards the rate limit above.
  app.post("/api/my/unlock", async (c) => {
    const b = await body(c);
    const code = normCode(b.code);
    if (code.length !== 8) return c.json({ error: "bad code" }, 400);
    const row = db.prepare("SELECT id FROM access_codes WHERE code_hash = ? AND used_at IS NULL").get(hash(code));
    if (!row) return c.json({ error: "bad code" }, 400);
    const p = profileOf(c, { create: true });
    db.transaction(() => {
      db.prepare("UPDATE access_codes SET used_by = ?, used_at = ? WHERE id = ?").run(p.id, now(), row.id);
      db.prepare("UPDATE profiles SET unlocked_at = ? WHERE id = ?").run(now(), p.id);
    })();
    return c.json(accessOf(c));
  });

  app.get("/api/my/desk", (c) => {
    const p = profileOf(c);
    return c.json(p ? deskOf(p.id) : EMPTY);
  });

  app.post("/api/my/favorite", async (c) => {
    const b = await body(c);
    const ref = typeof b.ref === "string" ? b.ref.slice(0, 60) : "";
    if (!KINDS.includes(b.kind) || !/^[\w:.-]{1,60}$/.test(ref)) return c.json({ error: "bad request" }, 400);
    // saving something needs an account; what a browser saved before that rule stays, and can still be removed
    if (b.on === true && !accountProfile(c)) return c.json({ error: "sign_in" }, 401);
    const p = profileOf(c, { lang: langOf(b) });
    if (!p) return c.json({ ok: true });
    if (b.on === true) {
      if (db.prepare("SELECT COUNT(*) AS n FROM favorites WHERE profile_id = ?").get(p.id).n >= MAX_FAVORITES) return c.json({ error: "too many favourites" }, 400);
      db.prepare("INSERT OR IGNORE INTO favorites (profile_id, kind, ref, created_at) VALUES (?, ?, ?, ?)").run(p.id, b.kind, ref, now());
    } else db.prepare("DELETE FROM favorites WHERE profile_id = ? AND kind = ? AND ref = ?").run(p.id, b.kind, ref);
    return c.json({ ok: true });
  });

  app.post("/api/my/alerts", async (c) => {
    const b = await body(c);
    const { spec, error } = alertSpec(b);
    if (error) return c.json({ error }, 400);
    if (!accountProfile(c)) return c.json({ error: "sign_in" }, 401);
    const p = profileOf(c, { lang: langOf(b) });
    if (db.prepare("SELECT COUNT(*) AS n FROM alerts WHERE profile_id = ? AND active = 1").get(p.id).n >= MAX_ALERTS) return c.json({ error: "too many alerts" }, 400);
    const text = JSON.stringify(spec);
    const same = db
      .prepare("SELECT id, spec FROM alerts WHERE profile_id = ? AND kind = ? AND symbol = ?")
      .all(p.id, b.kind, b.symbol)
      .find((a) => (b.kind === "signal" ? sameSignal(JSON.parse(a.spec), spec) : a.spec === text));
    // remember the signal as it stands, so only the next change fires
    const key = b.kind === "signal" ? String(flipFor(b.symbol, spec)?.t ?? LATER) : "";
    if (same) db.prepare("UPDATE alerts SET active = 1, last_key = ?, spec = ? WHERE id = ?").run(key, text, same.id);
    else db.prepare("INSERT INTO alerts (profile_id, kind, symbol, spec, last_key, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(p.id, b.kind, b.symbol, text, key, now());
    return c.json(deskOf(p.id));
  });
  app.delete("/api/my/alerts/:id", (c) => {
    const p = profileOf(c);
    if (!p) return c.json(EMPTY);
    db.prepare("DELETE FROM alerts WHERE id = ? AND profile_id = ?").run(Number(c.req.param("id")), p.id);
    return c.json(deskOf(p.id));
  });

  app.post("/api/my/inbox/read", (c) => {
    const p = profileOf(c);
    if (p) db.prepare("UPDATE profile_inbox SET read = 1 WHERE profile_id = ? AND read = 0").run(p.id);
    return c.json({ ok: true });
  });

  // Links this browser's push subscription to the desk. The endpoint is the browser's own secret.
  app.post("/api/my/push", async (c) => {
    const b = await body(c);
    const p = profileOf(c, { create: true, lang: langOf(b) });
    const n = db.prepare("UPDATE push_subs SET profile_id = ? WHERE endpoint = ? AND audience = 'visitor'").run(p.id, String(b.endpoint || "").slice(0, 1000)).changes;
    return n ? c.json({ ok: true }) : c.json({ error: "not subscribed" }, 404);
  });

  // "Delete my data": the profile, and everything that hangs on it.
  app.delete("/api/my/desk", (c) => {
    const p = profileOf(c);
    if (p && accountProfile(c)) {
      // the account stays, with its access code and its bots; only what is on the desk goes
      for (const t of ["favorites", "alerts", "profile_inbox", "mt5_links"]) db.prepare(`DELETE FROM ${t} WHERE profile_id = ?`).run(p.id);
      return c.json(deskOf(p.id));
    }
    if (p) db.prepare("DELETE FROM profiles WHERE id = ?").run(p.id);
    setCookie(c, "aq_p", "", { path: "/", maxAge: 0 });
    return c.json(EMPTY);
  });
}

// ---------- firing alerts ----------
const fmt = (v) => Number(v).toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 5 : 2 });
const fired = db.prepare("UPDATE alerts SET fired_at = ?, active = ?, last_key = ? WHERE id = ?");

let busy = false;
/** Price alerts fire once and then switch off. */
export async function checkPriceAlerts() {
  if (busy) return;
  busy = true;
  try {
    const rows = db.prepare("SELECT * FROM alerts WHERE active = 1 AND kind = 'price'").all();
    if (!rows.length) return;
    const prices = await livePrices([...new Set(rows.map((r) => r.symbol))]);
    for (const a of rows) {
      const p = prices[a.symbol];
      const s = JSON.parse(a.spec);
      if (!(p > 0) || (s.dir === "above" ? p < s.price : p > s.price)) continue;
      fired.run(now(), 0, "", a.id);
      const up = s.dir === "above";
      notifyProfile(a.profile_id, {
        title_en: `${a.symbol} is ${up ? "above" : "below"} ${fmt(s.price)}`,
        title_ar: `${a.symbol} صار ${up ? "فوق" : "تحت"} ${fmt(s.price)}`,
        body_en: `Price now: ${fmt(p)}. You asked us to tell you.`,
        body_ar: `السعر هلق: ${fmt(p)}. هاد التنبيه اللي طلبته.`,
        url: `/my`,
        tag: `aq-alert-${a.id}`,
      });
    }
  } catch (e) {
    console.error("[alerts] price check failed", e);
  } finally {
    busy = false;
  }
}

/** Called after each signal refresh. Signal and opportunity alerts stay on and fire at every change. */
export function checkSignalAlerts(newOpps) {
  for (const a of db.prepare("SELECT * FROM alerts WHERE active = 1 AND kind IN ('signal', 'opportunity')").all()) {
    if (a.kind === "opportunity") {
      // alerts from before the styles have none: they hear about day and long-term trades, not about scalps
      const { style } = JSON.parse(a.spec);
      const o = newOpps.find((x) => x.symbol === a.symbol && (style ? MODES[style].includes(x.tf) : !MODES.scalp.includes(x.tf)));
      if (!o) continue;
      fired.run(now(), 1, String(o.id), a.id);
      const buy = o.side === 1;
      notifyProfile(a.profile_id, {
        title_en: `New ${buy ? "buy" : "sell"} setup on ${o.symbol}`,
        title_ar: `فرصة ${buy ? "شراء" : "بيع"} جديدة على ${o.symbol}`,
        body_en: `${o.tf} chart. Open the site for the details. Not investment advice.`,
        body_ar: `فريم ${o.tf}. افتح الموقع لتشوف التفاصيل. هاد مو نصيحة استثمارية.`,
        url: `/opportunities#o${o.id}`,
        tag: `aq-opp-${o.id}`,
      });
      continue;
    }
    const s = JSON.parse(a.spec);
    const f = flipFor(a.symbol, s);
    if (!f || String(f.t) === a.last_key) continue;
    // the prices now come from another source: note where the signal stands, there is no news in it
    if (sourceMoved(a.symbol)) {
      db.prepare("UPDATE alerts SET last_key = ? WHERE id = ?").run(String(f.t), a.id);
      continue;
    }
    if (a.last_key === LATER) {
      fired.run(a.fired_at, 1, String(f.t), a.id);
      continue;
    }
    const wanted = s.side === "any" || (s.side === "buy") === (f.side === 1);
    fired.run(wanted ? now() : a.fired_at, 1, String(f.t), a.id);
    if (!wanted) continue;
    const buy = f.side === 1;
    notifyProfile(a.profile_id, {
      title_en: `${s.label} on ${a.symbol} turned ${buy ? "up: buy" : "down: sell"} signal`,
      title_ar: `${s.label} على ${a.symbol} ${buy ? "طلع: إشارة شراء" : "نزل: إشارة بيع"}`,
      body_en: `${s.tf} chart, at ${fmt(f.p)}. Not investment advice.`,
      body_ar: `فريم ${s.tf}، على سعر ${fmt(f.p)}. هاد مو نصيحة استثمارية.`,
      url: `/indicators?s=${a.symbol}&tf=${s.tf}`,
      tag: `aq-alert-${a.id}`,
    });
  }
}

export function startAlerts() {
  if (process.env.MARKET_ALERTS === "off") return;
  setInterval(checkPriceAlerts, 60_000).unref();
  // desks without an account that nobody opened for 14 months (longer than the cookie lives)
  const prune = () => db.prepare("DELETE FROM profiles WHERE seen_at < ? AND id NOT IN (SELECT profile_id FROM accounts WHERE profile_id IS NOT NULL)").run(new Date(Date.now() - 425 * 864e5).toISOString());
  prune();
  setInterval(prune, 24 * 3600_000).unref();
}
