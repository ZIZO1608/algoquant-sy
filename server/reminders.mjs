// Reminds the admin on their phone about leads that are still "New" a day after they came in.
// One reminder per lead, grouped into a single alert; skipped at night (Damascus time) and sent in the morning instead.
import { db } from "./db.mjs";
import { notifyAdmin } from "./push.mjs";

const WAIT_H = 24;
const QUIET = { from: 23, to: 8 }; // hours, Damascus time (UTC+3)

const damascusHour = () => (new Date().getUTCHours() + 3) % 24;

export function remindStaleLeads() {
  const h = damascusHour();
  if (h >= QUIET.from || h < QUIET.to) return;
  const before = new Date(Date.now() - WAIT_H * 3600_000).toISOString();
  // one alert per site, so each site's admin hears about their own
  for (const site of ["ai", "trading"])
    remind(site, db.prepare("SELECT id, name, service FROM leads WHERE site = ? AND status = 'new' AND reminded_at IS NULL AND created_at <= ? ORDER BY id").all(site, before));
}

function remind(site, rows) {
  if (!rows.length) return;
  const n = rows.length;
  const names = rows.slice(0, 3).map((r) => r.name).join(", ") + (n > 3 ? ` and ${n - 3} more` : "");
  notifyAdmin({
    type: "stale", site,
    title: n === 1 ? `${rows[0].name} is still waiting for a reply` : `${n} leads are still waiting for a reply`,
    body: n === 1 ? `${rows[0].service || "Quote request"} · came in over a day ago. Reply on WhatsApp in one tap.` : `${names} · over a day old and still marked New.`,
    link: n === 1 ? `/admin?tab=leads&lead=${rows[0].id}` : "/admin?tab=leads&status=new",
  });
  const mark = db.prepare("UPDATE leads SET reminded_at = ? WHERE id = ?");
  const at = new Date().toISOString();
  db.transaction(() => rows.forEach((r) => mark.run(at, r.id)))();
}

export function startLeadReminders() {
  setTimeout(remindStaleLeads, 90_000).unref();
  setInterval(remindStaleLeads, 30 * 60_000).unref();
}
