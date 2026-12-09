// Tells search engines when pages change, so new bots, prices and services are found in minutes,
// and gives every sitemap URL its real last-modified date.
// IndexNow is used by Bing, Yandex, Seznam and Naver, and Bing's index feeds ChatGPT search and Copilot.
// Google doesn't take IndexNow; it reads the sitemap (submit it once in Search Console).
//
// How a change is noticed: every public page (both sites, both languages) is rendered and hashed. The hashes
// and each page's lastmod live in the settings table (seo_pages), on the /data volume, so they survive deploys.
// After a deploy, and a minute after an admin edit, the pages are hashed again: only pages whose hash changed
// get a new lastmod and are sent to IndexNow. Unchanged pages are never re-sent (Bing flags sites that send
// the same URLs over and over as "batch mode"). The first start only records the hashes and sends nothing.
//
// Pings run only in production with ROOT_DOMAIN set, so local and staging copies never ping.
import { createHash, randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { getSettings, setSetting } from "./db.mjs";

const ROOT = (process.env.ROOT_DOMAIN || "").toLowerCase();
const ON = Boolean(ROOT) && process.env.NODE_ENV === "production" && process.env.INDEXNOW !== "off";
const ORIGINS = { ai: `https://ai.${ROOT}`, trading: `https://trading.${ROOT}` };
// pages are hashed with fixed addresses, so the hash only changes when what the page says changes
const HASH_ORIGINS = { ai: "https://ai.example", trading: "https://trading.example" };
const SITES = ["ai", "trading"];
const seo = existsSync("./dist-seo/render.js") ? await import("../dist-seo/render.js") : null;

const today = () => new Date().toISOString().slice(0, 10);
const pageKey = (site, path, lang) => `${site}|${path}|${lang}`;
const pageUrl = (site, path, lang) => `${ORIGINS[site]}${lang === "ar" ? `${path}?lang=ar` : path}`;

/** The key that proves we own the sites; created once and kept in the database. */
export function indexNowKey() {
  let k = getSettings().indexnow_key;
  if (!k) {
    k = randomBytes(16).toString("hex");
    setSetting("indexnow_key", k);
  }
  return k;
}

// ---------- what each page says, and when that last changed ----------
let getConfig = null;
let state = null; // { "<site>|<path>|<lang>": { hash, lastmod } }

function loadState() {
  if (state) return state;
  try {
    state = JSON.parse(getSettings().seo_pages || "null");
  } catch {
    state = null;
  }
  return state;
}

/**
 * Render and hash every page. Pages whose hash changed get today's date as lastmod.
 * Returns { seeded, changed: [{ site, url }] }; seeded = first run, nothing to compare with.
 */
export function refreshPages() {
  if (!seo || !getConfig) return { seeded: false, changed: [] };
  const old = loadState();
  const cfg = getConfig();
  const now = today();
  const next = {};
  const changed = [];
  for (const site of SITES)
    for (const { path, lang } of seo.allPages(site)) {
      const page = seo.renderPage({ site, path, lang, origins: HASH_ORIGINS, cfg });
      const hash = createHash("sha256").update(`${page.head}\n${page.body}`).digest("hex").slice(0, 32);
      const key = pageKey(site, path, lang);
      const before = old?.[key];
      const same = before?.hash === hash;
      next[key] = { hash, lastmod: same ? before.lastmod : now };
      if (old && !same) changed.push({ site, url: pageUrl(site, path, lang) });
    }
  state = next;
  setSetting("seo_pages", JSON.stringify(next));
  return { seeded: !old, changed };
}

/** The page's real last-modified date for the sitemap. */
export function lastmodOf(site, path, lang) {
  return loadState()?.[pageKey(site, path, lang)]?.lastmod || today();
}

// ---------- IndexNow ----------
async function ping(site, urls) {
  const key = indexNowKey();
  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(ORIGINS[site]).host, key, keyLocation: `${ORIGINS[site]}/${key}.txt`, urlList: urls }),
      signal: AbortSignal.timeout(15_000),
    });
    // 200 and 202 both mean accepted
    return { site, ok: res.ok, status: res.status, n: urls.length, urls };
  } catch (e) {
    return { site, ok: false, status: String(e?.message || e).slice(0, 60), n: urls.length, urls };
  }
}

/** Send a list of { site, url }, one request per site. Failed URLs are kept and retried with the next send. */
let retry = [];
async function send(list) {
  const all = [...retry, ...list];
  retry = [];
  const bySite = {};
  for (const { site, url } of all) (bySite[site] ??= new Set()).add(url);
  const jobs = Object.entries(bySite).map(([site, set]) => ping(site, [...set]));
  if (!jobs.length) return [];
  const results = await Promise.all(jobs);
  for (const r of results) {
    console.log(`[indexnow] ${r.site}: ${r.n} URLs → ${r.status}`);
    for (const u of r.urls) console.log(`[indexnow]   ${u}`);
    if (!r.ok) retry.push(...r.urls.map((url) => ({ site: r.site, url })));
  }
  setSetting("indexnow_last", JSON.stringify({ at: new Date().toISOString(), results: results.map(({ urls, ...r }) => r) }));
  return results;
}

/** Re-check every page and send the ones that changed. */
async function sendChanged(reason) {
  const { seeded, changed } = refreshPages();
  if (seeded) return console.log(`[indexnow] ${reason}: recorded ${Object.keys(state).length} pages, nothing sent (first run)`);
  if (!changed.length && !retry.length) return console.log(`[indexnow] ${reason}: no page changed, nothing sent`);
  if (!ON) return console.log(`[indexnow] ${reason}: ${changed.length} pages changed (not sent: IndexNow runs only in production)`);
  return send(changed);
}

let timer = null;
/**
 * Something an admin saved may have changed public pages (bots, prices, services). A minute later every page
 * is re-checked and only the ones that really changed are sent. The paths are only a hint; the hashes decide.
 */
export function pagesChanged(_site, _paths) {
  clearTimeout(timer);
  timer = setTimeout(() => sendChanged("after an admin change"), 60_000);
  timer.unref?.();
}

/** Every page of both sites, now (the "Send all pages now" button). */
export async function submitAll() {
  if (!ON || !seo) return { ok: false, reason: ON ? "SEO build missing" : "Only runs on the live server (production with ROOT_DOMAIN)." };
  const list = SITES.flatMap((site) => seo.allPages(site).map(({ path, lang }) => ({ site, url: pageUrl(site, path, lang) })));
  return { ok: true, results: await send(list) };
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
    keyUrl: ROOT ? `${ORIGINS.ai}/${indexNowKey()}.txt` : null,
    last,
  };
}

/**
 * On start: hash every page. After a deploy, pages whose content changed get a new lastmod and are sent
 * once the new version is live (two minutes later). A restart with no change sends nothing.
 * @param publicConfig () => the same object /api/public/config returns (prices, bots, services)
 */
export function startIndexing(publicConfig) {
  getConfig = publicConfig;
  if (ON) indexNowKey();
  if (!seo) return;
  // record dates right away so the sitemap is correct from the first request
  const { seeded, changed } = refreshPages();
  if (seeded) return console.log(`[indexnow] recorded ${Object.keys(state).length} pages, nothing sent (first run)`);
  if (!changed.length) return console.log("[indexnow] no page changed since the last start, nothing sent");
  console.log(`[indexnow] ${changed.length} pages changed since the last start${ON ? "; sending in 2 minutes" : ""}`);
  if (ON) setTimeout(() => send(changed), 2 * 60_000).unref();
}
