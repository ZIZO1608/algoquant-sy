// Bots from outside the team: anyone can suggest an idea (and vote on others'), and developers can offer a bot they built.
//
// A developer gets a private page (/submit/t/<token>) that follows their bot all the way: the conversation with the team,
// our test results, the share we offer, the agreement they sign, and every sale with what they earned from it.
// The token is the only key to that page, so it is never logged, and analytics see /submit/t without it.
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { bodyLimit } from "hono/body-limit";
import { db, getSettings } from "./db.mjs";
import { buildAgreement } from "./agreement.mjs";
import { isEmail, mailEnabled, sendCustomEmail, teamAddress } from "./mail.mjs";
import { checkAssertion, newChallenge } from "./passkey.mjs";
import { profileOf } from "./profile.mjs";
import { notifyAdmin } from "./push.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('idea', 'bot')),
  token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  platform TEXT NOT NULL DEFAULT '',
  market TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  risk_notes TEXT NOT NULL DEFAULT '',
  price TEXT NOT NULL DEFAULT '',
  wants_share INTEGER,
  test_url TEXT NOT NULL DEFAULT '',
  file_name TEXT NOT NULL DEFAULT '',
  tests TEXT NOT NULL DEFAULT '{}',
  offer_share INTEGER CHECK (offer_share BETWEEN 1 AND 99),
  lang TEXT NOT NULL DEFAULT 'ar',
  terms_version TEXT NOT NULL,
  terms_ip TEXT NOT NULL DEFAULT '',
  bot_id INTEGER REFERENCES bots (id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS submissions_kind ON submissions (kind, status, id);
CREATE TABLE IF NOT EXISTS submission_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id INTEGER NOT NULL REFERENCES submissions (id) ON DELETE CASCADE,
  who TEXT NOT NULL CHECK (who IN ('dev', 'team', 'system')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS submission_messages_sub ON submission_messages (submission_id, id);
CREATE TABLE IF NOT EXISTS idea_votes (
  submission_id INTEGER NOT NULL REFERENCES submissions (id) ON DELETE CASCADE,
  profile_id INTEGER NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  PRIMARY KEY (submission_id, profile_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idea_votes_profile ON idea_votes (profile_id);
-- signed agreements are kept even when the submission is deleted
CREATE TABLE IF NOT EXISTS agreements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id INTEGER REFERENCES submissions (id) ON DELETE SET NULL,
  version TEXT NOT NULL,
  lang TEXT NOT NULL,
  text TEXT NOT NULL,
  hash TEXT NOT NULL,
  share INTEGER NOT NULL,
  signer_name TEXT NOT NULL,
  signature TEXT NOT NULL,
  email_verified TEXT NOT NULL DEFAULT '',
  passkey TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  signed_at TEXT NOT NULL,
  team_name TEXT NOT NULL DEFAULT '',
  team_signed_at TEXT
);
CREATE INDEX IF NOT EXISTS agreements_submission ON agreements (submission_id);
CREATE TABLE IF NOT EXISTS bot_sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id INTEGER NOT NULL REFERENCES submissions (id) ON DELETE RESTRICT,
  net_cents INTEGER NOT NULL CHECK (net_cents > 0),
  dev_cents INTEGER NOT NULL CHECK (dev_cents >= 0),
  note TEXT NOT NULL DEFAULT '',
  sold_on TEXT NOT NULL,
  paid_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS bot_sales_sub ON bot_sales (submission_id, id);
`);
const addColumn = (t, n, ddl) => db.prepare(`PRAGMA table_info(${t})`).all().some((c) => c.name === n) || db.exec(`ALTER TABLE ${t} ADD COLUMN ${ddl}`);
addColumn("bots", "developer", "developer TEXT NOT NULL DEFAULT ''");
addColumn("bots", "price", "price TEXT NOT NULL DEFAULT ''");

export const STATUSES = {
  idea: ["new", "planned", "building", "live", "rejected"],
  bot: ["new", "reviewing", "testing", "offer", "signed", "live", "rejected"],
};
/** Bump with the date in src/content/legal.ts when the public terms change. */
export const TERMS_VERSION = "2026-12-25";

const UPLOADS = join(process.env.DATA_DIR || "./data", "uploads");
const FILE_TYPES = /\.(ex4|ex5|mq4|mq5|zip|set|pdf)$/i;
const MAX_FILE = 8 * 1024 * 1024;
const now = () => new Date().toISOString();
const byToken = (t) => (/^[\w-]{32}$/.test(t || "") ? db.prepare("SELECT * FROM submissions WHERE token = ? AND kind = 'bot'").get(t) : null);
const byId = (id) => db.prepare("SELECT * FROM submissions WHERE id = ?").get(Number(id));
const say = (id, who, body) => db.prepare("INSERT INTO submission_messages (submission_id, who, body, created_at) VALUES (?, ?, ?, ?)").run(id, who, body, now());
const setStatus = (id, status) => db.prepare("UPDATE submissions SET status = ?, updated_at = ? WHERE id = ?").run(status, now(), id);
const agreementOf = (id) => db.prepare("SELECT * FROM agreements WHERE submission_id = ? ORDER BY id DESC LIMIT 1").get(id);
const messagesOf = (id) => db.prepare("SELECT id, who, body, created_at FROM submission_messages WHERE submission_id = ? ORDER BY id").all(id);
const salesOf = (id) => db.prepare("SELECT id, net_cents, dev_cents, note, sold_on, paid_at FROM bot_sales WHERE submission_id = ? ORDER BY id DESC").all(id);

/** The agreement as it would be signed right now. Null until the team has made an offer and the legal details are set. */
function draftOf(s, lang) {
  const set = getSettings();
  if (!s.offer_share || !set.legal_entity || !set.legal_law) return null;
  return buildAgreement(lang, {
    entity: set.legal_entity, law: set.legal_law, developer: s.name, contact: s.email || s.phone, bot: s.title,
    platform: s.platform === "MQL4" ? "MetaTrader 4" : "MetaTrader 5", share: s.offer_share, price: s.price,
  });
}

/** Emails the developer their private link with a short note. Does nothing when email is off or they gave none. */
function mailDev(s, subject, text) {
  if (!mailEnabled || !isEmail(s.email)) return;
  const root = process.env.ROOT_DOMAIN || "algoquant-sy.com";
  const ar = s.lang !== "en";
  sendCustomEmail({ site: "trading",
    recipients: [{ email: s.email, name: s.name }], subject: ar ? subject.ar : subject.en, lang: ar ? "ar" : "en", template: "",
    body: `${ar ? text.ar : text.en}\n\n${ar ? "صفحتك الخاصة (لا تشارك الرابط مع حدا):" : "Your private page (don't share this link):"}\nhttps://trading.${root}/submit/t/${s.token}${ar ? "?lang=ar" : ""}`,
  });
}

const site = () => `https://trading.${process.env.ROOT_DOMAIN || "algoquant-sy.com"}`;
const usd = (c) => `$${(c / 100).toFixed(2)}`;
/** The signed agreement as a page the developer can keep or print. */
const copyLink = (s) => `${site()}/api/submissions/${s.token}/agreement`;

/** A short email to the team inbox, in English, with a link to the submission in the admin. */
function mailTeam(subject, text, id) {
  const to = teamAddress();
  if (!mailEnabled || !isEmail(to)) return;
  sendCustomEmail({ site: "trading", recipients: [{ email: to, name: "" }], subject, lang: "en", template: "", body: `${text}\n\n${site()}/admin?tab=submissions&sub=${id}` });
}

// emailed codes: submission id -> { code, hash, email, tries, exp }
const codes = new Map();

function portalView(s, lang) {
  const a = agreementOf(s.id);
  const draft = s.status === "offer" ? draftOf(s, lang) : null;
  return {
    id: s.id, name: s.name, title: s.title, platform: s.platform, market: s.market, price: s.price, status: s.status, email: s.email, fileName: s.file_name, createdAt: s.created_at,
    tests: JSON.parse(s.tests), share: s.offer_share, messages: messagesOf(s.id), sales: salesOf(s.id),
    agreement: draft && { version: draft.version, lang: draft.lang, title: draft.title, sections: draft.sections, hash: draft.hash },
    needsCode: mailEnabled && isEmail(s.email),
    signed: a ? { at: a.signed_at, name: a.signer_name, hash: a.hash, emailVerified: Boolean(a.email_verified), passkey: Boolean(a.passkey), teamName: a.team_name, teamAt: a.team_signed_at } : null,
  };
}

const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** The signed agreement as one printable page: the text, both signatures and the signing record. */
function signedHtml(a) {
  const ar = a.lang === "ar";
  const t = (en, arText) => (ar ? arText : en);
  const lines = a.text.split("\n");
  const body = lines.slice(1).map((l) => (l === "" ? "" : /^\d+\. /.test(l) ? `<h2>${esc(l)}</h2>` : `<p>${esc(l)}</p>`)).join("\n");
  const row = (k, v) => (v ? `<tr><th>${k}</th><td dir="auto">${esc(v)}</td></tr>` : "");
  return `<!DOCTYPE html><html lang="${a.lang}" dir="${ar ? "rtl" : "ltr"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(lines[0])}</title><style>
body{font:15px/1.8 "IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif;color:#0d1a31;background:#fff;max-width:760px;margin:0 auto;padding:40px 24px}
h1{font-size:24px;line-height:1.4;margin:16px 0 24px}h2{font-size:16px;margin:22px 0 4px;break-after:avoid}p{margin:0 0 6px}
.box{border:1px solid #c9d7ea;border-radius:10px;padding:18px;margin-top:28px;break-inside:avoid}img.sig{max-height:110px;max-width:100%;background:#fff}
table{width:100%;border-collapse:collapse;font-size:13px}th{text-align:start;font-weight:600;padding:5px 0;width:34%;vertical-align:top}td{padding:5px 0;word-break:break-all}
@media print{body{padding:0}}</style></head><body>
<img src="/brand/algoquant-icon-192.png" width="44" height="44" alt="AlgoQuant"><h1>${esc(lines[0])}</h1>${body}
<div class="box"><h2 style="margin-top:0">${t("Signatures", "التواقيع")}</h2><img class="sig" src="${esc(a.signature)}" alt="${esc(a.signer_name)}"><table>
${row(t("Developer", "المطوّر"), a.signer_name)}${row(t("Signed at (UTC)", "وقت التوقيع (UTC)"), a.signed_at)}
${row(t("AlgoQuant, signed by", "عن AlgoQuant"), a.team_name)}${row(t("Signed at (UTC)", "وقت التوقيع (UTC)"), a.team_signed_at)}
${row(t("Email confirmed", "البريد المؤكَّد"), a.email_verified)}${row(t("Device confirmation", "تأكيد الجهاز"), a.passkey ? t("Passed (Face ID, fingerprint or device PIN)", "تم (Face ID أو البصمة أو رمز الجهاز)") : "")}
${row(t("IP address", "عنوان IP"), a.ip)}${row(t("Browser", "المتصفح"), a.user_agent)}${row(t("Text fingerprint (SHA-256)", "بصمة النص (SHA-256)"), a.hash)}</table></div></body></html>`;
}
const sendSigned = (c, a) => {
  c.header("Cache-Control", "no-store");
  c.header("Content-Security-Policy", "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "no-referrer");
  return c.html(signedHtml(a));
};

export function addSubmissionRoutes(app, { limited, ipOf, clean }) {
  const json = (c) => c.req.json().catch(() => ({}));
  const httpsUrl = (v) => {
    try {
      return new URL(v).protocol === "https:" ? v : "";
    } catch {
      return "";
    }
  };
  const off = (c) => getSettings().feature_submissions === "0" && c.json({ error: "This section is closed right now." }, 403);
  const langQ = (c) => (c.req.query("lang") === "en" ? "en" : "ar");

  // ----- ideas -----
  app.get("/api/ideas", (c) => {
    c.header("Cache-Control", "no-store");
    const me = profileOf(c)?.id ?? 0;
    return c.json({
      ideas: db
        .prepare(
          `SELECT s.id, s.title, s.description, s.market, s.status, s.created_at, COUNT(v.profile_id) AS votes, COALESCE(MAX(v.profile_id = ?), 0) AS mine
           FROM submissions s LEFT JOIN idea_votes v ON v.submission_id = s.id WHERE s.kind = 'idea' AND s.status IN ('planned', 'building', 'live')
           GROUP BY s.id ORDER BY s.status = 'live', votes DESC, s.id DESC LIMIT 60`,
        )
        .all(me),
    });
  });
  app.post("/api/ideas/:id/vote", async (c) => {
    if (limited(`vote:${ipOf(c)}`, 40, 60 * 60_000)) return c.json({ error: "slow down" }, 429);
    const b = await json(c);
    const idea = db.prepare("SELECT id FROM submissions WHERE id = ? AND kind = 'idea' AND status IN ('planned', 'building')").get(Number(c.req.param("id")));
    if (!idea) return c.json({ error: "not found" }, 404);
    const p = profileOf(c, { create: true });
    if (b.on === true) db.prepare("INSERT OR IGNORE INTO idea_votes (submission_id, profile_id) VALUES (?, ?)").run(idea.id, p.id);
    else db.prepare("DELETE FROM idea_votes WHERE submission_id = ? AND profile_id = ?").run(idea.id, p.id);
    return c.json({ votes: db.prepare("SELECT COUNT(*) AS n FROM idea_votes WHERE submission_id = ?").get(idea.id).n });
  });

  // ----- new idea or bot (multipart, because a bot can carry its file) -----
  app.post("/api/submissions", bodyLimit({ maxSize: MAX_FILE + 256 * 1024, onError: (c) => c.json({ error: "too_big" }, 413) }), async (c) => {
    const closed = off(c);
    if (closed) return closed;
    if (limited(`submit:${ipOf(c)}`, 6, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const f = await c.req.formData().catch(() => null);
    if (!f) return c.json({ error: "bad_request" }, 400);
    const v = (k, max) => clean(f.get(k), max);
    const kind = v("kind", 8) === "bot" ? "bot" : "idea";
    const s = {
      kind, token: randomBytes(24).toString("base64url"), name: v("name", 120), email: v("email", 160), phone: v("phone", 40), title: v("title", 120),
      platform: v("platform", 8) === "MQL4" ? "MQL4" : "MQL5", market: v("market", 80), description: v("description", 4000), risk_notes: v("risk_notes", 1500), price: v("price", 60),
      wants_share: /^\d{1,2}$/.test(v("wants_share", 3)) ? Number(v("wants_share", 3)) : null, test_url: httpsUrl(v("test_url", 500)), lang: v("lang", 2) === "en" ? "en" : "ar",
      terms_version: TERMS_VERSION, terms_ip: ipOf(c), created_at: now(), file_name: "",
    };
    if (!s.name || !s.title || s.description.length < 10) return c.json({ error: "missing" }, 400);
    if (s.email && !isEmail(s.email)) return c.json({ error: "email" }, 400);
    if (kind === "bot" && !s.email && s.phone.replace(/\D/g, "").length < 8) return c.json({ error: "contact" }, 400);
    if (f.get("terms") !== "yes") return c.json({ error: "terms" }, 400);
    const file = f.get("file");
    const hasFile = kind === "bot" && file && typeof file === "object" && file.size > 0;
    if (hasFile) {
      if (file.size > MAX_FILE) return c.json({ error: "too_big" }, 413);
      if (!FILE_TYPES.test(file.name)) return c.json({ error: "file_type" }, 400);
      s.file_name = file.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(-100);
    }
    const id = Number(
      db.prepare(
        `INSERT INTO submissions (kind, token, status, name, email, phone, title, platform, market, description, risk_notes, price, wants_share, test_url, file_name, lang, terms_version, terms_ip, created_at, updated_at)
         VALUES (@kind, @token, 'new', @name, @email, @phone, @title, @platform, @market, @description, @risk_notes, @price, @wants_share, @test_url, @file_name, @lang, @terms_version, @terms_ip, @created_at, @created_at)`,
      ).run(s).lastInsertRowid,
    );
    if (hasFile) {
      // stored under its number only; the original name is just a label for the download
      mkdirSync(UPLOADS, { recursive: true });
      writeFileSync(join(UPLOADS, `${id}.bin`), Buffer.from(await file.arrayBuffer()));
    }
    notifyAdmin({
      type: "submission", site: "trading",
      title: kind === "bot" ? `New bot from a developer: ${s.title}` : `New bot idea: ${s.title}`,
      body: [s.name, s.market, kind === "bot" && s.wants_share != null && `wants ${s.wants_share}%`].filter(Boolean).join(" · "),
      link: `/admin?tab=submissions&sub=${id}`,
    });
    if (kind === "bot")
      mailDev({ ...s, id }, { en: `We received ${s.title}`, ar: `وصلنا ${s.title}` }, { en: "Thank you. Our team will review your bot, test it and answer you on your private page.", ar: "شكراً إلك. فريقنا رح يراجع البوت ويختبره ويرد عليك بصفحتك الخاصة." });
    else if (mailEnabled && isEmail(s.email)) {
      const ar = s.lang !== "en";
      sendCustomEmail({ site: "trading",
        recipients: [{ email: s.email, name: s.name }], lang: ar ? "ar" : "en", template: "",
        subject: ar ? `وصلتنا فكرتك: ${s.title}` : `We got your idea: ${s.title}`,
        body: ar
          ? `شكراً إلك. منقرا كل فكرة، ولما نوافق عليها بتنزل بقائمة الأفكار وبيقدر الناس يصوّتوا عليها.\n\n${site()}/submit?lang=ar`
          : `Thank you. We read every idea. Once we approve it, it appears in the ideas list and people can vote for it.\n\n${site()}/submit`,
      });
    }
    mailTeam(
      kind === "bot" ? `New bot from a developer: ${s.title}` : `New bot idea: ${s.title}`,
      [`From: ${s.name}`, s.email && `Email: ${s.email}`, s.phone && `Phone: ${s.phone}`, s.market && `Market: ${s.market}`, kind === "bot" && s.wants_share != null && `Wants ${s.wants_share}% of each sale`, "", s.description.slice(0, 600)]
        .filter((x) => typeof x === "string")
        .join("\n"),
      id,
    );
    return c.json({ ok: true, token: kind === "bot" ? s.token : null });
  });

  // ----- the developer's private page -----
  app.use("/api/submissions/:token/*", async (c, next) => {
    if (limited(`portal:${ipOf(c)}`, 120, 60_000)) return c.json({ error: "slow_down" }, 429);
    c.header("Cache-Control", "no-store");
    await next();
  });
  app.get("/api/submissions/:token", (c) => {
    if (limited(`portal:${ipOf(c)}`, 120, 60_000)) return c.json({ error: "slow_down" }, 429);
    c.header("Cache-Control", "no-store");
    const s = byToken(c.req.param("token"));
    return s ? c.json(portalView(s, langQ(c))) : c.json({ error: "not found" }, 404);
  });
  app.post("/api/submissions/:token/messages", async (c) => {
    const s = byToken(c.req.param("token"));
    if (!s) return c.json({ error: "not found" }, 404);
    if (limited(`portal-msg:${s.id}`, 20, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const text = clean((await json(c)).text, 3000);
    if (!text) return c.json({ error: "missing" }, 400);
    say(s.id, "dev", text);
    notifyAdmin({ type: "submission", site: "trading", title: `${s.name} wrote about ${s.title}`, body: text.slice(0, 140), link: `/admin?tab=submissions&sub=${s.id}` });
    mailTeam(`${s.name} wrote about ${s.title}`, text, s.id);
    return c.json(portalView(s, langQ(c)));
  });

  // ----- signing -----
  app.post("/api/submissions/:token/code", async (c) => {
    const s = byToken(c.req.param("token"));
    const draft = s?.status === "offer" ? draftOf(s, langQ(c)) : null;
    if (!draft) return c.json({ error: "not_ready" }, 400);
    if (!mailEnabled || !isEmail(s.email)) return c.json({ error: "no_email" }, 400);
    if (limited(`sign-code:${s.id}`, 4, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const code = String(randomInt(0, 1e6)).padStart(6, "0");
    codes.set(s.id, { code, email: s.email, tries: 0, exp: Date.now() + 15 * 60_000 });
    const ar = draft.lang === "ar";
    sendCustomEmail({ site: "trading",
      recipients: [{ email: s.email, name: s.name }], lang: draft.lang, template: "",
      subject: ar ? `رمز التوقيع: ${code}` : `Your signing code: ${code}`,
      body: ar ? `رمز توقيع اتفاقية ${s.title}: ${code}\n\nصالح 15 دقيقة. إذا ما طلبته، تجاهل هالرسالة.` : `Code to sign the agreement for ${s.title}: ${code}\n\nIt works for 15 minutes. If you didn't ask for it, ignore this email.`,
    });
    return c.json({ ok: true });
  });
  app.post("/api/submissions/:token/passkey", (c) => {
    const s = byToken(c.req.param("token"));
    const draft = s?.status === "offer" ? draftOf(s, langQ(c)) : null;
    return draft ? c.json({ challenge: newChallenge(s.id, draft.hash) }) : c.json({ error: "not_ready" }, 400);
  });
  app.post("/api/submissions/:token/sign", bodyLimit({ maxSize: 400 * 1024, onError: (c) => c.json({ error: "too_big" }, 413) }), async (c) => {
    const s = byToken(c.req.param("token"));
    const draft = s?.status === "offer" ? draftOf(s, langQ(c)) : null;
    if (!draft) return c.json({ error: "not_ready" }, 400);
    if (limited(`sign:${s.id}`, 15, 60 * 60_000)) return c.json({ error: "slow_down" }, 429);
    const b = await json(c);
    const name = clean(b.name, 120);
    if (!name || b.agree !== true) return c.json({ error: "missing" }, 400);
    // the text or the share changed while the page was open: read it again first
    if (b.hash !== draft.hash) return c.json({ error: "changed" }, 409);
    if (typeof b.signature !== "string" || !/^data:image\/png;base64,[A-Za-z0-9+/]{200,300000}={0,2}$/.test(b.signature)) return c.json({ error: "signature" }, 400);
    let verified = "";
    if (mailEnabled && isEmail(s.email)) {
      const k = codes.get(s.id);
      if (!k || k.exp < Date.now() || k.tries >= 6) return c.json({ error: "code_expired" }, 400);
      k.tries += 1;
      if (k.email !== s.email || String(b.code || "").trim() !== k.code) return c.json({ error: "code" }, 400);
      verified = s.email;
    }
    let passkey = "";
    if (b.passkey) {
      const proto = (c.req.header("x-forwarded-proto") || new URL(c.req.url).protocol.replace(":", "")).split(",")[0].trim();
      const host = c.req.header("host") || "";
      const r = checkAssertion(b.passkey, { ref: s.id, hash: draft.hash, origin: `${proto}://${host}`, rpId: host.split(":")[0] });
      if (!r.ok) return c.json({ error: "passkey" }, 400);
      passkey = JSON.stringify(r.evidence);
    }
    const done = db.transaction(() => {
      // only one signature can win, even if the button is pressed twice
      if (!db.prepare("UPDATE submissions SET status = 'signed', updated_at = ? WHERE id = ? AND status = 'offer'").run(now(), s.id).changes) return false;
      db.prepare(
        `INSERT INTO agreements (submission_id, version, lang, text, hash, share, signer_name, signature, email_verified, passkey, ip, user_agent, signed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(s.id, draft.version, draft.lang, draft.text, draft.hash, s.offer_share, name, b.signature, verified, passkey, ipOf(c), clean(c.req.header("user-agent"), 300), now());
      say(s.id, "system", "signed");
      return true;
    })();
    if (!done) return c.json({ error: "not_ready" }, 409);
    codes.delete(s.id);
    notifyAdmin({ type: "submission", site: "trading", title: `${name} signed the agreement for ${s.title}`, body: `Developer share ${s.offer_share}%. Add your signature to complete it.`, link: `/admin?tab=submissions&sub=${s.id}` });
    mailTeam(`${name} signed the agreement for ${s.title}`, `Developer share: ${s.offer_share}%. Add AlgoQuant's signature in the admin to complete it.`, s.id);
    mailDev(s, { en: `You signed the agreement for ${s.title}`, ar: `وقّعت اتفاقية ${s.title}` }, {
      en: `Thank you. We received your signature. Your copy of the agreement:\n${copyLink(s)}\n\nWe'll email you again once AlgoQuant has signed too.`,
      ar: `شكراً إلك، وصلنا توقيعك. نسختك من الاتفاقية:\n${copyLink(s)}\n\nرح نبعتلك إيميل تاني لما توقّع AlgoQuant كمان.`,
    });
    return c.json(portalView(byId(s.id), langQ(c)));
  });
  app.get("/api/submissions/:token/agreement", (c) => {
    const s = byToken(c.req.param("token"));
    const a = s && agreementOf(s.id);
    return a ? sendSigned(c, a) : c.json({ error: "not found" }, 404);
  });
}

export function addSubmissionAdminRoutes(admin, { audit, clean, publish }) {
  const json = (c) => c.req.json().catch(() => ({}));
  const cents = (v) => Math.round(Number(v) * 100);
  const detail = (s) => {
    const a = agreementOf(s.id);
    const { token, ...rest } = s;
    return {
      ...rest, portal: s.kind === "bot" ? `/submit/t/${token}` : null, tests: JSON.parse(s.tests), messages: messagesOf(s.id), sales: salesOf(s.id),
      votes: db.prepare("SELECT COUNT(*) AS n FROM idea_votes WHERE submission_id = ?").get(s.id).n,
      agreement: a ? { id: a.id, name: a.signer_name, at: a.signed_at, share: a.share, emailVerified: a.email_verified, passkey: Boolean(a.passkey), teamName: a.team_name, teamAt: a.team_signed_at } : null,
      canOffer: Boolean(getSettings().legal_entity && getSettings().legal_law),
    };
  };

  admin.get("/submissions", (c) =>
    c.json(
      db.prepare(
        `SELECT s.id, s.kind, s.status, s.name, s.title, s.market, s.platform, s.wants_share, s.offer_share, s.created_at, s.updated_at,
           (SELECT COUNT(*) FROM idea_votes v WHERE v.submission_id = s.id) AS votes,
           (SELECT m.who FROM submission_messages m WHERE m.submission_id = s.id ORDER BY m.id DESC LIMIT 1) AS last_who
         FROM submissions s ORDER BY s.id DESC LIMIT 500`,
      ).all(),
    ),
  );
  admin.get("/submissions/:id", (c) => {
    const s = byId(c.req.param("id"));
    return s ? c.json(detail(s)) : c.json({ error: "not found" }, 404);
  });
  admin.get("/submissions/:id/file", (c) => {
    const s = byId(c.req.param("id"));
    const path = s && join(UPLOADS, `${s.id}.bin`);
    if (!s?.file_name || !existsSync(path)) return c.json({ error: "not found" }, 404);
    audit(c, "submission.file", `#${s.id} ${s.file_name}`);
    return new Response(readFileSync(path), {
      headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(s.file_name)}`, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" },
    });
  });
  admin.get("/submissions/:id/agreement", (c) => {
    const a = agreementOf(Number(c.req.param("id")));
    return a ? sendSigned(c, a) : c.json({ error: "not found" }, 404);
  });

  admin.patch("/submissions/:id", async (c) => {
    const s = byId(c.req.param("id"));
    if (!s) return c.json({ error: "not found" }, 404);
    const b = await json(c);
    const signed = agreementOf(s.id);
    if ("title" in b || "description" in b || "market" in b) {
      // ideas are shown publicly, so the team can tidy their wording; a signed bot's name is part of its agreement
      if (s.kind !== "idea") return c.json({ error: "Only ideas can be reworded." }, 400);
      db.prepare("UPDATE submissions SET title = ?, description = ?, market = ? WHERE id = ?").run(clean(b.title, 120) || s.title, clean(b.description, 4000) || s.description, clean(b.market, 80), s.id);
    }
    if (b.tests) {
      const num = (v) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
      const t = { profit: num(b.tests.profit), win: num(b.tests.win), dd: num(b.tests.dd), period: clean(b.tests.period, 40), note: clean(b.tests.note, 1500) };
      db.prepare("UPDATE submissions SET tests = ?, updated_at = ? WHERE id = ?").run(JSON.stringify(t), now(), s.id);
      audit(c, "submission.tests", s.title);
    }
    if ("status" in b && b.status !== s.status) {
      if (!STATUSES[s.kind].includes(b.status)) return c.json({ error: "unknown status" }, 400);
      if (s.kind === "bot" && ["offer", "signed", "live"].includes(b.status)) return c.json({ error: "That step happens on its own: send the offer, wait for the signature, then publish." }, 400);
      if (signed && b.status !== "rejected") return c.json({ error: "This bot already has a signed agreement." }, 400);
      setStatus(s.id, b.status);
      if (s.kind === "bot") {
        say(s.id, "system", b.status);
        if (b.status === "testing") mailDev(s, { en: `We're testing ${s.title}`, ar: `عم نختبر ${s.title}` }, { en: "Your bot passed the first review and is being tested now. We'll write to you with the results.", ar: "بوتك عدّى المراجعة الأولى وعم ينختبر هلق. رح نكتبلك بالنتايج." });
        if (b.status === "rejected") mailDev(s, { en: `About ${s.title}`, ar: `بخصوص ${s.title}` }, { en: "We won't be listing this bot for now. You'll find our note on your private page.", ar: "ما رح نعرض هالبوت حالياً. بتلاقي ملاحظتنا بصفحتك الخاصة." });
      }
      audit(c, "submission.status", `${s.title}: ${s.status} → ${b.status}`);
    }
    return c.json(detail(byId(s.id)));
  });

  admin.post("/submissions/:id/message", async (c) => {
    const s = byId(c.req.param("id"));
    const text = clean((await json(c)).text, 3000);
    if (!s || s.kind !== "bot") return c.json({ error: "not found" }, 404);
    if (!text) return c.json({ error: "Write a message first." }, 400);
    say(s.id, "team", text);
    db.prepare("UPDATE submissions SET updated_at = ? WHERE id = ?").run(now(), s.id);
    mailDev(s, { en: `A message about ${s.title}`, ar: `رسالة بخصوص ${s.title}` }, { en: text, ar: text });
    return c.json(detail(s));
  });

  // Sends (or changes) the offer. The agreement appears on the developer's page, ready to sign.
  admin.post("/submissions/:id/offer", async (c) => {
    const s = byId(c.req.param("id"));
    if (!s || s.kind !== "bot") return c.json({ error: "not found" }, 404);
    if (["signed", "live", "rejected"].includes(s.status)) return c.json({ error: "An offer can't be sent in this state." }, 400);
    const b = await json(c);
    const share = Number(b.share);
    if (!Number.isInteger(share) || share < 1 || share > 99) return c.json({ error: "The developer's share must be a whole number from 1 to 99." }, 400);
    if (!getSettings().legal_entity || !getSettings().legal_law) return c.json({ error: "First set the legal name and governing law in Settings → Legal. They go into the agreement." }, 400);
    db.prepare("UPDATE submissions SET offer_share = ?, price = ?, status = 'offer', updated_at = ? WHERE id = ?").run(share, clean(b.price, 60), now(), s.id);
    codes.delete(s.id);
    say(s.id, "system", `offer:${share}`);
    audit(c, "submission.offer", `${s.title}: ${share}% to the developer`);
    mailDev(s, { en: `Our offer for ${s.title}`, ar: `عرضنا لـ ${s.title}` }, { en: `We'd like to list ${s.title}. Your share: ${share}% of every sale. Read the agreement and sign it on your private page.`, ar: `منحب نعرض ${s.title} عنا. حصتك: ${share}% من كل بيعة. اقرا الاتفاقية ووقّعها بصفحتك الخاصة.` });
    return c.json(detail(byId(s.id)));
  });
  admin.post("/submissions/:id/countersign", async (c) => {
    const a = agreementOf(Number(c.req.param("id")));
    const name = clean((await json(c)).name, 120);
    if (!a || a.team_signed_at) return c.json({ error: "Nothing to sign." }, 400);
    if (!name) return c.json({ error: "Write your full name." }, 400);
    db.prepare("UPDATE agreements SET team_name = ?, team_signed_at = ? WHERE id = ? AND team_signed_at IS NULL").run(name, now(), a.id);
    say(a.submission_id, "system", "countersigned");
    const sub = byId(a.submission_id);
    mailDev(sub, { en: `The agreement for ${sub.title} is complete`, ar: `اتفاقية ${sub.title} صارت كاملة` }, {
      en: `AlgoQuant signed too. The agreement is complete. Your copy with both signatures:\n${copyLink(sub)}\n\nNext we add your bot to the site.`,
      ar: `AlgoQuant وقّعت كمان، والاتفاقية صارت كاملة. نسختك بالتوقيعين:\n${copyLink(sub)}\n\nالخطوة الجاية منضيف بوتك عالموقع.`,
    });
    audit(c, "agreement.countersign", `#${a.id} by ${name}`);
    return c.json(detail(byId(a.submission_id)));
  });
  // Puts the bot in the Bot Vault, hidden, with our test results. The admin adds the file link and switches it on under Bots.
  admin.post("/submissions/:id/publish", (c) => {
    const s = byId(c.req.param("id"));
    const a = s && agreementOf(s.id);
    if (!a?.team_signed_at || s.status !== "signed") return c.json({ error: "Both signatures are needed before publishing." }, 400);
    const t = JSON.parse(s.tests);
    const botId = publish({ name: s.title, platform: s.platform, market: s.market, description: s.description, lang: s.lang, developer: s.name, price: s.price, tests: t });
    db.prepare("UPDATE submissions SET bot_id = ? WHERE id = ?").run(botId, s.id);
    setStatus(s.id, "live");
    say(s.id, "system", "live");
    audit(c, "submission.publish", s.title);
    mailDev(s, { en: `${s.title} is on AlgoQuant`, ar: `${s.title} صار على AlgoQuant` }, { en: "Your bot has been added to the Bot Vault. Sales will show on your private page.", ar: "بوتك انضاف للـ Bot Vault. المبيعات رح تظهر بصفحتك الخاصة." });
    return c.json({ ...detail(byId(s.id)), botId });
  });

  admin.post("/submissions/:id/sales", async (c) => {
    const s = byId(c.req.param("id"));
    const a = s && agreementOf(s.id);
    if (!a || s.status !== "live") return c.json({ error: "Sales can be added once the bot is live." }, 400);
    const b = await json(c);
    const net = cents(b.net);
    if (!Number.isSafeInteger(net) || net < 1 || net > 1e9) return c.json({ error: "Write the net amount in dollars, like 49 or 49.50." }, 400);
    const day = /^\d{4}-\d{2}-\d{2}$/.test(b.sold_on || "") ? b.sold_on : now().slice(0, 10);
    // the share is the one that was signed, not whatever the offer field says now
    db.prepare("INSERT INTO bot_sales (submission_id, net_cents, dev_cents, note, sold_on, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(s.id, net, Math.round((net * a.share) / 100), clean(b.note, 120), day, now());
    audit(c, "sale.create", `${s.title}: $${(net / 100).toFixed(2)}`);
    const dev = usd(Math.round((net * a.share) / 100));
    mailDev(s, { en: `New sale: ${s.title}`, ar: `بيعة جديدة: ${s.title}` }, {
      en: `${s.title} was sold on ${day}. Net: ${usd(net)}. Your share (${a.share}%): ${dev}. It is paid within 15 days after the end of the month.`,
      ar: `انباع ${s.title} بتاريخ ${day}. الصافي: ${usd(net)}. حصتك (${a.share}%): ${dev}. بتندفع خلال 15 يوم من نهاية الشهر.`,
    });
    return c.json(detail(s));
  });
  admin.patch("/sales/:id", async (c) => {
    const row = db.prepare("SELECT * FROM bot_sales WHERE id = ?").get(Number(c.req.param("id")));
    if (!row) return c.json({ error: "not found" }, 404);
    const paid = (await json(c)).paid === true;
    db.prepare("UPDATE bot_sales SET paid_at = ? WHERE id = ?").run(paid ? now() : null, row.id);
    const sub = paid && !row.paid_at ? byId(row.submission_id) : null;
    if (sub) mailDev(sub, { en: `We paid your share for ${sub.title}`, ar: `دفعنالك حصتك من ${sub.title}` }, { en: `Your share of ${usd(row.dev_cents)} for the sale on ${row.sold_on} is marked as paid.`, ar: `حصتك ${usd(row.dev_cents)} من بيعة ${row.sold_on} انعلّمت إنها اندفعت.` });
    audit(c, paid ? "sale.paid" : "sale.unpaid", `#${row.id}`);
    return c.json(detail(byId(row.submission_id)));
  });
  admin.delete("/sales/:id", (c) => {
    const row = db.prepare("SELECT * FROM bot_sales WHERE id = ?").get(Number(c.req.param("id")));
    if (!row) return c.json({ error: "not found" }, 404);
    if (row.paid_at) return c.json({ error: "A paid sale can't be deleted. Mark it unpaid first." }, 400);
    db.prepare("DELETE FROM bot_sales WHERE id = ?").run(row.id);
    audit(c, "sale.delete", `#${row.id} $${(row.net_cents / 100).toFixed(2)}`);
    return c.json(detail(byId(row.submission_id)));
  });

  admin.delete("/submissions/:id", (c) => {
    const s = byId(c.req.param("id"));
    if (!s) return c.json({ error: "not found" }, 404);
    if (agreementOf(s.id)) return c.json({ error: "This one has a signed agreement, so it stays on record." }, 400);
    db.prepare("DELETE FROM submissions WHERE id = ?").run(s.id);
    rmSync(join(UPLOADS, `${s.id}.bin`), { force: true });
    audit(c, "submission.delete", s.title);
    return c.json({ ok: true });
  });
}
