// The bots' files, who has which bot, and the lock that keeps a bot on Orbex.
//
// The team uploads a bot's files (one file or a whole folder) in the admin. They are private: a customer signs in, gets
// the bot (free ones by themselves, paid ones when the team gives it to them) and downloads it from "My bots".
//
// The lock. A website can't stop a file from being copied, so the bot itself asks: server/licence.mqh is compiled into
// it, and every few hours it sends its account number and broker here. The answer is yes only when the customer added
// that account number on the site, still has the bot, and the account is at an allowed broker (Orbex). The answer is
// signed with the bot's own secret, so a fake server can't say yes. A compiled bot WITHOUT that file in it can't be
// locked by anything on this side; the admin page says so and shows whether a locked bot ever checked in.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bodyLimit } from "hono/body-limit";
import { accountOf, termsDue } from "./accounts.mjs";
import { db, getSettings } from "./db.mjs";
import { mailEnabled } from "./mail.mjs";
import { notifyProfile } from "./profile.mjs";
import { zip } from "./zip.mjs";

const addColumn = (t, n, ddl) => db.prepare(`PRAGMA table_info(${t})`).all().some((c) => c.name === n) || db.exec(`ALTER TABLE ${t} ADD COLUMN ${ddl}`);
addColumn("bots", "locked", "locked INTEGER NOT NULL DEFAULT 0");
addColumn("bots", "lock_secret", "lock_secret TEXT NOT NULL DEFAULT ''");
addColumn("bots", "lock_seen_at", "lock_seen_at TEXT");
db.exec(`
CREATE TABLE IF NOT EXISTS bot_files (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bot_id INTEGER NOT NULL REFERENCES bots (id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  store TEXT NOT NULL UNIQUE,
  size INTEGER NOT NULL,
  deliver INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (bot_id, path)
);
-- who has which bot
CREATE TABLE IF NOT EXISTS bot_grants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bot_id INTEGER NOT NULL REFERENCES bots (id) ON DELETE CASCADE,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  max_accounts INTEGER NOT NULL DEFAULT 1 CHECK (max_accounts BETWEEN 1 AND 20),
  expires_at TEXT,
  revoked_at TEXT,
  note TEXT NOT NULL DEFAULT '',
  downloads INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (bot_id, account_id)
);
CREATE INDEX IF NOT EXISTS bot_grants_account ON bot_grants (account_id);
-- the MetaTrader accounts a customer runs a bot on
CREATE TABLE IF NOT EXISTS bot_accounts (
  grant_id INTEGER NOT NULL REFERENCES bot_grants (id) ON DELETE CASCADE,
  login TEXT NOT NULL,
  added_at TEXT NOT NULL,
  removed_at TEXT,
  seen_at TEXT,
  server TEXT NOT NULL DEFAULT '',
  demo INTEGER,
  refused TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (grant_id, login)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS bot_accounts_login ON bot_accounts (login);
`);

const STORE = join(process.env.DATA_DIR || "./data", "bots");
const DAY = 864e5;
const MAX_FILE = 20 * 1024 * 1024;
const MAX_TOTAL = 60 * 1024 * 1024;
const MAX_FILES = 80;
const TYPES = /\.(ex4|ex5|mq4|mq5|mqh|set|tpl|ini|csv|txt|pdf|zip|json|png|jpe?g)$/i;
const SOURCE = /\.(mq4|mq5|mqh)$/i;
const PROGRAM = /\.(ex4|ex5|mq4|mq5|zip)$/i;
/** A freed place can take a new account number after this long, so one bot isn't passed around. */
const SWAP_DAYS = 14;
/** How long one yes lasts. The bot asks again well before, so a short outage here never stops it. */
const YES_SECONDS = 24 * 3600;
const now = () => new Date().toISOString();

/** "Folder/My bot.ex5" from whatever the browser sent; null when nothing usable is left. */
export function cleanPath(raw) {
  const parts = String(raw || "")
    .split(/[\\/]+/)
    // eslint-disable-next-line no-control-regex
    .map((p) => p.replace(/[\u0000-\u001f<>:"|?*\u200e\u200f\u202a-\u202e]/g, "").trim().replace(/\.+$/, ""))
    .filter((p) => p && p !== "." && p !== "..");
  const path = parts.slice(-8).map((p) => p.slice(-100)).join("/");
  return path || null;
}

const isFree = (price) => !price || /^(free|مجان|\$?\s*0(\.0+)?\s*\$?$)/i.test(price.trim());
const filesOf = (botId) => db.prepare("SELECT id, path, size, deliver, created_at FROM bot_files WHERE bot_id = ? ORDER BY path").all(botId);
/** What a customer gets: never the source code of a locked bot. */
const packageOf = (bot) => db.prepare("SELECT * FROM bot_files WHERE bot_id = ? AND deliver = 1 ORDER BY path").all(bot.id).filter((f) => !(bot.locked && SOURCE.test(f.path)));
const botById = (id) => db.prepare("SELECT * FROM bots WHERE id = ?").get(Number(id));
const secretOf = (bot) => {
  if (bot.lock_secret) return bot.lock_secret;
  const s = randomBytes(32).toString("hex");
  db.prepare("UPDATE bots SET lock_secret = ? WHERE id = ?").run(s, bot.id);
  return s;
};

/** For the public page: which bots can be got here with an account, and which are locked. */
export function botExtras() {
  const out = new Map();
  for (const b of db.prepare("SELECT id, locked FROM bots WHERE visible = 1").all()) out.set(b.id, { locked: Boolean(b.locked), hosted: packageOf(b).length > 0 });
  return out;
}

// ---------- the lock ----------
const sha = (t) => createHash("sha256").update(t).digest("hex");
/** What licence.mqh works out too. */
export const signYes = (secret, { bot, login, seconds, nonce }) => sha(secret + sha(`${secret}OK|${bot}|${login}|${seconds}|${nonce}`));
export const brokers = () => {
  const list = String(getSettings().licence_brokers || "").toLowerCase().split(",").map((x) => x.replace(/[^a-z0-9 .-]/g, "").trim()).filter(Boolean);
  return list.length ? list : ["orbex"];
};
const brokerOk = (server, company) => brokers().some((b) => `${server} ${company}`.toLowerCase().includes(b));
const live = (g) => !g.revoked_at && (!g.expires_at || g.expires_at > now());

/** licence.mqh with this bot's number, secret and brokers filled in: ready to put next to its source code. */
function licenceCode(bot) {
  return readFileSync(new URL("./licence.mqh", import.meta.url), "utf8")
    .replaceAll("__BOT__", String(bot.id))
    .replaceAll("__SECRET__", secretOf(bot))
    .replaceAll("__BROKERS__", brokers().join(","))
    .replaceAll("__SITE__", `https://trading.${(process.env.ROOT_DOMAIN || "algoquant-sy.com").toLowerCase()}`);
}

// ---------- customers ----------
function mine(account) {
  return db
    .prepare(
      `SELECT g.*, b.name, b.platform, b.market, b.locked, b.image_url FROM bot_grants g JOIN bots b ON b.id = g.bot_id
       WHERE g.account_id = ? AND g.revoked_at IS NULL ORDER BY g.id DESC`,
    )
    .all(account.id)
    .map((g) => {
      const files = packageOf({ id: g.bot_id, locked: g.locked });
      return {
        id: g.bot_id, name: g.name, platform: g.platform, market: g.market, image: g.image_url, locked: Boolean(g.locked),
        active: live(g), expiresAt: g.expires_at, maxAccounts: g.max_accounts, files: files.map((f) => ({ path: f.path, size: f.size })),
        accounts: db.prepare("SELECT login, added_at AS addedAt, seen_at AS seenAt, server, demo, refused FROM bot_accounts WHERE grant_id = ? AND removed_at IS NULL ORDER BY added_at").all(g.id),
        nextFreeAt: nextFree(g),
      };
    });
}
/** When a new account number can be added: now (null), or once a number removed lately has waited out its days. */
function nextFree(g) {
  const since = new Date(Date.now() - SWAP_DAYS * DAY).toISOString();
  const used = db.prepare("SELECT removed_at FROM bot_accounts WHERE grant_id = ? AND (removed_at IS NULL OR removed_at > ?) ORDER BY removed_at IS NULL, removed_at").all(g.id, since);
  if (used.length < g.max_accounts || !used[0].removed_at) return null;
  return new Date(Date.parse(used[0].removed_at) + SWAP_DAYS * DAY).toISOString();
}

export function addBotFileRoutes(app, { limited, ipOf }) {
  const signedIn = (c) => {
    const a = accountOf(c);
    if (!a) return { res: c.json({ error: "sign_in" }, 401) };
    if (termsDue(a)) return { res: c.json({ error: "terms_due" }, 403) };
    // a bot goes to a confirmed email only, as soon as the server can send the code
    if (mailEnabled && !a.verified_at) return { res: c.json({ error: "verify" }, 403) };
    return { a };
  };
  const grantOf = (a, botId) => db.prepare("SELECT * FROM bot_grants WHERE account_id = ? AND bot_id = ?").get(a.id, Number(botId));

  app.get("/api/account/bots", (c) => {
    const a = accountOf(c);
    return a ? c.json({ bots: mine(a), swapDays: SWAP_DAYS }) : c.json({ error: "sign_in" }, 401);
  });
  app.post("/api/account/bots/:id/get", (c) => {
    const { res, a } = signedIn(c);
    if (res) return res;
    const bot = botById(c.req.param("id"));
    if (!bot?.visible || !packageOf(bot).length) return c.json({ error: "gone" }, 404);
    const g = grantOf(a, bot.id);
    if (g?.revoked_at) return c.json({ error: "revoked" }, 403);
    if (!g) {
      if (!isFree(bot.price)) return c.json({ error: "paid" }, 403);
      db.prepare("INSERT OR IGNORE INTO bot_grants (bot_id, account_id, created_at) VALUES (?, ?, ?)").run(bot.id, a.id, now());
    }
    return c.json({ bots: mine(a), swapDays: SWAP_DAYS });
  });
  app.get("/api/account/bots/:id/download", (c) => {
    const { res, a } = signedIn(c);
    if (res) return res;
    if (limited(`bot-dl:${a.id}`, 20, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const g = grantOf(a, c.req.param("id"));
    if (!g || !live(g)) return c.json({ error: "gone" }, 404);
    const bot = botById(g.bot_id);
    const files = packageOf(bot).filter((f) => existsSync(join(STORE, f.store)));
    if (!files.length) return c.json({ error: "gone" }, 404);
    db.prepare("UPDATE bot_grants SET downloads = downloads + 1 WHERE id = ?").run(g.id);
    const read = (f) => readFileSync(join(STORE, f.store));
    const one = files.length === 1;
    return download(c, one ? files[0].path.split("/").pop() : `${bot.name}.zip`, one ? read(files[0]) : zip(files.map((f) => ({ name: f.path, data: read(f) }))));
  });

  app.post("/api/account/bots/:id/accounts", async (c) => {
    const { res, a } = signedIn(c);
    if (res) return res;
    const g = grantOf(a, c.req.param("id"));
    if (!g || !live(g)) return c.json({ error: "gone" }, 404);
    const b = (await c.req.json().catch(() => null)) || {};
    const login = String(b.login ?? "").trim();
    if (!/^[1-9]\d{3,14}$/.test(login)) return c.json({ error: "login" }, 400);
    const had = db.prepare("SELECT * FROM bot_accounts WHERE grant_id = ? AND login = ?").get(g.id, login);
    if (b.remove === true) {
      if (had) db.prepare("UPDATE bot_accounts SET removed_at = COALESCE(removed_at, ?) WHERE grant_id = ? AND login = ?").run(now(), g.id, login);
      return c.json({ bots: mine(a), swapDays: SWAP_DAYS });
    }
    if (had && !had.removed_at) return c.json({ bots: mine(a), swapDays: SWAP_DAYS });
    const active = db.prepare("SELECT COUNT(*) AS n FROM bot_accounts WHERE grant_id = ? AND removed_at IS NULL").get(g.id).n;
    if (active >= g.max_accounts) return c.json({ error: "full" }, 409);
    // putting back a number just removed is always fine: it is the same person
    const lately = had?.removed_at && Date.now() - Date.parse(had.removed_at) < SWAP_DAYS * DAY;
    if (!lately && nextFree(g)) return c.json({ error: "wait", at: nextFree(g) }, 409);
    db.prepare("INSERT INTO bot_accounts (grant_id, login, added_at) VALUES (?, ?, ?) ON CONFLICT (grant_id, login) DO UPDATE SET removed_at = NULL, refused = ''").run(g.id, login, now());
    return c.json({ bots: mine(a), swapDays: SWAP_DAYS });
  });

  // ----- asked by the bot itself (licence.mqh): key=value lines in, "OK|seconds|signature" or "NO|reason" out -----
  app.post("/api/ea/licence", bodyLimit({ maxSize: 4000, onError: (c) => c.text("NO|bad", 413) }), async (c) => {
    if (limited(`licence:${ipOf(c)}`, 120, 60_000)) return c.text("NO|busy", 429);
    const f = Object.fromEntries((await c.req.text()).split(/\r?\n/).map((x) => [x.slice(0, x.indexOf("=")), x.slice(x.indexOf("=") + 1).replace(/\0/g, "").trim().slice(0, 120)]).filter(([k]) => k));
    if (!/^\d{1,9}$/.test(f.bot || "") || !/^\d{4,15}$/.test(f.login || "") || !/^[\w-]{8,64}$/.test(f.nonce || "")) return c.text("NO|bad", 400);
    const bot = botById(f.bot);
    if (!bot) return c.text("NO|bot");
    if (!bot.lock_seen_at) db.prepare("UPDATE bots SET lock_seen_at = ? WHERE id = ?").run(now(), bot.id);
    const rows = db
      .prepare(
        `SELECT g.*, x.login FROM bot_accounts x JOIN bot_grants g ON g.id = x.grant_id JOIN accounts a ON a.id = g.account_id
         WHERE x.login = ? AND x.removed_at IS NULL AND g.bot_id = ? AND a.blocked_at IS NULL`,
      )
      .all(f.login, bot.id);
    const g = rows.find(live);
    const why = !brokerOk(f.server || "", f.company || "") ? "broker" : !rows.length ? "account" : !g ? "ended" : "";
    if (rows.length) {
      const row = g ?? rows[0];
      db.prepare("UPDATE bot_accounts SET seen_at = ?, server = ?, demo = ?, refused = ? WHERE grant_id = ? AND login = ?").run(now(), (f.server || "").slice(0, 80), f.demo === "1" ? 1 : 0, why, row.id, f.login);
    }
    if (why) return c.text(`NO|${why}`);
    const seconds = g.expires_at ? Math.max(60, Math.min(YES_SECONDS, Math.floor((Date.parse(g.expires_at) - Date.now()) / 1000))) : YES_SECONDS;
    return c.text(`OK|${seconds}|${signYes(secretOf(bot), { bot: bot.id, login: f.login, seconds, nonce: f.nonce })}`);
  });
}

function download(c, name, data) {
  const ascii = name.replace(/[^\w .()-]/g, "_");
  return c.body(data, 200, {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
  });
}

// ---------- admin ----------
export function addBotFileAdminRoutes(admin, { audit, clean, onChange }) {
  const view = (bot) => ({
    files: filesOf(bot.id), locked: Boolean(bot.locked), seenAt: bot.lock_seen_at, brokers: brokers(),
    customers: db.prepare("SELECT COUNT(*) AS n FROM bot_grants WHERE bot_id = ? AND revoked_at IS NULL").get(bot.id).n,
  });
  const withBot = (fn) => async (c) => {
    const bot = botById(c.req.param("id"));
    return bot ? fn(c, bot) : c.json({ error: "not found" }, 404);
  };
  admin.get("/bots/:id/files", withBot((c, bot) => c.json(view(bot))));

  // One request per file; a folder is sent file by file, each with its path inside the folder.
  admin.post(
    "/bots/:id/files",
    bodyLimit({ maxSize: MAX_FILE + 64 * 1024, onError: (c) => c.json({ error: "A file can be 20 MB at most." }, 413) }),
    withBot(async (c, bot) => {
      const form = await c.req.formData().catch(() => null);
      const file = form?.get("file");
      const path = cleanPath(form?.get("path") || file?.name);
      if (!(file instanceof File) || !file.size || !path) return c.json({ error: "Choose a file." }, 400);
      if (!TYPES.test(path)) return c.json({ error: `${path}: this kind of file isn't accepted.` }, 400);
      if (file.size > MAX_FILE) return c.json({ error: "A file can be 20 MB at most." }, 413);
      const others = filesOf(bot.id).filter((f) => f.path !== path);
      if (others.length >= MAX_FILES || others.reduce((n, f) => n + f.size, file.size) > MAX_TOTAL) return c.json({ error: "Together the files can be 60 MB and 80 files at most." }, 413);
      const store = `${randomUUID()}.bin`;
      const data = Buffer.from(await file.arrayBuffer());
      mkdirSync(STORE, { recursive: true });
      writeFileSync(join(STORE, store), data);
      // the same path again: a new version of that file
      const old = db.prepare("SELECT store FROM bot_files WHERE bot_id = ? AND path = ?").get(bot.id, path);
      db.prepare(
        `INSERT INTO bot_files (bot_id, path, store, size, deliver, created_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (bot_id, path) DO UPDATE SET store = excluded.store, size = excluded.size, created_at = excluded.created_at`,
      ).run(bot.id, path, store, data.length, SOURCE.test(path) ? 0 : 1, now());
      if (old) rmSync(join(STORE, old.store), { force: true });
      audit(c, "bot.file", `${bot.name}: ${path}`);
      onChange();
      return c.json(view(bot));
    }),
  );
  admin.patch("/bots/:id/files/:file", withBot(async (c, bot) => {
    const b = await c.req.json().catch(() => ({}));
    const f = db.prepare("SELECT * FROM bot_files WHERE id = ? AND bot_id = ?").get(Number(c.req.param("file")), bot.id);
    if (!f) return c.json({ error: "not found" }, 404);
    if (b.deliver && bot.locked && SOURCE.test(f.path)) return c.json({ error: "A locked bot's source code can't go to customers: they could take the lock out." }, 400);
    db.prepare("UPDATE bot_files SET deliver = ? WHERE id = ?").run(b.deliver ? 1 : 0, f.id);
    onChange();
    return c.json(view(bot));
  }));
  admin.delete("/bots/:id/files/:file", withBot((c, bot) => {
    const f = db.prepare("DELETE FROM bot_files WHERE id = ? AND bot_id = ? RETURNING path, store").get(Number(c.req.param("file")), bot.id);
    if (f) {
      rmSync(join(STORE, f.store), { force: true });
      audit(c, "bot.file_delete", `${bot.name}: ${f.path}`);
      onChange();
    }
    return c.json(view(bot));
  }));
  admin.get("/bots/:id/files/:file", withBot((c, bot) => {
    const f = db.prepare("SELECT * FROM bot_files WHERE id = ? AND bot_id = ?").get(Number(c.req.param("file")), bot.id);
    if (!f || !existsSync(join(STORE, f.store))) return c.json({ error: "not found" }, 404);
    return download(c, f.path.split("/").pop(), readFileSync(join(STORE, f.store)));
  }));
  admin.put("/bots/:id/lock", withBot(async (c, bot) => {
    const on = (await c.req.json().catch(() => ({}))).on === true;
    db.prepare("UPDATE bots SET locked = ? WHERE id = ?").run(on ? 1 : 0, bot.id);
    if (on) for (const f of filesOf(bot.id)) if (SOURCE.test(f.path)) db.prepare("UPDATE bot_files SET deliver = 0 WHERE id = ?").run(f.id);
    audit(c, on ? "bot.lock" : "bot.unlock", bot.name);
    onChange();
    return c.json(view(botById(bot.id)));
  }));
  admin.get("/bots/:id/licence-code", withBot((c, bot) => {
    audit(c, "bot.licence_code", bot.name);
    return download(c, "AlgoQuantLicence.mqh", Buffer.from(licenceCode(bot), "utf8"));
  }));

  // ----- which customer has which bot -----
  const grants = (accountId) =>
    db
      .prepare("SELECT g.*, b.name AS bot, b.locked FROM bot_grants g JOIN bots b ON b.id = g.bot_id WHERE g.account_id = ? ORDER BY g.id DESC")
      .all(accountId)
      .map((g) => ({ ...g, active: live(g), accounts: db.prepare("SELECT login, seen_at, server, demo, refused, removed_at FROM bot_accounts WHERE grant_id = ? ORDER BY added_at").all(g.id) }));
  admin.get("/accounts/:id/bots", (c) => c.json(grants(Number(c.req.param("id")))));
  /** { maxAccounts, days } from the form; days empty = no end. */
  const terms = (b) => {
    const max = Number(b.maxAccounts || 1);
    const days = b.days === "" || b.days == null ? null : Number(b.days);
    if (!Number.isInteger(max) || max < 1 || max > 20) return { error: "MetaTrader accounts: a number from 1 to 20." };
    if (days !== null && !(Number.isInteger(days) && days >= 1 && days <= 3650)) return { error: "Days: a whole number, or empty for no end." };
    return { max, expires: days === null ? null : new Date(Date.now() + days * DAY).toISOString() };
  };
  admin.post("/accounts/:id/bots", async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const a = db.prepare("SELECT * FROM accounts WHERE id = ?").get(Number(c.req.param("id")));
    const bot = botById(b.botId);
    if (!a || !bot) return c.json({ error: "Choose a bot." }, 400);
    const t = terms(b);
    if (t.error) return c.json({ error: t.error }, 400);
    if (!packageOf(bot).length) return c.json({ error: "This bot has no files for customers yet. Upload them under Bots first." }, 400);
    db.prepare(
      `INSERT INTO bot_grants (bot_id, account_id, max_accounts, expires_at, note, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (bot_id, account_id) DO UPDATE SET max_accounts = excluded.max_accounts, expires_at = excluded.expires_at, note = excluded.note, revoked_at = NULL`,
    ).run(bot.id, a.id, t.max, t.expires, clean(b.note, 200), now());
    audit(c, "grant.add", `${bot.name} → ${a.email}`);
    if (a.profile_id)
      notifyProfile(a.profile_id, {
        title_en: `${bot.name} is ready for you`, title_ar: `${bot.name} صار جاهز إلك`,
        body_en: "Download it and add your MetaTrader account number from My bots.", body_ar: "نزّله وضيف رقم حسابك على MetaTrader من صفحة بوتاتي.",
        url: "/account", tag: `aq-bot-${bot.id}`,
      });
    return c.json(grants(a.id));
  });
  const grantById = (id) => db.prepare("SELECT g.*, b.name AS bot, a.email FROM bot_grants g JOIN bots b ON b.id = g.bot_id JOIN accounts a ON a.id = g.account_id WHERE g.id = ?").get(Number(id));
  admin.post("/grants/:id/revoke", (c) => {
    const g = grantById(c.req.param("id"));
    if (!g) return c.json({ error: "not found" }, 404);
    db.prepare("UPDATE bot_grants SET revoked_at = ? WHERE id = ?").run(now(), g.id);
    audit(c, "grant.revoke", `${g.bot} → ${g.email}`);
    return c.json(grants(g.account_id));
  });
  // Forgets the MetaTrader numbers, so the customer can add a new one without waiting.
  admin.post("/grants/:id/reset", (c) => {
    const g = grantById(c.req.param("id"));
    if (!g) return c.json({ error: "not found" }, 404);
    db.prepare("DELETE FROM bot_accounts WHERE grant_id = ?").run(g.id);
    audit(c, "grant.reset", `${g.bot} → ${g.email}`);
    return c.json(grants(g.account_id));
  });
}

/** Before a bot is deleted: refuses while customers have it, and gives back a function that removes its files. */
export function beforeBotDelete(id) {
  const n = db.prepare("SELECT COUNT(*) AS n FROM bot_grants WHERE bot_id = ? AND revoked_at IS NULL").get(id).n;
  if (n) return { error: `${n} customer${n === 1 ? " has" : "s have"} this bot. Hide it instead, or take it back from them first.` };
  const stores = db.prepare("SELECT store FROM bot_files WHERE bot_id = ?").all(id);
  return { cleanup: () => stores.forEach((f) => rmSync(join(STORE, f.store), { force: true })) };
}
export { isFree, PROGRAM };
