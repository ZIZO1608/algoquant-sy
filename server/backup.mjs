// Daily database snapshot into DATA_DIR/backups, keeping the last KEEP days.
// It sits on the same /data volume, so it protects against bad edits and a broken database file,
// not against losing the server: for that, download a copy from the admin (Settings → backup) now and then.
import { mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { join } from "node:path";
import { db } from "./db.mjs";

const DIR = join(process.env.DATA_DIR || "./data", "backups");
const KEEP = Number(process.env.BACKUP_KEEP_DAYS || 14);
const day = () => new Date().toISOString().slice(0, 10);

async function runBackup() {
  mkdirSync(DIR, { recursive: true });
  const file = join(DIR, `algoquant-${day()}.db`);
  if (existsSync(file)) return;
  try {
    await db.backup(file); // safe while the site is running
    const old = readdirSync(DIR).filter((f) => /^algoquant-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -KEEP);
    for (const f of old) rmSync(join(DIR, f), { force: true });
    console.log(`[backup] saved ${file}${old.length ? `, removed ${old.length} old` : ""}`);
  } catch (err) {
    console.error(`[backup] failed: ${err.message}`);
  }
}

/** One snapshot a minute after start (if today's is missing), then a check every hour. */
export function startBackups() {
  setTimeout(runBackup, 60_000).unref();
  setInterval(runBackup, 60 * 60_000).unref();
}
