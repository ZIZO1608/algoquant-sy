// Tells search engines when pages change, so new bots, prices and services are found in minutes.
// IndexNow is used by Bing, Yandex, Seznam and Naver, and Bing's index feeds ChatGPT search and Copilot.
// Google doesn't take IndexNow; it reads the sitemap (submit it once in Search Console).
// Runs only in production with ROOT_DOMAIN set, so local and staging copies never ping.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { getSettings, setSetting } from "./db.mjs";

const ROOT = (process.env.ROOT_DOMAIN || "").toLowerCase();
const ON = Boolean(ROOT) && process.env.NODE_ENV === "production" && process.env.INDEXNOW !== "off";
const ORIGINS = { ai: `https://ai.${ROOT}`, trading: `https://trading.${ROOT}` };
const seo = existsSync("./dist-seo/render.js") ? await import("../dist-seo/render.js") : null;

/** The key that proves we own the sites; created once and kept in the database. */
export function indexNowKey() {
  let k = getSettings().indexnow_key;
  if (!k) {
    k = randomBytes(16).toString("hex");
    setSetting("indexnow_key", k);
  }
  return k;
}

const pending = { ai: new Set(), trading: new Set() };
let timer = null;

/** Queue paths of a site that changed (both languages are sent). Sent together a minute later. */
export function pagesChanged(site, paths) {
  if (!ON) return;
  for (const p of paths) {
    pending[site].add(`${ORIGINS[site]}${p}`);
    pending[site].add(`${ORIGINS[site]}${p}?lang=ar`);
  }
  clearTimeout(timer);
  timer = setTimeout(flush, 60_000);
  timer.unref?.();
}

async function ping(site, urls) {
  const key = indexNowKey();
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(ORIGINS[site]).host, key, keyLocation: `${ORIGINS[site]}/indexnow.txt`, urlList: urls }),
      signal: AbortSignal.timeout(15_000),
    });
    // 200 and 202 both mean accepted
    return { site, ok: res.ok, status: res.status, n: urls.length };
  } catch (e) {
    return { site, ok: false, status: String(e?.message || e).slice(0, 60), n: urls.length };
  }
}

async function flush() {
  const jobs = Object.entries(pending)
    .filter(([, set]) => set.size)
    .map(([site, set]) => {
      const urls = [...set];
      set.clear();
      return ping(site, urls);
    });
  if (!jobs.length) return [];
  const results = await Promise.all(jobs);
  const at = new Date().toISOString();
  setSetting("indexnow_last", JSON.stringify({ at, results }));
  for (const r of results) console.log(`[indexnow] ${r.site}: ${r.n} URLs → ${r.status}`);
  return results;
}

/** Every page of both sites, now. */
export async function submitAll() {
  if (!ON || !seo) return { ok: false, reason: ON ? "SEO build missing" : "Only runs on the live server (production with ROOT_DOMAIN)." };
  for (const site of ["ai", "trading"]) for (const u of seo.allUrls(site, ORIGINS[site])) pending[site].add(u);
  return { ok: true, results: await flush() };
}

/** Status for the admin. */
export function indexingStatus() {
  const s = getSettings();
  let last = null;
  try {
    last = s.indexnow_last ? JSON.parse(s.indexnow_last) : null;
  } catch {
    /* ignore */
  }
  return {
    on: ON,
    origins: ROOT ? ORIGINS : null,
    keyUrl: ROOT ? `${ORIGINS.ai}/indexnow.txt` : null,
    last,
  };
}

/** After each deploy, send every page once (the build id changes with every deploy). */
export function startIndexing() {
  if (!ON) return;
  indexNowKey();
  let build = "";
  try {
    build = readFileSync("./dist/index.html", "utf8").match(/assets\/index-([\w-]+)\.js/)?.[1] ?? "";
  } catch {
    /* no build */
  }
  if (!build || getSettings().indexnow_build === build) return;
  setTimeout(async () => {
    const r = await submitAll();
    if (r.ok) setSetting("indexnow_build", build);
  }, 2 * 60_000).unref();
}
