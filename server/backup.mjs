// Daily database snapshot into DATA_DIR/backups, keeping the last KEEP days.
// It sits on the same /data volume, so it protects against bad edits and a broken database file,
// not against losing the server. For that, set the BACKUP_S3_* variables: once a week a gzipped
// snapshot is copied to S3-compatible storage (Backblaze B2, Cloudflare R2, Wasabi, AWS).
// Also here: the daily clean-up of old visitor events.
import { mkdirSync, readdirSync, readFileSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { db, getSettings, setSetting } from "./db.mjs";

const DIR = join(process.env.DATA_DIR || "./data", "backups");
const KEEP = Number(process.env.BACKUP_KEEP_DAYS || 14);
const EVENTS_KEEP_DAYS = Number(process.env.EVENTS_KEEP_DAYS || 400);
const WEEK_MS = 7 * 864e5;
const day = () => new Date().toISOString().slice(0, 10);

const S3 = {
  bucket: process.env.BACKUP_S3_BUCKET || "",
  endpoint: process.env.BACKUP_S3_ENDPOINT || "",
  region: process.env.BACKUP_S3_REGION || "auto",
  accessKeyId: process.env.BACKUP_S3_ACCESS_KEY_ID || "",
  secretAccessKey: process.env.BACKUP_S3_SECRET_ACCESS_KEY || "",
  prefix: (process.env.BACKUP_S3_PREFIX || "algoquant/").replace(/^\/+/, ""),
};
const offsiteOn = () => Boolean(S3.bucket && S3.accessKeyId && S3.secretAccessKey);

async function runBackup() {
  mkdirSync(DIR, { recursive: true });
  const file = join(DIR, `algoquant-${day()}.db`);
  if (!existsSync(file)) {
    try {
      await db.backup(file); // safe while the site is running
      const old = readdirSync(DIR).filter((f) => /^algoquant-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -KEEP);
      for (const f of old) rmSync(join(DIR, f), { force: true });
      console.log(`[backup] saved ${file}${old.length ? `, removed ${old.length} old` : ""}`);
    } catch (err) {
      console.error(`[backup] failed: ${err.message}`);
      return;
    }
  }
  await runOffsite(file);
}

/** Weekly: gzip today's snapshot and upload it. Skipped when the BACKUP_S3_* variables aren't set. */
async function runOffsite(file) {
  if (!offsiteOn() || !existsSync(file)) return;
  const last = Date.parse(getSettings().offsite_backup_at || "") || 0;
  if (Date.now() - last < WEEK_MS) return;
  const key = `${S3.prefix}algoquant-${day()}.db.gz`;
  try {
    // loaded only when off-server backups are configured
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
    const client = new S3Client({
      region: S3.region,
      endpoint: S3.endpoint || undefined,
      forcePathStyle: Boolean(S3.endpoint),
      credentials: { accessKeyId: S3.accessKeyId, secretAccessKey: S3.secretAccessKey },
    });
    await client.send(new PutObjectCommand({ Bucket: S3.bucket, Key: key, Body: gzipSync(readFileSync(file)), ContentType: "application/gzip" }));
    setSetting("offsite_backup_at", new Date().toISOString());
    setSetting("offsite_backup_error", "");
    console.log(`[backup] copied off the server: ${S3.bucket}/${key}`);
  } catch (err) {
    setSetting("offsite_backup_error", String(err.message || err).slice(0, 300));
    console.error(`[backup] off-server copy failed: ${err.message}`);
  }
}

/** What the admin shows under Settings → Data & backup. */
export function offsiteBackupStatus() {
  const s = getSettings();
  return { on: offsiteOn(), lastAt: s.offsite_backup_at || "", error: s.offsite_backup_error || "" };
}

/** Visitor events (page views, clicks) older than EVENTS_KEEP_DAYS are deleted. Leads and chats are kept. */
function pruneEvents() {
  try {
    const before = new Date(Date.now() - EVENTS_KEEP_DAYS * 864e5).toISOString();
    const n = db.prepare("DELETE FROM events WHERE created_at < ?").run(before).changes;
    if (n) console.log(`[retention] removed ${n} events older than ${EVENTS_KEEP_DAYS} days`);
  } catch (err) {
    console.error(`[retention] failed: ${err.message}`);
  }
}

/** One snapshot a minute after start (if today's is missing), then a check every hour. Events are pruned daily. */
export function startBackups() {
  setTimeout(runBackup, 60_000).unref();
  setInterval(runBackup, 60 * 60_000).unref();
  setTimeout(pruneEvents, 2 * 60_000).unref();
  setInterval(pruneEvents, 24 * 60 * 60_000).unref();
}
