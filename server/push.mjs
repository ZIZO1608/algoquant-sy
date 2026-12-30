// Web Push: VAPID keys, subscriptions, admin alerts and visitor broadcasts.
import { generateVAPIDKeys, sendNotification } from "web-push";
import { alertInArabic } from "./alerts-ar.mjs";
import { db, getSettings, setSetting } from "./db.mjs";

const now = () => new Date().toISOString();

// Only real browser push services. Anything else is refused, so a fake "subscription"
// can't make the server send requests to arbitrary hosts.
const PUSH_HOSTS = [
  /(^|\.)fcm\.googleapis\.com$/,
  /(^|\.)android\.googleapis\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.apple\.com$/,
];
const B64URL = /^[A-Za-z0-9_-]+=*$/;

/** Returns { endpoint, p256dh, auth } for a well-formed browser subscription, otherwise null. */
export function parseSubscription(raw) {
  const endpoint = typeof raw?.endpoint === "string" ? raw.endpoint : "";
  const p256dh = raw?.keys?.p256dh;
  const auth = raw?.keys?.auth;
  if (!endpoint || endpoint.length > 1000) return null;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !PUSH_HOSTS.some((re) => re.test(url.hostname))) return null;
  if (typeof p256dh !== "string" || typeof auth !== "string" || p256dh.length > 200 || auth.length > 100) return null;
  if (!B64URL.test(p256dh) || !B64URL.test(auth)) return null;
  return { endpoint, p256dh, auth };
}

// VAPID keys: from the environment if set, otherwise made once and kept in the database
// (so subscriptions keep working across deploys as long as /data is on a volume).
let keys = null;
export function vapidKeys() {
  if (keys) return keys;
  let publicKey = process.env.VAPID_PUBLIC_KEY || "";
  let privateKey = process.env.VAPID_PRIVATE_KEY || "";
  if (!publicKey || !privateKey) {
    const s = getSettings();
    if (s.vapid_public && s.vapid_private) {
      publicKey = s.vapid_public;
      privateKey = s.vapid_private;
    } else {
      ({ publicKey, privateKey } = generateVAPIDKeys());
      setSetting("vapid_public", publicKey);
      setSetting("vapid_private", privateKey);
    }
  }
  keys = { publicKey, privateKey };
  return keys;
}

export function saveSubscription(sub, audience, meta = {}) {
  db.prepare(
    `INSERT INTO push_subs (endpoint, p256dh, auth, audience, site, lang, device, created_at)
     VALUES (@endpoint, @p256dh, @auth, @audience, @site, @lang, @device, @created_at)
     ON CONFLICT(endpoint, audience) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth,
       site = excluded.site, lang = excluded.lang, device = excluded.device`,
  ).run({ ...sub, audience, site: meta.site || "", lang: meta.lang || "", device: meta.device || "", created_at: now() });
}

export function removeSubscription(endpoint, audience) {
  return db.prepare("DELETE FROM push_subs WHERE endpoint = ? AND audience = ?").run(String(endpoint || ""), audience).changes;
}

/**
 * Sends a notification to each subscription row. `payloadFor(row)` builds { title, body, url, tag }.
 * Dead subscriptions (404/410) are removed. Returns { sent, failed }.
 */
export async function sendToRows(rows, payloadFor) {
  const k = vapidKeys();
  const subject = `mailto:${getSettings().email || "info@algoquant-sy.com"}`;
  const markOk = db.prepare("UPDATE push_subs SET last_ok_at = ? WHERE id = ?");
  const drop = db.prepare("DELETE FROM push_subs WHERE id = ?");
  let sent = 0;
  let failed = 0;
  const queue = [...rows];
  const worker = async () => {
    for (let row = queue.shift(); row; row = queue.shift()) {
      if (!parseSubscription({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } })) {
        drop.run(row.id);
        failed += 1;
        continue;
      }
      try {
        await sendNotification(
          { endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } },
          JSON.stringify(payloadFor(row)),
          { vapidDetails: { subject, publicKey: k.publicKey, privateKey: k.privateKey }, TTL: 60 * 60 * 24, timeout: 10_000 },
        );
        markOk.run(now(), row.id);
        sent += 1;
      } catch (err) {
        failed += 1;
        if (err?.statusCode === 404 || err?.statusCode === 410) drop.run(row.id);
        else console.error("[push] send failed", err?.statusCode || "", String(err?.body || err?.message || err).slice(0, 200));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, rows.length) }, worker));
  return { sent, failed };
}

/** What one admin device gets: in Arabic when its admin is in Arabic. */
export const adminAlert = (row, alert, link) => {
  const { title, body } = row.lang === "ar" ? alertInArabic(alert) : alert;
  return { title, body, url: link, tag: `aq-${alert.type}` };
};

/**
 * Adds an item to the admin inbox and pushes it to the admins' devices (unless that alert type is switched off).
 * `site`: "trading" or "ai" also tells that site's own admin; without it only the owner hears.
 */
export function notifyAdmin({ type, title, body = "", link = "/admin", site = "" }) {
  db.prepare("INSERT INTO notifications (type, title, body, link, site, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(type, title, body, link, site, now());
  // keep the inbox from growing forever
  db.prepare("DELETE FROM notifications WHERE id NOT IN (SELECT id FROM notifications ORDER BY id DESC LIMIT 1000)").run();
  if (getSettings()[`notify_${type}`] === "0") return;
  const rows = db.prepare("SELECT * FROM push_subs WHERE audience = 'admin' AND scope IN ('', ?)").all(site);
  if (!rows.length) return;
  sendToRows(rows, (r) => adminAlert(r, { type, title, body }, link)).catch((e) => console.error("[push] admin alert", e));
}
