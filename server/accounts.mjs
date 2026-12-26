// Accounts on the trading site: email and password, terms accepted, and the visitor's desk tied to them, so the
// same favourites and alerts show on every device. Browsing never needs one; getting a bot does (server/botfiles.mjs).
//
// Passwords are kept as scrypt hashes, session and email tokens as SHA-256, so a copied backup opens nobody's account.
import { createHash, randomBytes, randomInt } from "node:crypto";
import { getCookie, setCookie } from "hono/cookie";
import { db } from "./db.mjs";
import { isEmail, mailEnabled, sendAccountEmail } from "./mail.mjs";
import { hashPassword, passwordOk } from "./passwords.mjs";
import { onAccountProfile, profileOf } from "./profile.mjs";
import { TERMS_VERSION } from "./submissions.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  profile_id INTEGER UNIQUE REFERENCES profiles (id) ON DELETE SET NULL,
  lang TEXT NOT NULL DEFAULT 'ar' CHECK (lang IN ('en', 'ar')),
  verified_at TEXT,
  blocked_at TEXT,
  terms_version TEXT NOT NULL,
  terms_at TEXT NOT NULL,
  terms_ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS account_sessions (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS account_sessions_account ON account_sessions (account_id);
CREATE TABLE IF NOT EXISTS account_tokens (
  token_hash TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('verify', 'reset')),
  expires_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS account_tokens_account ON account_tokens (account_id);
`);

const COOKIE = "aq_a";
const DAY = 864e5;
const SESSION_DAYS = 60;
export const MIN_PASSWORD = 10;
const now = () => new Date().toISOString();
const later = (ms) => new Date(Date.now() + ms).toISOString();
const hash = (t) => createHash("sha256").update(t).digest("hex");
const SITE = `https://trading.${(process.env.ROOT_DOMAIN || "algoquant-sy.com").toLowerCase()}`;

const secure = (c) => new URL(c.req.url).protocol === "https:" || (c.req.header("x-forwarded-proto") || "").startsWith("https");
const cookie = (c, name, value, maxAge) => setCookie(c, name, value, { httpOnly: true, sameSite: "Lax", secure: secure(c), path: "/", maxAge });

/** Until the emailed code is typed, the visitor isn't in: the session only lets them type it. Without SMTP there is no code. */
const needsCode = (a) => mailEnabled && !a.verified_at;
/** The signed-in account of this request, or null. */
export function accountOf(c) {
  const a = sessionOf(c);
  return a && !needsCode(a) ? a : null;
}
/** Whoever typed the right password, also while their code is still due. */
function sessionOf(c) {
  const token = getCookie(c, COOKIE);
  if (!token || !/^[\w-]{40,60}$/.test(token)) return null;
  const a = db.prepare("SELECT a.* FROM account_sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.expires_at > ? AND a.blocked_at IS NULL").get(hash(token), now());
  if (!a) return null;
  if (a.seen_at.slice(0, 10) !== now().slice(0, 10)) db.prepare("UPDATE accounts SET seen_at = ? WHERE id = ?").run(now(), a.id);
  return a;
}
export const termsDue = (a) => a.terms_version !== TERMS_VERSION;

function newProfile(lang) {
  // nobody holds this token: the profile is reached through the account only
  return Number(db.prepare("INSERT INTO profiles (token_hash, lang, created_at, seen_at, trial_from) VALUES (?, ?, ?, ?, ?)").run(hash(randomBytes(32).toString("hex")), lang, now(), now(), now()).lastInsertRowid);
}
/** The desk of a signed-in visitor is their account's, on whichever device they are. */
onAccountProfile((c) => {
  const a = accountOf(c);
  if (!a) return null;
  if (a.profile_id) return a.profile_id;
  const id = newProfile(a.lang);
  db.prepare("UPDATE accounts SET profile_id = ? WHERE id = ?").run(id, a.id);
  return id;
});

const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name));
/** What was saved in this browser before signing in moves to the account's desk. */
function moveProfile(from, to) {
  for (const t of ["favorites", "alerts", "profile_inbox", "push_subs", "idea_votes", "mt5_links"])
    if (tables.has(t) || db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t)) db.prepare(`UPDATE OR IGNORE ${t} SET profile_id = ? WHERE profile_id = ?`).run(to, from);
  const old = db.prepare("SELECT unlocked_at FROM profiles WHERE id = ?").get(from);
  // an access code used in this browser stays used
  if (old?.unlocked_at) db.prepare("UPDATE profiles SET unlocked_at = COALESCE(unlocked_at, ?) WHERE id = ?").run(old.unlocked_at, to);
  db.prepare("UPDATE access_codes SET used_by = ? WHERE used_by = ?").run(to, from);
  db.prepare("DELETE FROM profiles WHERE id = ?").run(from);
}

/** The account's desk: the one this browser already has (with its free days), or a new one. */
function giveDesk(a, here) {
  if (a.profile_id) {
    if (here && here.id !== a.profile_id) moveProfile(here.id, a.profile_id);
    return;
  }
  const own = here && !db.prepare("SELECT 1 FROM accounts WHERE profile_id = ?").get(here.id);
  const id = own ? here.id : newProfile(a.lang);
  // the old browser cookie must not open the account's desk any more
  if (own) db.prepare("UPDATE profiles SET token_hash = ? WHERE id = ?").run(hash(randomBytes(32).toString("hex")), id);
  db.prepare("UPDATE accounts SET profile_id = ? WHERE id = ?").run(id, a.id);
}
function startSession(c, a) {
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM account_sessions WHERE expires_at < ?").run(now());
  db.prepare("INSERT INTO account_sessions (token_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(hash(token), a.id, now(), later(SESSION_DAYS * DAY));
  cookie(c, COOKIE, token, SESSION_DAYS * 24 * 3600);
}
/** Lets the visitor in: this browser's desk joins the account's. `here` is that desk, read before signing in. */
function enter(c, a, here) {
  giveDesk(a, here);
  cookie(c, "aq_p", "", 0);
}
const endSessions = (id) => db.prepare("DELETE FROM account_sessions WHERE account_id = ?").run(id);

function newToken(accountId, kind, ms) {
  const token = randomBytes(32).toString("base64url");
  db.prepare("DELETE FROM account_tokens WHERE (account_id = ? AND kind = ?) OR expires_at < ?").run(accountId, kind, now());
  db.prepare("INSERT INTO account_tokens (token_hash, account_id, kind, expires_at) VALUES (?, ?, ?, ?)").run(hash(token), accountId, kind, later(ms));
  return token;
}
function takeToken(token, kind) {
  if (!/^[\w-]{40,60}$/.test(String(token || ""))) return null;
  return db.prepare("DELETE FROM account_tokens WHERE token_hash = ? AND kind = ? AND expires_at > ? RETURNING account_id").get(hash(token), kind, now())?.account_id ?? null;
}
// the token is after the #, so it never reaches a server log or an analytics event
const resetLink = (id) => `${SITE}/account/reset#${newToken(id, "reset", 3600_000)}`;
/** A 6-digit code, tied to the account so the same digits mean nothing for anyone else. */
const codeHash = (id, code) => hash(`verify:${id}:${code}`);
const CODE_MINUTES = 15;
function sendVerify(a) {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  db.prepare("DELETE FROM account_tokens WHERE (account_id = ? AND kind = 'verify') OR expires_at < ?").run(a.id, now());
  db.prepare("INSERT INTO account_tokens (token_hash, account_id, kind, expires_at) VALUES (?, ?, 'verify', ?)").run(codeHash(a.id, code), a.id, later(CODE_MINUTES * 60_000));
  sendAccountEmail({
    to: a.email, name: a.name, lang: a.lang,
    subject: a.lang === "ar" ? `${code} رمز تأكيد إيميلك على AlgoQuant` : `${code} is your AlgoQuant code`,
    body: a.lang === "ar" ? `أهلاً ${a.name}،\n\nاكتب هالرمز بالموقع لتأكّد إيميلك. بيضل شغّال ${CODE_MINUTES} دقيقة:\n\n${code}\n\nما تعطيه لحدا، فريقنا ما بيطلبه منك.\nإذا مو إنت اللي عملت الحساب، تجاهل هالرسالة.` : `Hi ${a.name},\n\nType this code on the site to confirm your email. It works for ${CODE_MINUTES} minutes:\n\n${code}\n\nDon't share it: our team never asks for it.\nIf you didn't make this account, ignore this message.`,
  });
}

const view = (a) => (a && needsCode(a) ? { signedIn: false, pending: true, email: a.email, mail: true } : a ? { signedIn: true, email: a.email, name: a.name, verified: Boolean(a.verified_at), termsDue: termsDue(a), mail: mailEnabled, since: a.created_at } : { signedIn: false, mail: mailEnabled });
const byId = (id) => db.prepare("SELECT * FROM accounts WHERE id = ?").get(id);

export function addAccountRoutes(app, { limited, ipOf, clean }) {
  const slow = (c, name, n, ms = 15 * 60_000) => limited(`acc-${name}:${ipOf(c)}`, n, ms);
  // only our own pages can send application/json with the visitor's cookie, so another site can't post for them
  app.use("/api/account/*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    if (!["GET", "HEAD"].includes(c.req.method) && !(c.req.header("content-type") || "").startsWith("application/json")) return c.json({ error: "bad_request" }, 415);
    if (limited(`acc:${ipOf(c)}`, 120, 60_000)) return c.json({ error: "slow_down" }, 429);
    await next();
  });
  // one address gets a few codes an hour at most, whoever asks for them
  const sendCode = (a) => !limited(`acc-code-to:${a.email}`, 6, 60 * 60_000) && (sendVerify(a), true);
  const body = async (c) => (await c.req.json().catch(() => null)) || {};
  const badPassword = (pw) => typeof pw !== "string" || pw.length < MIN_PASSWORD || pw.length > 200;

  app.get("/api/account/me", (c) => c.json(view(sessionOf(c))));

  app.post("/api/account/signup", async (c) => {
    if (slow(c, "signup", 8, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const b = await body(c);
    const name = clean(b.name, 80);
    const email = clean(b.email, 254).toLowerCase();
    const lang = b.lang === "en" ? "en" : "ar";
    if (!name) return c.json({ error: "name" }, 400);
    if (!isEmail(email)) return c.json({ error: "email" }, 400);
    if (badPassword(b.password)) return c.json({ error: "password" }, 400);
    if (b.terms !== TERMS_VERSION) return c.json({ error: "terms" }, 400);
    const pw = await hashPassword(b.password);
    // An address nobody confirmed is still free: signing up again starts over, so a stranger can't hold someone's email.
    const old = db.prepare("SELECT * FROM accounts WHERE email = ?").get(email);
    if (old && (old.blocked_at || !needsCode(old))) return c.json({ error: "taken" }, 409);
    const here = accountOf(c) ? null : profileOf(c);
    const r = db
      .prepare(
        `INSERT INTO accounts (email, name, password_hash, lang, terms_version, terms_at, terms_ip, created_at, seen_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (email) DO UPDATE SET name = excluded.name, password_hash = excluded.password_hash, lang = excluded.lang,
           terms_version = excluded.terms_version, terms_at = excluded.terms_at, terms_ip = excluded.terms_ip
         WHERE verified_at IS NULL AND ?`,
      )
      .run(email, name, pw, lang, TERMS_VERSION, now(), ipOf(c), now(), now(), old ? 1 : 0);
    if (!r.changes) return c.json({ error: "taken" }, 409);
    const a = db.prepare("SELECT * FROM accounts WHERE email = ?").get(email);
    endSessions(a.id);
    startSession(c, a);
    if (needsCode(a)) sendCode(a);
    else enter(c, a, here);
    return c.json(view(byId(a.id)));
  });

  app.post("/api/account/login", async (c) => {
    const b = await body(c);
    const email = clean(b.email, 254).toLowerCase();
    if (slow(c, "login", 20) || limited(`acc-login-for:${email}`, 10, 15 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const a = db.prepare("SELECT * FROM accounts WHERE email = ?").get(email);
    if (!(await passwordOk(b.password, a?.password_hash))) return c.json({ error: "wrong" }, 401);
    if (a.blocked_at) return c.json({ error: "blocked" }, 403);
    const here = accountOf(c) ? null : profileOf(c);
    db.transaction(() => {
      startSession(c, a);
      if (!needsCode(a)) enter(c, a, here);
    })();
    if (needsCode(a)) sendCode(a);
    return c.json(view(a));
  });

  app.post("/api/account/logout", async (c) => {
    const b = await body(c);
    const a = accountOf(c);
    // this browser stops getting the account's alerts
    if (a && b.endpoint) db.prepare("UPDATE push_subs SET profile_id = NULL WHERE endpoint = ? AND profile_id = ?").run(String(b.endpoint).slice(0, 1000), a.profile_id);
    db.prepare("DELETE FROM account_sessions WHERE token_hash = ?").run(hash(getCookie(c, COOKIE) || ""));
    cookie(c, COOKIE, "", 0);
    return c.json(view(null));
  });

  // The terms changed since they were accepted: read and accept the new ones.
  app.post("/api/account/terms", async (c) => {
    const a = accountOf(c);
    if (!a) return c.json({ error: "sign_in" }, 401);
    if ((await body(c)).terms !== TERMS_VERSION) return c.json({ error: "terms" }, 400);
    db.prepare("UPDATE accounts SET terms_version = ?, terms_at = ?, terms_ip = ? WHERE id = ?").run(TERMS_VERSION, now(), ipOf(c), a.id);
    return c.json(view(byId(a.id)));
  });

  app.post("/api/account/password", async (c) => {
    const a = accountOf(c);
    if (!a) return c.json({ error: "sign_in" }, 401);
    if (slow(c, "password", 8)) return c.json({ error: "slow_down" }, 429);
    const b = await body(c);
    if (!(await passwordOk(b.current, a.password_hash))) return c.json({ error: "wrong" }, 400);
    if (badPassword(b.next)) return c.json({ error: "password" }, 400);
    db.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?").run(await hashPassword(b.next), a.id);
    endSessions(a.id);
    startSession(c, a);
    return c.json(view(byId(a.id)));
  });

  // The answer is the same whether the email has an account or not.
  app.post("/api/account/forgot", async (c) => {
    if (slow(c, "forgot", 5, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const email = clean((await body(c)).email, 254).toLowerCase();
    if (!mailEnabled) return c.json({ error: "no_mail" }, 503);
    const a = isEmail(email) && db.prepare("SELECT * FROM accounts WHERE email = ? AND blocked_at IS NULL").get(email);
    if (a && !limited(`acc-forgot-for:${email}`, 3, 60 * 60_000)) {
      const link = resetLink(a.id);
      sendAccountEmail({
        to: a.email, name: a.name, lang: a.lang,
        subject: a.lang === "ar" ? "كلمة سر جديدة لحسابك على AlgoQuant" : "A new password for your AlgoQuant account",
        body: a.lang === "ar" ? `أهلاً ${a.name}،\n\nاضغط الرابط لتختار كلمة سر جديدة. بيضل شغّال ساعة:\n${link}\n\nإذا مو إنت اللي طلبت، تجاهل هالرسالة، وكلمة السر بتضل متل ما هي.` : `Hi ${a.name},\n\nOpen this link to choose a new password. It works for one hour:\n${link}\n\nIf you didn't ask for this, ignore this message and your password stays the same.`,
      });
    }
    return c.json({ ok: true });
  });
  app.post("/api/account/reset", async (c) => {
    if (slow(c, "reset", 10)) return c.json({ error: "slow_down" }, 429);
    const b = await body(c);
    if (badPassword(b.password)) return c.json({ error: "password" }, 400);
    const pw = await hashPassword(b.password);
    const id = takeToken(b.token, "reset");
    if (!id) return c.json({ error: "link" }, 400);
    // whoever has the reset email owns the address, and every older session ends
    db.prepare("UPDATE accounts SET password_hash = ?, verified_at = COALESCE(verified_at, ?) WHERE id = ?").run(pw, now(), id);
    endSessions(id);
    return c.json({ ok: true });
  });

  app.post("/api/account/verify", async (c) => {
    const a = sessionOf(c);
    if (!a) return c.json({ error: "sign_in" }, 401);
    if (a.verified_at) return c.json(view(a));
    // a million codes and 8 tries in 15 minutes for one account, from any number of addresses
    if (limited(`acc-code:${a.id}`, 8, 15 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const code = String((await body(c)).code || "").replace(/\D/g, "");
    const ok = code.length === 6 && db.prepare("DELETE FROM account_tokens WHERE token_hash = ? AND account_id = ? AND kind = 'verify' AND expires_at > ?").run(codeHash(a.id, code), a.id, now()).changes;
    if (!ok) return c.json({ error: "code" }, 400);
    const here = accountOf(c) ? null : profileOf(c);
    db.transaction(() => {
      db.prepare("UPDATE accounts SET verified_at = ? WHERE id = ?").run(now(), a.id);
      enter(c, a, here);
    })();
    return c.json(view(byId(a.id)));
  });
  app.post("/api/account/resend", (c) => {
    const a = sessionOf(c);
    if (!a) return c.json({ error: "sign_in" }, 401);
    if (!mailEnabled) return c.json({ error: "no_mail" }, 503);
    if (a.verified_at) return c.json(view(a));
    if (limited(`acc-resend:${a.id}`, 1, 45_000) || slow(c, "resend", 6, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    if (!sendCode(a)) return c.json({ error: "slow_down" }, 429);
    return c.json({ ok: true });
  });

  // Deletes the account, its desk and its bots. Asks for the password, so an open laptop isn't enough.
  app.post("/api/account/delete", async (c) => {
    const a = accountOf(c);
    if (!a) return c.json({ error: "sign_in" }, 401);
    if (slow(c, "password", 8)) return c.json({ error: "slow_down" }, 429);
    if (!(await passwordOk((await body(c)).password, a.password_hash))) return c.json({ error: "wrong" }, 400);
    db.transaction(() => {
      db.prepare("DELETE FROM accounts WHERE id = ?").run(a.id);
      if (a.profile_id) db.prepare("DELETE FROM profiles WHERE id = ?").run(a.profile_id);
    })();
    cookie(c, COOKIE, "", 0);
    return c.json(view(null));
  });
}

export function addAccountAdminRoutes(admin, { audit, clean }) {
  const PAGE = 50;
  admin.get("/accounts", (c) => {
    const q = clean(c.req.query("q"), 100);
    const page = Math.max(1, Math.floor(Number(c.req.query("page")) || 1));
    const like = `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    const where = "WHERE email LIKE ? ESCAPE '\\' OR name LIKE ? ESCAPE '\\'";
    const total = db.prepare(`SELECT COUNT(*) AS n FROM accounts ${where}`).get(like, like).n;
    const items = db
      .prepare(`SELECT id, email, name, verified_at, blocked_at, terms_version, terms_at, created_at, seen_at FROM accounts ${where} ORDER BY id DESC LIMIT ? OFFSET ?`)
      .all(like, like, PAGE, (page - 1) * PAGE);
    return c.json({ items, total, page, pages: Math.max(1, Math.ceil(total / PAGE)), mail: mailEnabled });
  });
  admin.post("/accounts/:id/block", async (c) => {
    const id = Number(c.req.param("id"));
    const a = byId(id);
    if (!a) return c.json({ error: "not found" }, 404);
    const on = (await c.req.json().catch(() => ({}))).on === true;
    db.prepare("UPDATE accounts SET blocked_at = ? WHERE id = ?").run(on ? now() : null, id);
    if (on) endSessions(id);
    audit(c, on ? "account.block" : "account.unblock", a.email);
    return c.json({ ok: true });
  });
  // For a customer who can't get the email: the team hands them the link over WhatsApp.
  admin.post("/accounts/:id/reset-link", (c) => {
    const a = byId(Number(c.req.param("id")));
    if (!a) return c.json({ error: "not found" }, 404);
    audit(c, "account.reset_link", a.email);
    return c.json({ link: resetLink(a.id) });
  });
}
