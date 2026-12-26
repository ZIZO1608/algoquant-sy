// Website ↔ MetaTrader 5, without ever asking for a trading password.
//
// The visitor writes their account number here and gets a link key. They paste it into the AlgoQuant Connector
// (mt5/AlgoQuantConnector.mq5), which runs inside their own MetaTrader. When they accept an opportunity on the site it is
// queued; the connector asks for queued orders every few seconds, opens the trade with their own risk limits and
// reports back. This server can't log in to anyone's account, and a key can't withdraw or see anything but what the
// connector sends. Off until the admin turns it on (feature_mt5).
import { createHash, randomBytes } from "node:crypto";
import { db, getSettings } from "./db.mjs";
import { accessOf, notifyProfile, profileOf } from "./profile.mjs";
import { studyPrice } from "./signals.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS mt5_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  profile_id INTEGER NOT NULL UNIQUE REFERENCES profiles (id) ON DELETE CASCADE,
  key_hash TEXT NOT NULL UNIQUE,
  account TEXT NOT NULL,
  risk_pct REAL NOT NULL DEFAULT 0.5 CHECK (risk_pct > 0 AND risk_pct <= 2),
  max_open INTEGER NOT NULL DEFAULT 3 CHECK (max_open BETWEEN 1 AND 10),
  is_demo INTEGER,
  server TEXT NOT NULL DEFAULT '',
  balance REAL, equity REAL, currency TEXT NOT NULL DEFAULT '',
  version TEXT NOT NULL DEFAULT '',
  seen_at TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS mt5_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  link_id INTEGER NOT NULL REFERENCES mt5_links (id) ON DELETE CASCADE,
  opportunity_id INTEGER NOT NULL REFERENCES opportunities (id) ON DELETE CASCADE,
  symbol TEXT NOT NULL, side INTEGER NOT NULL, stop_pct REAL NOT NULL, target_pct REAL NOT NULL, risk_pct REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'filled', 'rejected', 'expired', 'cancelled')),
  ticket TEXT NOT NULL DEFAULT '', price REAL, message TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, expires_at TEXT NOT NULL,
  UNIQUE (link_id, opportunity_id)
);
CREATE INDEX IF NOT EXISTS mt5_orders_queue ON mt5_orders (link_id, status);
CREATE INDEX IF NOT EXISTS mt5_orders_opp ON mt5_orders (opportunity_id);
`);

const now = () => new Date().toISOString();
const hash = (t) => createHash("sha256").update(t).digest("hex");
/** An accepted opportunity has to reach MetaTrader while its price still means something. */
const ORDER_LIFE_MS = 5 * 60_000;
const ONLINE_MS = 60_000;
const on = () => getSettings().feature_mt5 === "1";
const linkOf = (profileId) => db.prepare("SELECT * FROM mt5_links WHERE profile_id = ?").get(profileId);
const expireOld = () => db.prepare("UPDATE mt5_orders SET status = 'expired', updated_at = ? WHERE status = 'queued' AND expires_at < ?").run(now(), now());

function view(profileId) {
  const l = profileId ? linkOf(profileId) : null;
  expireOld();
  return {
    on: on(),
    download: getSettings().mt5_download_url || "",
    link: l && {
      account: l.account, riskPct: l.risk_pct, maxOpen: l.max_open, demo: l.is_demo === null ? null : !!l.is_demo, server: l.server,
      balance: l.balance, equity: l.equity, currency: l.currency, seenAt: l.seen_at, online: Boolean(l.seen_at && Date.now() - Date.parse(l.seen_at) < ONLINE_MS),
    },
    orders: l ? db.prepare("SELECT id, opportunity_id AS opportunityId, symbol, side, status, ticket, price, message, created_at AS createdAt FROM mt5_orders WHERE link_id = ? ORDER BY id DESC LIMIT 30").all(l.id) : [],
  };
}

export function addMt5Routes(app, { limited, ipOf, clean }) {
  const json = (c) => c.req.json().catch(() => ({}));
  const closed = (c) => !on() && c.json({ error: "off" }, 403);
  const settingsOf = (b, old = {}) => {
    const risk = Number(b.riskPct ?? old.risk_pct ?? 0.5);
    const max = Number(b.maxOpen ?? old.max_open ?? 3);
    return risk > 0 && risk <= 2 && Number.isInteger(max) && max >= 1 && max <= 10 ? { risk, max } : null;
  };

  app.get("/api/my/mt5", (c) => c.json(view(profileOf(c)?.id)));
  // Makes (or remakes) the link. The key is shown once; making a new one stops the old one.
  app.post("/api/my/mt5", async (c) => {
    if (closed(c)) return closed(c);
    if (limited(`mt5-link:${ipOf(c)}`, 10, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const b = await json(c);
    const account = String(b.account || "").trim();
    const s = settingsOf(b);
    if (!/^\d{4,12}$/.test(account) || !s) return c.json({ error: "account" }, 400);
    const p = profileOf(c, { create: true });
    const key = `AQ-${randomBytes(24).toString("base64url")}`;
    db.prepare("DELETE FROM mt5_links WHERE profile_id = ?").run(p.id);
    db.prepare("INSERT INTO mt5_links (profile_id, key_hash, account, risk_pct, max_open, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(p.id, hash(key), account, s.risk, s.max, now());
    return c.json({ ...view(p.id), key });
  });
  app.patch("/api/my/mt5", async (c) => {
    const p = profileOf(c);
    const l = p && linkOf(p.id);
    const s = l && settingsOf(await json(c), l);
    if (!s) return c.json({ error: "bad_request" }, 400);
    db.prepare("UPDATE mt5_links SET risk_pct = ?, max_open = ? WHERE id = ?").run(s.risk, s.max, l.id);
    return c.json(view(p.id));
  });
  app.delete("/api/my/mt5", (c) => {
    const p = profileOf(c);
    if (p) db.prepare("DELETE FROM mt5_links WHERE profile_id = ?").run(p.id);
    return c.json(view(p?.id));
  });

  // "Accept" on an opportunity.
  app.post("/api/my/mt5/accept", async (c) => {
    if (closed(c)) return closed(c);
    const p = profileOf(c);
    const l = p && linkOf(p.id);
    if (!l) return c.json({ error: "no_link" }, 400);
    if (!accessOf(c).full) return c.json({ error: "locked" }, 403);
    if (!l.seen_at || Date.now() - Date.parse(l.seen_at) > ONLINE_MS) return c.json({ error: "offline" }, 409);
    const o = db.prepare("SELECT * FROM opportunities WHERE id = ? AND status = 'open'").get(Number((await json(c)).opportunityId));
    if (!o) return c.json({ error: "over" }, 409);
    const price = await studyPrice(o.symbol, o.px).catch(() => null);
    if (!price) return c.json({ error: "no_price" }, 503);
    // late: past the stop, or already half way to the target
    const done = (o.side * (price - o.entry)) / Math.abs(o.target - o.entry);
    if (done > 0.5 || o.side * (price - o.stop) <= 0) return c.json({ error: "moved" }, 409);
    // distances in percent of the price now: a broker's quote differs from ours (futures, spread)
    const r = db.prepare(
      `INSERT OR IGNORE INTO mt5_orders (link_id, opportunity_id, symbol, side, stop_pct, target_pct, risk_pct, status, created_at, updated_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?)`,
    ).run(l.id, o.id, o.symbol, o.side, (Math.abs(price - o.stop) / price) * 100, (Math.abs(o.target - price) / price) * 100, l.risk_pct, now(), now(), new Date(Date.now() + ORDER_LIFE_MS).toISOString());
    if (!r.changes) return c.json({ error: "already" }, 409);
    return c.json(view(p.id));
  });
  app.post("/api/my/mt5/orders/:id/cancel", (c) => {
    const p = profileOf(c);
    const l = p && linkOf(p.id);
    if (l) db.prepare("UPDATE mt5_orders SET status = 'cancelled', updated_at = ? WHERE id = ? AND link_id = ? AND status = 'queued'").run(now(), Number(c.req.param("id")), l.id);
    return c.json(view(p?.id));
  });

  // ----- the connector -----
  // Plain text both ways (key=value lines in, one order per line out), because MQL5 has no JSON.
  const ea = async (c) => {
    if (limited(`ea:${ipOf(c)}`, 240, 60_000)) return { res: c.text("ERR slow_down", 429) };
    const key = c.req.header("x-aq-key") || "";
    const l = /^AQ-[\w-]{32}$/.test(key) ? db.prepare("SELECT * FROM mt5_links WHERE key_hash = ?").get(hash(key)) : null;
    if (!l) return { res: c.text("ERR key", 401) };
    if (!on()) return { res: c.text("ERR off", 403) };
    const raw = (await c.req.text()).slice(0, 4000);
    const f = Object.fromEntries(raw.split(/\r?\n/).map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1).replace(/\0/g, "").trim()]).filter(([k]) => k));
    if (f.account !== l.account) return { res: c.text("ERR account", 403) };
    return { l, f };
  };
  const num = (v) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null);

  app.post("/api/ea/sync", async (c) => {
    const { res, l, f } = await ea(c);
    if (res) return res;
    db.prepare("UPDATE mt5_links SET seen_at = ?, is_demo = ?, server = ?, balance = ?, equity = ?, currency = ?, version = ? WHERE id = ?").run(
      now(), f.demo === "1" ? 1 : 0, clean(f.server, 80), num(f.balance), num(f.equity), clean(f.currency, 8), clean(f.version, 12), l.id,
    );
    expireOld();
    // an order is handed out until its result is reported; the connector recognises one it already opened by its id
    const rows = db.prepare("SELECT * FROM mt5_orders WHERE link_id = ? AND status = 'queued' ORDER BY id").all(l.id);
    return c.text([`OK|${l.max_open}`, ...rows.map((o) => ["ORDER", o.id, o.symbol, o.side === 1 ? "BUY" : "SELL", o.stop_pct.toFixed(5), o.target_pct.toFixed(5), o.risk_pct.toFixed(2)].join("|"))].join("\n"));
  });
  app.post("/api/ea/report", async (c) => {
    const { res, l, f } = await ea(c);
    if (res) return res;
    const status = f.status === "filled" ? "filled" : "rejected";
    const o = db.prepare("SELECT * FROM mt5_orders WHERE id = ? AND link_id = ?").get(Number(f.order), l.id);
    if (!o) return c.text("ERR order", 404);
    // a fill is recorded even if the order expired here meanwhile: the trade is real
    const n = db.prepare("UPDATE mt5_orders SET status = ?, ticket = ?, price = ?, message = ?, updated_at = ? WHERE id = ? AND (status = 'queued' OR (? = 'filled' AND status IN ('expired', 'cancelled')))").run(status, clean(f.ticket, 30), num(f.price), clean(f.message, 200), now(), o.id, status).changes;
    if (n) {
      const ok = status === "filled";
      const side = o.side === 1 ? ["Buy", "شراء"] : ["Sell", "بيع"];
      notifyProfile(l.profile_id, {
        title_en: ok ? `${side[0]} ${o.symbol} opened on your account` : `${o.symbol} was not opened`,
        title_ar: ok ? `انفتحت صفقة ${side[1]} على ${o.symbol} بحسابك` : `ما انفتحت صفقة ${o.symbol}`,
        body_en: ok ? `Price ${f.price || "-"}, ticket ${f.ticket || "-"}.` : clean(f.message, 120) || "MetaTrader refused the order.",
        body_ar: ok ? `السعر ${f.price || "-"}، رقم الصفقة ${f.ticket || "-"}.` : `السبب من MetaTrader: ${clean(f.message, 120) || "رفض الطلب"}`,
        url: "/connect", tag: `aq-order-${o.id}`,
      });
    }
    return c.text("OK");
  });
}

export function addMt5AdminRoutes(admin) {
  admin.get("/mt5", (c) => {
    const since = new Date(Date.now() - ONLINE_MS).toISOString();
    return c.json({
      links: db.prepare("SELECT COUNT(*) AS n FROM mt5_links").get().n,
      online: db.prepare("SELECT COUNT(*) AS n FROM mt5_links WHERE seen_at >= ?").get(since).n,
      orders: db.prepare("SELECT status, COUNT(*) AS n FROM mt5_orders GROUP BY status").all(),
    });
  });
}
