// Builds each HTML page on the way out:
// - title, description, canonical and Arabic/English alternates, link-preview tags and schema.org data
// - a plain-HTML copy of the page for crawlers that don't run JavaScript (AI assistants, link previews)
// - preload hints for the visitor's site code and main font, so the browser fetches them in parallel
// - the public config inline, so prices and bots show without waiting for a second request
// The renderer itself is src/seo/render.ts, built to dist-seo/render.js.
import { randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { getSettings } from "./db.mjs";
import { lastmodOf } from "./indexing.mjs";

const ROOT_DOMAIN = (process.env.ROOT_DOMAIN || "").toLowerCase();
const seo = existsSync("./dist-seo/render.js") ? await import("../dist-seo/render.js") : null;
if (!seo) console.warn("[seo] dist-seo/render.js not found: pages are served without SEO tags (run npm run build).");

/** Which site and language a request is for. On localhost, ?site=trading switches site like the app does. */
export function requestSite(c) {
  const host = (c.req.header("host") || "").toLowerCase();
  if (host.startsWith("trading.")) return "trading";
  if (host.startsWith("ai.")) return "ai";
  return c.req.query("site") === "trading" ? "trading" : "ai";
}
export const requestLang = (c) => (c.req.query("lang") === "ar" ? "ar" : "en");

/** Public addresses of both sites. */
export function origins(c) {
  if (ROOT_DOMAIN) return { ai: `https://ai.${ROOT_DOMAIN}`, trading: `https://trading.${ROOT_DOMAIN}` };
  const proto = c.req.header("x-forwarded-proto") || "http";
  const here = `${proto}://${c.req.header("host") || "localhost"}`;
  return { ai: here, trading: here };
}

// ---------- preload hints from the Vite manifest ----------
function preloadsFor() {
  const out = { ai: { en: "", ar: "" }, trading: { en: "", ar: "" } };
  if (!existsSync("./dist/.vite/manifest.json")) return out;
  const man = JSON.parse(readFileSync("./dist/.vite/manifest.json", "utf8"));
  const entry = man["index.html"];
  const already = new Set([entry?.file, ...(entry?.imports ?? []).map((k) => man[k]?.file)]);
  const collect = (key, files = new Set(), css = new Set()) => {
    const m = man[key];
    if (!m || files.has(m.file)) return { files, css };
    files.add(m.file);
    (m.css ?? []).forEach((f) => css.add(f));
    (m.imports ?? []).forEach((k) => collect(k, files, css));
    return { files, css };
  };
  // The main text font of each language: IBM Plex Sans (Latin) on English pages, IBM Plex Sans Arabic on Arabic pages
  // (Arabic pages don't use Plex Sans 400, so preloading it there would only waste bytes).
  const fontTag = (pattern) => {
    let file = null;
    try {
      file = readdirSync("./dist/assets").find((f) => pattern.test(f));
    } catch {
      /* no build yet */
    }
    return file ? `<link rel="preload" href="/assets/${file}" as="font" type="font/woff2" crossorigin />` : "";
  };
  const fonts = {
    en: fontTag(/^ibm-plex-sans-latin-400-normal.*\.woff2$/),
    ar: fontTag(/^ibm-plex-sans-arabic-arabic-400-normal.*\.woff2$/),
  };
  for (const [site, key] of [
    ["ai", "src/pages/ai/AiSite.tsx"],
    ["trading", "src/pages/trading/TradingSite.tsx"],
  ]) {
    const { files, css } = collect(key);
    const code =
      [...files].filter((f) => !already.has(f)).map((f) => `<link rel="modulepreload" href="/${f}" />`).join("") +
      [...css].map((f) => `<link rel="stylesheet" href="/${f}" />`).join("");
    out[site] = { en: fonts.en + code, ar: fonts.ar + code };
  }
  return out;
}

/** Ownership tags for Google Search Console and Bing Webmaster Tools, from Settings. Accepts the code or the whole tag. */
// The Bing code is public (it sits in every page's HTML), so it ships as a default; a value saved in Settings wins.
const VERIFY = [
  ["google_site_verification", "google-site-verification", ""],
  ["bing_site_verification", "msvalidate.01", "8DF08099A10C653035877B8F1DDE34BD"],
];
function verificationTags() {
  const s = getSettings();
  return VERIFY.map(([key, name, fallback]) => {
    const raw = String(s[key] || fallback).trim();
    const code = raw.match(/content=["']([^"']+)["']/)?.[1] ?? raw;
    return /^[\w-]{8,120}$/.test(code) ? `<meta name="${name}" content="${code}" />` : "";
  }).join("");
}

/**
 * Content-Security-Policy for the pages, sent as Report-Only for now (violations go to /api/csp-report).
 * Inline scripts must carry this page's nonce. Outside hosts: TradingView's widgets (script + frames). Live prices
 * come through this server (/api/market), so pages connect to nowhere else. Bot images can be any https:// address set in the admin.
 */
export function contentSecurityPolicy(nonce) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' https://s3.tradingview.com`,
    // React and the TradingView widgets set inline styles
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-src https://*.tradingview.com https://*.tradingview-widget.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "report-uri /api/csp-report",
  ].join("; ");
}

/** Gives every inline <script> in the page the nonce. Scripts with src= are covered by 'self'. */
const withNonce = (html, nonce) => html.replace(/<script(?![^>]*\ssrc=)/g, `<script nonce="${nonce}"`);

/**
 * @param indexHtml the built dist/index.html
 * @param publicConfig () => the same object /api/public/config returns
 */
export function createPageRenderer(indexHtml, publicConfig) {
  const preloads = preloadsFor();
  const base = indexHtml
    .replace(/<title>[\s\S]*?<\/title>\s*/, "")
    .replace(/<meta name="description"[^>]*>\s*/, "");

  return (c) => {
    const nonce = randomBytes(16).toString("base64");
    c.header("Content-Security-Policy-Report-Only", contentSecurityPolicy(nonce));
    const path = c.req.path;
    if (path.startsWith("/admin")) {
      // robots.txt lets crawlers in here on purpose: they must read this to drop /admin from search results
      c.header("X-Robots-Tag", "noindex, nofollow");
      return c.html(withNonce(base.replace("</head>", `<title>AlgoQuant Admin</title><meta name="robots" content="noindex, nofollow" /></head>`), nonce));
    }
    const site = requestSite(c);
    const lang = requestLang(c);
    const cfg = publicConfig();
    const inline = `<script>window.__AQ_CONFIG__=${JSON.stringify(cfg).replace(/</g, "\\u003c")}</script>`;
    if (!seo) return c.html(withNonce(base.replace("</head>", `${inline}</head>`), nonce));
    const page = seo.renderPage({ site, path, lang, origins: origins(c), cfg });
    const html = base
      .replace(/<html lang="en" dir="ltr">/, `<html lang="${page.lang}" dir="${page.dir}">`)
      .replace("</head>", `    ${page.head}${verificationTags()}\n    ${preloads[site][lang]}\n    ${inline}\n  </head>`)
      .replace('<div id="root"></div>', `<div id="root">${page.body}</div>`);
    // HTML changes with prices and bots, so let browsers check back but allow a short shared cache
    c.header("Cache-Control", "public, max-age=0, s-maxage=60");
    return c.html(withNonce(html, nonce), page.status);
  };
}

export const seoFiles = {
  robots: (c) => c.text(seo ? seo.robots(origins(c)[requestSite(c)]) : "User-agent: *\nAllow: /\n"),
  sitemap: (c) => {
    if (!seo) return c.notFound();
    c.header("Content-Type", "application/xml; charset=utf-8");
    // each page's real last-modified date (server/indexing.mjs updates it only when the page's content changes)
    const site = requestSite(c);
    return c.body(seo.sitemap(site, origins(c)[site], (path, lang) => lastmodOf(site, path, lang)));
  },
  llms: (c, publicConfig) => (seo ? c.text(seo.llmsTxt(requestSite(c), origins(c), publicConfig())) : c.notFound()),
};
