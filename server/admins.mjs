// Who may do what in the admin. The owner (the password that was always there) sees everything. On top of that each
// site can have one admin of its own, with their own password: the trading admin never sees the AI site's customers,
// and the other way round. The rules are checked here, on the server, for every request: a path that isn't listed
// below is the owner's only, so a new admin route is closed to the site admins until someone decides otherwise.
import { db } from "./db.mjs";
import { hashPassword, passwordOk } from "./passwords.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS site_admins (
  site TEXT PRIMARY KEY CHECK (site IN ('trading', 'ai')),
  name TEXT NOT NULL DEFAULT '',
  password_hash TEXT NOT NULL,
  epoch INTEGER NOT NULL DEFAULT 1,
  login_at TEXT,
  updated_at TEXT NOT NULL
) WITHOUT ROWID;
`);

export const SITES = ["trading", "ai"];
/** First part of the path under /api/admin. */
const BOTH = ["me", "password", "logout-all", "summary", "settings", "leads", "chats", "stats", "notifications", "push", "broadcasts", "audit", "email", "emails"];
const ONLY = {
  trading: ["bots", "submissions", "sales", "opportunities", "brief", "indicator-catalog", "indicators", "access", "mt5", "market", "accounts", "grants"],
  ai: ["services", "prices", "ig", "ai"],
};
/** May this admin open this path? `role` is "owner", "trading" or "ai". */
export function mayOpen(role, path) {
  if (role === "owner") return true;
  const first = path.replace(/^\/api\/admin\/?/, "").split("/")[0];
  return SITES.includes(role) && (BOTH.includes(first) || ONLY[role].includes(first));
}

/** Settings a site admin sees and changes. Everything else (contact details, legal, search engines) is the owner's. */
const SETTINGS = {
  trading: [
    "orbex_referral_url", "practice_trades", "market_alerts", "market_th_BTC", "market_th_ETH", "market_th_GOLD", "market_cooldown_h", "market_daily_max",
    "feature_opportunities", "feature_insights", "feature_submissions", "feature_mt5", "mt5_download_url", "opps_mode", "brief_mode", "feature_trial", "trial_days",
    "notify_submission", "licence_brokers",
  ],
  ai: ["openrouter_model", "ai_daily_cap", "ai_questions_per_bot", "ai_questions_scope", "ai_questions_algo"],
};
export const settingsFor = (role, all) => (role === "owner" ? all : all.filter((k) => SETTINGS[role].includes(k)));

const rowOf = (site) => db.prepare("SELECT * FROM site_admins WHERE site = ?").get(site);
export const siteEpoch = (site) => rowOf(site)?.epoch ?? 0;
export const endSiteSessions = (site) => db.prepare("UPDATE site_admins SET epoch = epoch + 1 WHERE site = ?").run(site);

/** The site this password belongs to, or null. */
export async function siteByPassword(pw) {
  for (const site of SITES) {
    const row = rowOf(site);
    if (row && (await passwordOk(pw, row.password_hash))) {
      db.prepare("UPDATE site_admins SET login_at = ? WHERE site = ?").run(new Date().toISOString(), site);
      return site;
    }
  }
  return null;
}
/** Makes or changes a site's admin. Their other sessions end. */
export async function setSitePassword(site, pw, name) {
  const hash = await hashPassword(pw);
  db.prepare(
    `INSERT INTO site_admins (site, name, password_hash, updated_at) VALUES (@site, @name, @hash, @at)
     ON CONFLICT (site) DO UPDATE SET password_hash = excluded.password_hash, epoch = epoch + 1, updated_at = excluded.updated_at,
       name = CASE WHEN @keep THEN name ELSE excluded.name END`,
  ).run({ site, name: name ?? "", hash, at: new Date().toISOString(), keep: name === undefined ? 1 : 0 });
}

/** The owner's page for the two site admins. `ownerPassword(pw)` tells whether it is the owner's own. */
export function addAdminRoutes(admin, { audit, clean, minPassword, ownerPassword }) {
  const list = () => SITES.map((site) => {
    const r = rowOf(site);
    return { site, on: Boolean(r), name: r?.name ?? "", loginAt: r?.login_at ?? null, updatedAt: r?.updated_at ?? null };
  });
  admin.get("/admins", (c) => c.json(list()));
  admin.put("/admins/:site", async (c) => {
    const site = c.req.param("site");
    if (!SITES.includes(site)) return c.json({ error: "not found" }, 404);
    const b = await c.req.json().catch(() => ({}));
    const pw = typeof b.password === "string" ? b.password : "";
    if (pw.length < minPassword || pw.length > 200) return c.json({ error: `The password needs at least ${minPassword} characters.` }, 400);
    // the password alone decides who signs in, so no two may be the same
    const taken = ownerPassword(pw) || (await Promise.all(SITES.filter((s) => s !== site).map((s) => passwordOk(pw, rowOf(s)?.password_hash)))).some(Boolean);
    if (taken) return c.json({ error: "Choose a password no other admin uses." }, 400);
    await setSitePassword(site, pw, clean(b.name, 80));
    audit(c, "admin.set", site);
    return c.json(list());
  });
  admin.delete("/admins/:site", (c) => {
    const n = db.prepare("DELETE FROM site_admins WHERE site = ?").run(c.req.param("site")).changes;
    if (n) audit(c, "admin.remove", c.req.param("site"));
    return c.json(list());
  });
}
