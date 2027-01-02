// Who may do what in the admin. The owner sees everything. On top of that each site can have one admin of its own, with
// their own username, password and address (trading.…/admin, ai.…/admin): the trading admin never sees the AI site's
// customers, and the other way round. The rules are checked here, on the server, for every request: a path that isn't listed
// below is the owner's only, so a new admin route is closed to the site admins until someone decides otherwise.
import { db, getSettings, setSetting } from "./db.mjs";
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
// admins from before usernames get their site's name: "trading" or "ai"
if (!db.prepare("PRAGMA table_info(site_admins)").all().some((c) => c.name === "username")) {
  db.exec("ALTER TABLE site_admins ADD COLUMN username TEXT NOT NULL DEFAULT ''; UPDATE site_admins SET username = site;");
}

export const SITES = ["trading", "ai"];
/** The site an address belongs to, or "" when it serves both (localhost, a preview address). */
export function siteOfHost(host) {
  const first = String(host || "").toLowerCase().replace(/^www\./, "").split(".")[0];
  return SITES.includes(first) ? first : "";
}
/** May this admin use the admin on this address? The owner may use both; a site's admin only their own site's. */
export const mayUseHost = (role, host) => role === "owner" || !siteOfHost(host) || siteOfHost(host) === role;

/** First part of the path under /api/admin. */
const BOTH = ["me", "password", "logout-all", "summary", "settings", "leads", "chats", "stats", "notifications", "push", "broadcasts", "audit", "email", "emails"];
const ONLY = {
  trading: ["bots", "submissions", "sales", "opportunities", "brief", "indicator-catalog", "indicators", "access", "mt5", "research", "market", "accounts", "grants"],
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
    "feature_opportunities", "feature_insights", "feature_submissions", "feature_mt5", "feature_quant", "mt5_download_url", "opps_mode", "brief_mode", "opps_line_en", "opps_line_ar", "feature_trial", "trial_days",
    "notify_submission", "licence_brokers",
  ],
  ai: ["openrouter_model", "ai_daily_cap", "ai_questions_per_bot", "ai_questions_scope", "ai_questions_algo"],
};
export const settingsFor = (role, all) => (role === "owner" ? all : all.filter((k) => SETTINGS[role].includes(k)));

const rowOf = (site) => db.prepare("SELECT * FROM site_admins WHERE site = ?").get(site);
export const siteEpoch = (site) => rowOf(site)?.epoch ?? 0;
export const endSiteSessions = (site) => db.prepare("UPDATE site_admins SET epoch = epoch + 1 WHERE site = ?").run(site);

/** Usernames are small letters, digits, dots, dashes and underscores. "" when it isn't one. */
export function cleanUsername(v) {
  const u = typeof v === "string" ? v.trim().toLowerCase() : "";
  return /^[a-z0-9][a-z0-9._-]{1,31}$/.test(u) ? u : "";
}
export const ownerUsername = () => getSettings().admin_username || "owner";
export const usernameOf = (role) => (role === "owner" ? ownerUsername() : (rowOf(role)?.username ?? ""));
const usernameTaken = (username, except) => ["owner", ...SITES].some((r) => r !== except && usernameOf(r) === username);

export const sitePasswordOk = (site, pw) => passwordOk(pw, rowOf(site)?.password_hash);
/** The site whose admin has this username and password, or null. */
export async function siteByLogin(username, pw) {
  const u = cleanUsername(username);
  const row = u ? db.prepare("SELECT site, password_hash FROM site_admins WHERE username = ?").get(u) : undefined;
  return (await passwordOk(pw, row?.password_hash)) ? row.site : null;
}
export const signedIn = (site) => db.prepare("UPDATE site_admins SET login_at = ? WHERE site = ?").run(new Date().toISOString(), site);
/** Makes or changes a site's admin. Their other sessions end. */
export async function setSitePassword(site, pw, name, username) {
  const hash = await hashPassword(pw);
  db.prepare(
    `INSERT INTO site_admins (site, name, username, password_hash, updated_at) VALUES (@site, @name, COALESCE(@username, @site), @hash, @at)
     ON CONFLICT (site) DO UPDATE SET password_hash = excluded.password_hash, epoch = epoch + 1, updated_at = excluded.updated_at,
       name = CASE WHEN @keep THEN name ELSE excluded.name END, username = COALESCE(@username, username)`,
  ).run({ site, name: name ?? "", username: username ?? null, hash, at: new Date().toISOString(), keep: name === undefined ? 1 : 0 });
}

/** The owner's page for the usernames and the two site admins. `ownerPassword(pw)` tells whether it is the owner's own. */
export function addAdminRoutes(admin, { audit, clean, minPassword, ownerPassword }) {
  const list = () => ["owner", ...SITES].map((site) => {
    if (site === "owner") return { site, on: true, name: "", username: ownerUsername(), loginAt: null, updatedAt: null };
    const r = rowOf(site);
    return { site, on: Boolean(r), name: r?.name ?? "", username: r?.username ?? site, loginAt: r?.login_at ?? null, updatedAt: r?.updated_at ?? null };
  });
  admin.get("/admins", (c) => c.json(list()));
  admin.put("/admins/:site", async (c) => {
    const site = c.req.param("site");
    if (site !== "owner" && !SITES.includes(site)) return c.json({ error: "not found" }, 404);
    const b = await c.req.json().catch(() => ({}));
    const username = cleanUsername(b.username);
    if (!username) return c.json({ error: "The username needs 2 to 32 letters or digits (also . - _), without spaces." }, 400);
    if (usernameTaken(username, site)) return c.json({ error: "Another admin already has this username." }, 400);
    if (site === "owner") {
      setSetting("admin_username", username);
      audit(c, "admin.username", site);
      return c.json(list());
    }
    const pw = typeof b.password === "string" ? b.password : "";
    // an admin who is already set up can get a new name or username and keep their password
    if (!pw && rowOf(site)) {
      db.prepare("UPDATE site_admins SET name = ?, username = ?, updated_at = ? WHERE site = ?").run(clean(b.name, 80), username, new Date().toISOString(), site);
      audit(c, "admin.set", site);
      return c.json(list());
    }
    if (pw.length < minPassword || pw.length > 200) return c.json({ error: `The password needs at least ${minPassword} characters.` }, 400);
    // never hand out the owner's password, or one the other admin knows
    const taken = ownerPassword(pw) || (await Promise.all(SITES.filter((s) => s !== site).map((s) => sitePasswordOk(s, pw)))).some(Boolean);
    if (taken) return c.json({ error: "Choose a password no other admin uses." }, 400);
    await setSitePassword(site, pw, clean(b.name, 80), username);
    audit(c, "admin.set", site);
    return c.json(list());
  });
  admin.delete("/admins/:site", (c) => {
    const n = db.prepare("DELETE FROM site_admins WHERE site = ?").run(c.req.param("site")).changes;
    if (n) audit(c, "admin.remove", c.req.param("site"));
    return c.json(list());
  });
}
