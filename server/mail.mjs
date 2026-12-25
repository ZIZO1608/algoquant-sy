// Outgoing email over SMTP (Hostinger by default). Off until SMTP_USER and SMTP_PASS are set,
// so a missing password never breaks the quote form: the lead is still saved and the admin is still notified.
import nodemailer from "nodemailer";
import { db, getSettings } from "./db.mjs";
import { clientConfirmation, customEmail, teamAlert } from "./emails.mjs";

const USER = process.env.SMTP_USER || "";
const PASS = process.env.SMTP_PASS || "";
const HOST = process.env.SMTP_HOST || "smtp.hostinger.com";
const PORT = Number(process.env.SMTP_PORT || 465);
const ROOT = (process.env.ROOT_DOMAIN || "algoquant-sy.com").toLowerCase();

export const mailEnabled = Boolean(USER && PASS);
if (!mailEnabled) console.warn("[mail] SMTP_USER / SMTP_PASS not set: quote emails are off.");

const transport = mailEnabled
  ? nodemailer.createTransport({ host: HOST, port: PORT, secure: PORT === 465, auth: { user: USER, pass: PASS }, pool: true, maxConnections: 2 })
  : null;

const from = () => ({ name: "AlgoQuant", address: USER });
const EMAIL_RE = /^[^\s@<>()",;]+@[^\s@<>()",;]+\.[a-z]{2,}$/i;
export const isEmail = (s = "") => EMAIL_RE.test(String(s).trim());

async function send(msg, label) {
  try {
    const info = await transport.sendMail({ from: from(), ...msg });
    console.log(`[mail] ${label} sent (${info.messageId})`);
    return true;
  } catch (err) {
    console.error(`[mail] ${label} failed: ${err.message}`);
    return false;
  }
}

/** Where replies go, and the inbox the admin's test emails land in. */
export const teamAddress = () => {
  const s = getSettings();
  return s.lead_email || s.email || USER;
};

/**
 * Send the client's confirmation (when they gave an email) and the team alert.
 * Runs in the background: the visitor's request never waits for SMTP.
 */
export function sendLeadEmails(lead) {
  if (!mailEnabled) return;
  const s = getSettings();
  const siteUrl = `https://${lead.site === "trading" ? "trading" : "ai"}.${ROOT}`;
  const team = s.lead_email || s.email || USER;

  if (lead.email) {
    const m = clientConfirmation({ ...lead, details: lead.detailsLocal?.length ? lead.detailsLocal : lead.details, siteUrl, whatsapp: s.whatsapp });
    // replies from the client land in the team inbox
    void send({ to: { name: lead.name, address: lead.email }, replyTo: team, subject: m.subject, html: m.html, text: m.text }, `confirmation #${lead.id}`);
  }
  // the team always reads English
  const a = teamAlert({ ...lead, service: lead.teamService || lead.service, siteUrl });
  void send({ to: team, replyTo: lead.email ? { name: lead.name, address: lead.email } : undefined, subject: a.subject, html: a.html, text: a.text }, `team alert #${lead.id}`);
}

/**
 * Account emails (confirm your address, new password). They carry a link that opens the account, so unlike the
 * emails below they are not kept in the history the admins can read.
 */
export function sendAccountEmail({ to, name, lang, subject, body }) {
  if (!mailEnabled) return;
  const m = customEmail({ subject, body, lang, name, whatsapp: getSettings().whatsapp, siteUrl: siteUrlFor("trading") });
  void send({ to: { name, address: to }, replyTo: teamAddress(), subject: m.subject, html: m.html, text: m.text }, "account email");
}

// ---------------- emails written in the admin ----------------

export const MAX_RECIPIENTS = 50;
// Hostinger blocks bursts, so emails from the Email page go out one at a time with a gap between them.
const GAP_MS = 1500;
const OFF_MESSAGE = "Email is off: set SMTP_USER and SMTP_PASS on the server, then restart it.";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// One queue for the whole server: two sends started close together still never overlap.
let queue = Promise.resolve();

/** The AI site's address: custom emails link there unless the lead came from the trading site. */
const siteUrlFor = (site) => `https://${site === "trading" ? "trading" : "ai"}.${ROOT}`;

const logEmail = db.prepare(
  `INSERT INTO emails (to_addr, to_name, subject, body, lang, template, lead_id, status, error, message_id, site, created_at)
   VALUES (@to_addr, @to_name, @subject, @body, @lang, @template, @lead_id, @status, @error, @message_id, @site, @created_at)`,
);
const leadById = db.prepare("SELECT id, name, service, site FROM leads WHERE id = ?");

/** Renders one recipient's copy: placeholders filled, escaped, in the branded shell. */
export function renderCustom({ subject, body, lang, name, service, site }) {
  return customEmail({ subject, body, lang, name, service, whatsapp: getSettings().whatsapp, siteUrl: siteUrlFor(site) });
}

/** Sends one message, logs it in `emails`, and never throws. */
async function deliverOne({ to, name, toName = name, leadId, subject, body, lang, template, service, site }) {
  // `name` fills {{name}}; `toName` is the display name on the To line (the same, except for test emails)
  const m = renderCustom({ subject, body, lang, name, service, site });
  const row = {
    to_addr: to,
    to_name: toName || "",
    subject: m.subject,
    body: m.body,
    lang,
    template: template || "",
    lead_id: leadId ?? null,
    status: "sent",
    error: "",
    message_id: "",
    site: site || "",
    created_at: new Date().toISOString(),
  };
  try {
    // addressed to this person only: never the whole list in To or CC
    const info = await transport.sendMail({
      from: from(),
      to: toName ? { name: toName, address: to } : to,
      replyTo: teamAddress(),
      subject: m.subject,
      html: m.html,
      text: m.text,
    });
    row.message_id = info.messageId || "";
    console.log(`[mail] custom email to ${to} sent (${info.messageId})`);
  } catch (err) {
    row.status = "failed";
    row.error = String(err?.message || err).slice(0, 500);
    console.error(`[mail] custom email to ${to} failed: ${row.error}`);
  }
  try {
    logEmail.run(row);
  } catch (err) {
    // the lead may have been deleted mid-send: keep the history row without the link
    if (row.lead_id) logEmail.run({ ...row, lead_id: null });
    else console.error(`[mail] could not log email to ${to}: ${err.message}`);
  }
  return row;
}

/**
 * Validates the list and queues the emails. Returns right away with what was queued and what was skipped;
 * the emails then go out one by one in the background. Returns { error } when nothing can be sent.
 * `site`: written by that site's admin, so only that site's leads fill in a name or a service.
 */
export function sendCustomEmail({ recipients, subject, body, lang, template, site = "" }) {
  if (!mailEnabled) return { error: OFF_MESSAGE };
  const skipped = [];
  const seen = new Set();
  const list = [];
  for (const r of Array.isArray(recipients) ? recipients : []) {
    const email = String(r?.email ?? "").trim().slice(0, 254);
    if (!isEmail(email)) {
      if (email) skipped.push(email);
      continue;
    }
    const key = email.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const leadId = Number.isInteger(Number(r?.leadId)) && Number(r.leadId) > 0 ? Number(r.leadId) : null;
    // {{service}} and the site come from the saved lead, never from the browser
    const found = leadId ? leadById.get(leadId) : null;
    const lead = found && (!site || found.site === site) ? found : null;
    list.push({
      to: email,
      name: String(r?.name ?? "").replace(/[\r\n<>"]+/g, " ").trim().slice(0, 120) || lead?.name || "",
      leadId: lead ? lead.id : null,
      service: lead?.service || "",
      site: lead?.site || site || "ai",
    });
  }
  if (!list.length) return { error: "No valid email address to send to.", skipped };
  if (list.length > MAX_RECIPIENTS) return { error: `At most ${MAX_RECIPIENTS} people per send (this list has ${list.length}).`, skipped };

  queue = queue.then(async () => {
    for (let i = 0; i < list.length; i++) {
      if (i > 0) await sleep(GAP_MS);
      await deliverOne({ ...list[i], subject, body, lang, template });
    }
  }).catch((err) => console.error(`[mail] send queue error: ${err.message}`));
  return { queued: list.length, skipped };
}

/** Sends one copy to the team inbox with [TEST] in front of the subject, and waits for the result. */
export async function sendTestEmail({ subject, body, lang, name, site = "" }) {
  if (!mailEnabled) return { error: OFF_MESSAGE };
  const to = teamAddress();
  if (!isEmail(to)) return { error: "No team email to send the test to. Set the contact email in Settings." };
  // wait for any send in progress, so the test does not land in the middle of a burst
  const run = queue.then(() => deliverOne({ to, name: String(name || "").trim().slice(0, 120), toName: "", subject: `[TEST] ${subject}`, body, lang, template: "test", site }));
  queue = run.catch(() => {});
  const row = await run;
  return row.status === "sent" ? { ok: true, to } : { error: `Test email failed: ${row.error}`, to };
}
