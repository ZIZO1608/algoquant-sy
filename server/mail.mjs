// Outgoing email over SMTP (Hostinger by default). Off until SMTP_USER and SMTP_PASS are set,
// so a missing password never breaks the quote form: the lead is still saved and the admin is still notified.
import nodemailer from "nodemailer";
import { getSettings } from "./db.mjs";
import { clientConfirmation, teamAlert } from "./emails.mjs";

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
