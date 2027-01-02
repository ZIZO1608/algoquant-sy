// Server-only: built with `vite build --ssr` into dist-seo/render.js and used by server/index.mjs.
// It writes the head tags and a plain-HTML copy of each page, so search engines, AI assistants
// (ChatGPT, Claude, Perplexity) and link previews (WhatsApp, Facebook) can read the site without JavaScript.
import { TRADING_SOCIAL } from "../content/social";
import { agents, core, launch, reach, serviceGroups, socialPoints, steps, type Item } from "../content/ai";
import { realProjects } from "../content/projects";
import { faq, journey, orbexSteps, partnerPoints, riskLine } from "../content/trading";
import { INDICATORS, INSTRUMENTS, studyNote } from "../content/indicators";
import { LEGAL_UPDATED, privacySections, termsSections } from "../content/legal";
import { l, type L, type Lang } from "../lib/i18n";
import { PAGES, pageMeta, type SeoSite } from "./pages";
import { privateTitle } from "./titles";

export type SeoBot = {
  id: number;
  name: string;
  platform: string;
  market: string;
  desc_en: string;
  desc_ar: string;
  profit_pct: number | null;
  win_rate: number | null;
  max_dd: number | null;
  results_period: string;
};
export type SeoService = { id: number; category: string; title_en: string; title_ar: string; tag_en: string; tag_ar: string; desc_en: string; desc_ar: string };
export type SeoConfig = {
  whatsapp: string;
  email: string;
  instagram: string;
  bots: SeoBot[];
  prices: Record<string, { value_en: string; value_ar: string }>;
  services: SeoService[];
  legal?: { entity: string; law: string };
};
/** origins: where each site lives, e.g. { ai: "https://ai.algoquant-sy.com", trading: "https://trading.algoquant-sy.com" } */
export type SeoInput = { site: SeoSite; path: string; lang: Lang; origins: Record<SeoSite, string>; cfg: SeoConfig };

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const tr = (x: L, lang: Lang) => (lang === "ar" ? x.ar || x.en : x.en || x.ar);
const pick = (en: string, ar: string, lang: Lang) => (lang === "ar" ? ar || en : en || ar);
/** Arabic pages live at the same path with ?lang=ar. */
/** A page address in a language. A #fragment stays at the end (/agents?lang=ar#agent_dine). */
const href = (path: string, lang: Lang) => {
  if (lang !== "ar") return path;
  const [page, hash] = path.split("#");
  return `${page}?lang=ar${hash ? `#${hash}` : ""}`;
};
const json = (o: unknown) => JSON.stringify(o).replace(/</g, "\\u003c");

const SITE_NAME: Record<SeoSite, L> = { ai: l("AlgoQuant AI", "AlgoQuant للذكاء الاصطناعي"), trading: l("AlgoQuant Trading", "AlgoQuant للتداول") };
const CATEGORY_ITEMS: Record<string, Item[]> = { "/agents": agents, "/systems": core, "/websites": launch, "/automations": reach };

// ---------- content ----------
const priceOf = (cfg: SeoConfig, key: string, lang: Lang) => {
  const p = cfg.prices[key];
  return p ? pick(p.value_en, p.value_ar, lang) : "";
};
const fromText = (v: string, lang: Lang) => (v ? (lang === "ar" ? `يبدأ من ${v}` : `From ${v}`) : lang === "ar" ? "السعر حسب الطلب" : "Price on request");

type Entry = { key: string; name: string; tag: string; desc: string; price: string };
function entriesFor(path: string, cfg: SeoConfig, lang: Lang): Entry[] {
  const built = (CATEGORY_ITEMS[path] ?? []).map((i) => ({
    key: i.key,
    name: tr(i.name, lang),
    tag: i.tag ? tr(i.tag, lang) : "",
    desc: tr(i.desc, lang),
    price: priceOf(cfg, i.key, lang),
  }));
  if (path === "/automations")
    built.push({ key: "social_agent", name: "Social Agent", tag: "", desc: socialPoints.map((p) => tr(p, lang)).join(". ") + ".", price: priceOf(cfg, "social_agent", lang) });
  const added = cfg.services
    .filter((s) => `/${s.category}` === path)
    .map((s) => ({
      key: `svc_${s.id}`,
      name: pick(s.title_en, s.title_ar, lang),
      tag: pick(s.tag_en, s.tag_ar, lang),
      desc: pick(s.desc_en, s.desc_ar, lang),
      price: priceOf(cfg, `svc_${s.id}`, lang),
    }));
  return [...built, ...added];
}

const list = (items: string[]) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;

function aiSections(path: string, cfg: SeoConfig, lang: Lang): string {
  const t = (x: L) => tr(x, lang);
  if (path === "/") {
    // the same sections, in the same order, as the visible home page (src/pages/ai/AiSite.tsx → Home)
    const steps5 = `<section><h2>${esc(lang === "ar" ? "من أول اتصال للإطلاق" : "From first call to launch")}</h2><ol>${steps
      .map((s) => `<li><strong>${esc(t(s.name))}</strong>: ${esc(t(s.desc))}</li>`)
      .join("")}</ol></section>`;
    return [
      `<p>${esc(lang === "ar" ? "عربي وإنكليزي · واتساب، إنستغرام، ويب · من حلب" : "Arabic & English · WhatsApp, Instagram, web · From Aleppo")}</p>`,
      `<section><h2>${esc(lang === "ar" ? "شو منبني" : "What we build")}</h2>${list(
        serviceGroups.map((g) => `<a href="${href(g.to, lang)}">${esc(t(g.label))}</a>: ${esc(t(g.desc))}`),
      )}</section>`,
      `<section><h2>${esc(lang === "ar" ? "وكيل لنوع شغلك" : "An agent for your kind of business")}</h2>${list(
        agents.map((a) => `<a href="${href(`/agents#${a.key}`, lang)}"><strong>${esc(t(a.name))}</strong></a> (${esc(a.tag ? t(a.tag) : "")}): ${esc(t(a.desc))}`),
      )}</section>`,
      // only real projects: placeholders never reach search engines
      realProjects.length
        ? `<section><h2>${esc(lang === "ar" ? "من شغلنا" : "Our work")}</h2>${list(
            realProjects.slice(0, 6).map((p) => `<strong>${esc(t(p.title))}</strong> (${esc(t(p.type))}, ${esc(p.client)}): ${esc(t(p.summary))}`),
          )}</section>`
        : "",
      steps5,
      `<section><h2>${esc(lang === "ar" ? "شو أول شغلة بدك ترتاح منها؟" : "What would you hand off first?")}</h2><p>${esc(
        lang === "ar" ? "حجوزات، جرد، رسائل. منرد خلال يوم عمل بخطة وسعر." : "Bookings, stock counts, DMs. We reply within one working day with a plan and a price.",
      )}</p><p><a href="${href("/contact", lang)}">${esc(lang === "ar" ? "اطلب عرض سعر" : "Get a quote")}</a></p></section>`,
    ].join("");
  }
  if (path === "/contact") {
    const rows = [
      cfg.whatsapp && `WhatsApp: <a href="https://wa.me/${esc(cfg.whatsapp.replace(/\D/g, ""))}">${esc(cfg.whatsapp)}</a>`,
      cfg.email && `Email: <a href="mailto:${esc(cfg.email)}">${esc(cfg.email)}</a>`,
    ].filter(Boolean) as string[];
    // what a quote can cover, with a link to each service page (the form itself only exists in the app)
    const services = list(serviceGroups.map((g) => `<a href="${href(g.to, lang)}">${esc(t(g.label))}</a>: ${esc(t(g.desc))}`));
    return (
      `<section><h2>${esc(lang === "ar" ? "شو فينا نسعّرلك" : "What we can quote for")}</h2>${services}</section>` +
      `<section><h2>${esc(lang === "ar" ? "كيف منشتغل" : "How we work")}</h2><ol>${steps.map((s) => `<li><strong>${esc(t(s.name))}</strong>: ${esc(t(s.desc))}</li>`).join("")}</ol></section>` +
      `<section><h2>${esc(lang === "ar" ? "تواصل معنا" : "Contact us")}</h2>${list(rows)}</section>`
    );
  }
  const items = entriesFor(path, cfg, lang);
  return `<section>${items
    .map(
      (e) =>
        `<article id="${esc(e.key)}"><h2>${esc(e.name)}</h2>${e.tag ? `<p><em>${esc(e.tag)}</em></p>` : ""}<p>${esc(e.desc)}</p><p>${esc(fromText(e.price, lang))}</p><p><a href="${href(
          `/contact`,
          lang,
        )}">${esc(lang === "ar" ? "اطلب عرض سعر" : "Get a quote")}</a></p></article>`,
    )
    .join("")}</section>`;
}

const botStats = (b: SeoBot, lang: Lang) => {
  if (b.profit_pct == null) return "";
  const parts = [
    `${lang === "ar" ? "الربح" : "Profit"} ${b.profit_pct > 0 ? "+" : ""}${b.profit_pct}%`,
    b.win_rate != null && `${lang === "ar" ? "نسبة الربح" : "Win rate"} ${b.win_rate}%`,
    b.max_dd != null && `${lang === "ar" ? "أقصى تراجع" : "Max drawdown"} ${b.max_dd}%`,
  ].filter(Boolean);
  const period = b.results_period ? ` (${b.results_period})` : "";
  return `<p>${esc(parts.join(" · "))}${esc(period)}. ${esc(lang === "ar" ? "نتائج سابقة، مو وعد." : "Past results, not a promise.")}</p>`;
};

function tradingSections(path: string, cfg: SeoConfig, lang: Lang): string {
  const t = (x: L) => tr(x, lang);
  const risk = `<p><small>${esc(t(riskLine))}</small></p>`;
  if (path === "/")
    return (
      `<section><h2>${esc(lang === "ar" ? "من أول نظرة لأول صفقة" : "From first look to first trade")}</h2><ol>${journey
        .map((s) => `<li><a href="${href(s.to, lang)}">${esc(t(s.title))}</a>: ${esc(t(s.desc))}</li>`)
        .join("")}</ol></section>` +
      `<section><h2>${esc(lang === "ar" ? "بالشراكة مع Orbex" : "Powered by Orbex")}</h2>${list(partnerPoints.map((p) => `<strong>${esc(t(p.v))}</strong>: ${esc(t(p.d))}`))}</section>` +
      risk
    );
  if (path === "/indicators")
    return (
      `<section><h2>${esc(lang === "ar" ? "المؤشرات المدروسة" : "Indicators tested")}</h2>${list(INDICATORS.map((i) => `<a href="${href(`/indicators/${i.id}`, lang)}"><strong>${esc(t(i.name))}</strong></a>: ${esc(t(i.rule))}`))}</section>` +
      `<section><h2>${esc(lang === "ar" ? "الأسواق" : "Markets")}</h2><p>${esc(INSTRUMENTS.map((i) => t(i.name)).join(" · "))}</p></section>` +
      `<section><h2>${esc(lang === "ar" ? "كيف بتنحسب النتائج" : "How results are calculated")}</h2><p>${esc(t(studyNote))}</p></section>` +
      risk
    );
  if (path.startsWith("/indicators/"))
    return (
      `<section><h2>${esc(lang === "ar" ? "اختبره على" : "Test it on")}</h2><p>${esc(INSTRUMENTS.map((i) => t(i.name)).join(" · "))}</p></section>` +
      `<section><p>${esc(
        lang === "ar"
          ? "منجرّب إعدادات كتير على أول 70% من الأسعار، وبعدها منشغّل الفائز على آخر 30% اللي ما شافها. وإذا ما نجح، منقول إنه ما نجح."
          : "We try many settings on the first 70% of the prices, then run the winner on the last 30%, which it never saw. If it doesn't hold up, we say so.",
      )}</p><p><a href="${href("/indicators", lang)}">${esc(lang === "ar" ? "كل المؤشرات" : "All indicators")}</a></p></section>` +
      risk
    );
  if (path === "/markets")
    return `<section>${list([
      esc(lang === "ar" ? "شارت مباشر للذهب (XAUUSD) والعملات والمؤشرات والكريبتو" : "Live chart for gold (XAUUSD), forex, indices and crypto"),
      esc(lang === "ar" ? "خريطة حرارية للعملات: EUR، USD، JPY، GBP، CHF، AUD، CAD" : "Currency heatmap: EUR, USD, JPY, GBP, CHF, AUD, CAD"),
      esc(lang === "ar" ? "التقويم الاقتصادي للأحداث المهمة" : "Economic calendar of high-impact events"),
    ])}</section>${risk}`;
  if (path === "/bots") {
    const bots = cfg.bots.length
      ? cfg.bots
          .map(
            (b) =>
              `<article><h2>${esc(b.name)}</h2><p>${esc(b.platform === "MQL4" ? "MetaTrader 4 (MQL4)" : "MetaTrader 5 (MQL5)")}${b.market ? ` · ${esc(b.market)}` : ""}</p><p>${esc(
                pick(b.desc_en, b.desc_ar, lang),
              )}</p>${botStats(b, lang)}</article>`,
          )
          .join("")
      : `<p>${esc(lang === "ar" ? "بوتات جديدة جايّة قريباً." : "New bots are coming soon.")}</p>`;
    return `<section>${bots}</section>${risk}`;
  }
  if (path === "/orbex")
    return `<section><ol>${orbexSteps.map((s) => `<li><strong>${esc(t(s.title))}</strong>: ${esc(t(s.desc))}</li>`).join("")}</ol><p>${esc(
      lang === "ar"
        ? "خدمات Orbex ممكن ما تكون متاحة بكل الدول. Orbex بتتحقّق من الأهلية وقت التسجيل."
        : "Orbex services may not be available in every country. Orbex checks eligibility during registration.",
    )}</p></section>${risk}`;
  if (path === "/opportunities")
    return (
      `<section><h2>${esc(lang === "ar" ? "الأسواق اللي منفحصها" : "Markets we check")}</h2><p>${esc(INSTRUMENTS.map((i) => t(i.name)).join(" · "))}</p></section>` +
      `<section><h2>${esc(lang === "ar" ? "كيف بتطلع الفرصة" : "How an opportunity appears")}</h2><p>${esc(t(studyNote))}</p></section>` +
      `<section><h2>${esc(lang === "ar" ? "افهم السوق اليوم" : "Understand the market today")}</h2><p>${esc(
        lang === "ar"
          ? "العملات والمعادن والنفط والمؤشرات والكريبتو بكلام بسيط، مرتين باليوم. الأرقام من أسعار حقيقية ومؤشرات مختبرة."
          : "Forex, metals, oil, indices and crypto in plain words, updated twice a day. The numbers come from real prices and tested indicators.",
      )}</p></section>` +
      risk
    );
  if (path === "/terms" || path === "/privacy") {
    const who = { entity: cfg.legal?.entity ?? "", law: cfg.legal?.law ?? "", email: cfg.email };
    return `<p>${LEGAL_UPDATED}</p>${(path === "/terms" ? termsSections(who) : privacySections(who)).map((s) => `<section><h2>${esc(t(s.h))}</h2>${s.p.map((p) => `<p>${esc(t(p))}</p>`).join("")}</section>`).join("")}`;
  }
  if (path === "/risk")
    return `<section>${faq.map((f) => `<h2>${esc(t(f.q))}</h2><p>${esc(t(f.a))}</p>`).join("")}</section>`;
  return "";
}

// ---------- structured data (schema.org) ----------
const money = (v: string) => {
  const m = v.match(/\$\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*\$/);
  const n = m ? Number((m[1] || m[2]).replace(/,/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : null;
};

// where the services are offered, in the page's language
const areaServed = (lang: Lang) => [
  { "@type": "Country", name: lang === "ar" ? "سوريا" : "Syria" },
  { "@type": "City", name: lang === "ar" ? "حلب" : "Aleppo" },
];

function structuredData(input: SeoInput, url: string): object[] {
  const { site, path, lang, origins, cfg } = input;
  const meta = pageMeta(site, path)!;
  const home = origins[site]; // each site stands alone: the trading pages never point at the AI site
  const org = `${home}/#org`;
  const ig = cfg.instagram ? (cfg.instagram.startsWith("http") ? cfg.instagram : `https://instagram.com/${cfg.instagram.replace("@", "")}`) : null;
  const sameAs = [...(ig ? [ig] : []), ...(site === "trading" ? TRADING_SOCIAL.map((s) => s.url) : [])];
  const graph: object[] = [
    {
      "@type": "Organization",
      "@id": org,
      name: "AlgoQuant",
      url: home,
      logo: `${home}/brand/algoquant-icon.png`,
      email: cfg.email || undefined,
      ...(sameAs.length ? { sameAs } : {}),
      areaServed: areaServed(lang),
      contactPoint: cfg.whatsapp
        ? [{ "@type": "ContactPoint", telephone: cfg.whatsapp, contactType: "customer service", areaServed: "SY", availableLanguage: ["Arabic", "English"] }]
        : undefined,
    },
    {
      "@type": "WebSite",
      "@id": `${origins[site]}/#website`,
      name: tr(SITE_NAME[site], lang),
      url: origins[site],
      inLanguage: ["en", "ar"],
      publisher: { "@id": org },
    },
    {
      "@type": path === "/risk" ? "FAQPage" : "WebPage",
      "@id": `${url}#page`,
      url,
      name: tr(meta.title, lang),
      description: tr(meta.desc, lang),
      inLanguage: lang,
      isPartOf: { "@id": `${origins[site]}/#website` },
      ...(path === "/risk"
        ? { mainEntity: faq.map((f) => ({ "@type": "Question", name: tr(f.q, lang), acceptedAnswer: { "@type": "Answer", text: tr(f.a, lang) } })) }
        : {}),
    },
  ];
  if (path !== "/")
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: tr(PAGES[site]["/"].crumb, lang), item: `${origins[site]}${href("/", lang)}` },
        { "@type": "ListItem", position: 2, name: tr(meta.crumb, lang), item: url },
      ],
    });
  if (site === "ai" && CATEGORY_ITEMS[path]) {
    // the page itself is one service (e.g. "Business systems"); the list below holds each offer in it
    graph.push({
      "@type": "Service",
      "@id": `${url}#service`,
      name: tr(meta.crumb, lang),
      serviceType: tr(meta.crumb, lang),
      description: tr(meta.desc, lang),
      url,
      provider: { "@id": org },
      areaServed: areaServed(lang),
      availableChannel: { "@type": "ServiceChannel", serviceUrl: `${origins.ai}${href("/contact", lang)}` },
    });
    graph.push({
      "@type": "ItemList",
      name: tr(meta.h1, lang),
      itemListElement: entriesFor(path, cfg, lang).map((e, i) => {
        const n = money(cfg.prices[e.key]?.value_en || "");
        return {
          "@type": "ListItem",
          position: i + 1,
          item: {
            "@type": "Service",
            name: e.name,
            description: e.desc,
            provider: { "@id": org },
            areaServed: areaServed(lang),
            ...(n ? { offers: { "@type": "Offer", price: n, priceCurrency: "USD", description: cfg.prices[e.key]?.value_en } } : {}),
          },
        };
      }),
    });
  }
  if (site === "trading" && path === "/bots" && cfg.bots.length) {
    graph.push({
      "@type": "ItemList",
      name: tr(meta.h1, lang),
      itemListElement: cfg.bots.map((b, i) => ({
        "@type": "ListItem",
        position: i + 1,
        item: {
          "@type": "SoftwareApplication",
          name: b.name,
          applicationCategory: "FinanceApplication",
          operatingSystem: b.platform === "MQL4" ? "MetaTrader 4" : "MetaTrader 5",
          description: pick(b.desc_en, b.desc_ar, lang),
          publisher: { "@id": org },
        },
      })),
    });
  }
  return graph;
}

// ---------- page ----------
export type SeoPage = { status: 200 | 404; lang: Lang; dir: "ltr" | "rtl"; head: string; body: string };

export function renderPage(input: SeoInput): SeoPage {
  const { site, lang, origins } = input;
  const known = pageMeta(site, input.path);
  // a visitor's own page (desk, MetaTrader link, a developer's bot): it exists, but search engines stay out
  const own = !known && site === "trading" ? privateTitle(input.path) : null;
  // unknown addresses show the home page in the app, but tell search engines they don't exist
  const path = known ? (input.path.length > 1 ? input.path.replace(/\/+$/, "") : "/") : "/";
  const meta = known ?? PAGES[site]["/"];
  const origin = origins[site];
  const url = `${origin}${href(path, lang)}`;
  const title = tr(own ?? meta.title, lang);
  const desc = tr(meta.desc, lang);
  // bump v= when a share image changes, so WhatsApp, Facebook and X fetch the new one
  const image = `${origin}/og/${site}.png?v=2`;

  const head = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}" />`,
    known ? `<link rel="canonical" href="${esc(url)}" />` : `<meta name="robots" content="noindex" />`,
    known && `<link rel="alternate" hreflang="en" href="${esc(`${origin}${path}`)}" />`,
    known && `<link rel="alternate" hreflang="ar" href="${esc(`${origin}${href(path, "ar")}`)}" />`,
    known && `<link rel="alternate" hreflang="x-default" href="${esc(`${origin}${path}`)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="AlgoQuant" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(desc)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(image)}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:locale" content="${lang === "ar" ? "ar_AR" : "en_US"}" />`,
    `<meta property="og:locale:alternate" content="${lang === "ar" ? "en_US" : "ar_AR"}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(title)}" />`,
    `<meta name="twitter:description" content="${esc(desc)}" />`,
    `<meta name="twitter:image" content="${esc(image)}" />`,
    known && `<script type="application/ld+json">${json({ "@context": "https://schema.org", "@graph": structuredData({ ...input, path }, url) })}</script>`,
  ]
    .filter(Boolean)
    .join("\n    ");

  const nav = Object.entries(PAGES[site])
    .map(([p, m]) => `<li><a href="${href(p, lang)}">${esc(tr(m.crumb, lang))}</a></li>`)
    .join("");
  const other: SeoSite = site === "ai" ? "trading" : "ai";
  const sections = site === "ai" ? aiSections(path, input.cfg, lang) : tradingSections(path, input.cfg, lang);
  // Visually hidden: the app replaces it as soon as it starts. Crawlers that don't run JavaScript read it.
  const body = `<div id="seo-content" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap">
<header><p>AlgoQuant</p><nav><ul>${nav}${site === "ai" ? `<li><a href="${esc(`${origins[other]}${href("/", lang)}`)}">${esc(tr(SITE_NAME[other], lang))}</a></li>` : ""}</ul></nav></header>
<main><h1>${esc(tr(meta.h1, lang))}</h1><p>${esc(tr(meta.lead, lang))}</p>${sections}</main>
<footer><p>${esc(site === "trading" ? (lang === "ar" ? "AlgoQuant · بالشراكة مع Orbex" : "AlgoQuant · Powered by Orbex") : "AlgoQuant")}</p><p><a href="${esc(
    `${origin}${href(path, lang === "ar" ? "en" : "ar")}`,
  )}">${lang === "ar" ? "English" : "العربية"}</a></p></footer>
</div>`;
  return { status: known || own ? 200 : 404, lang, dir: lang === "ar" ? "rtl" : "ltr", head, body };
}

/** Every public address of a site, in both languages, for IndexNow. */
export const allUrls = (site: SeoSite, origin: string): string[] =>
  Object.keys(PAGES[site]).flatMap((p) => [`${origin}${p}`, `${origin}${href(p, "ar")}`]);

// ---------- sitemap, robots, llms.txt ----------
/** Every public page of a site as { path, lang }, in sitemap order. */
export const allPages = (site: SeoSite): { path: string; lang: Lang }[] =>
  Object.keys(PAGES[site]).flatMap((path) => (["en", "ar"] as Lang[]).map((lang) => ({ path, lang })));

/** lastmod: one date for every URL, or a function giving each page's own date (server/indexing.mjs keeps them). */
export function sitemap(site: SeoSite, origin: string, lastmod: string | ((path: string, lang: Lang) => string)): string {
  const dateOf = typeof lastmod === "function" ? lastmod : () => lastmod;
  const urls = Object.keys(PAGES[site])
    .map((p) => {
      const alt = (["en", "ar"] as Lang[])
        .map((lg) => `<xhtml:link rel="alternate" hreflang="${lg}" href="${esc(`${origin}${href(p, lg)}`)}"/>`)
        .join("");
      return (["en", "ar"] as Lang[])
        .map((lg) => `<url><loc>${esc(`${origin}${href(p, lg)}`)}</loc><lastmod>${dateOf(p, lg)}</lastmod>${alt}<xhtml:link rel="alternate" hreflang="x-default" href="${esc(`${origin}${p}`)}"/></url>`)
        .join("");
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls}\n</urlset>\n`;
}

export function robots(origin: string): string {
  return [
    "# Search engines and AI assistants are welcome on the public pages.",
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /go/",
    "",
    `Sitemap: ${origin}/sitemap.xml`,
    "",
  ].join("\n");
}

/** A plain summary for AI assistants (the llms.txt convention). */
export function llmsTxt(site: SeoSite, origins: Record<SeoSite, string>, cfg: SeoConfig): string {
  const origin = origins[site];
  const lines: string[] = [];
  const lang: Lang = "en";
  if (site === "ai") {
    lines.push(
      "# AlgoQuant AI",
      "",
      "> AlgoQuant builds AI agents, business systems (CRM, ERP, POS), websites and messaging automations. The agents answer customers in Arabic (including local dialects) and English on WhatsApp, Instagram, Facebook and websites.",
      "",
      "Every page is also available in Arabic by adding ?lang=ar to the address.",
      "",
      "## Pages",
    );
    for (const [p, m] of Object.entries(PAGES.ai)) lines.push(`- [${tr(m.crumb, lang)}](${origin}${p}): ${tr(m.desc, lang)}`);
    for (const path of Object.keys(CATEGORY_ITEMS)) {
      lines.push("", `## ${tr(PAGES.ai[path].crumb, lang)}`);
      for (const e of entriesFor(path, cfg, lang)) lines.push(`- ${e.name}${e.tag ? ` (${e.tag})` : ""}: ${e.desc} ${fromText(e.price, lang)}.`);
    }
    lines.push("", "## Contact", cfg.whatsapp ? `- WhatsApp: ${cfg.whatsapp}` : "", cfg.email ? `- Email: ${cfg.email}` : "", `- Quote form: ${origin}/contact`);
  } else {
    lines.push(
      "# AlgoQuant Trading",
      "",
      "> AlgoQuant Trading offers an Indicator Lab (the best tested setting of Moving Average, MACD, RSI, Bollinger, Stochastic and Fibonacci for gold, forex, oil, indices and crypto, recalculated daily), live market charts, ready-made MetaTrader bots (Expert Advisors for MT4 and MT5) and account opening with its broker partner Orbex. AlgoQuant does not hold client money and does not give financial advice.",
      "",
      "Every page is also available in Arabic by adding ?lang=ar to the address.",
      "",
      "## Pages",
    );
    for (const [p, m] of Object.entries(PAGES.trading)) lines.push(`- [${tr(m.crumb, lang)}](${origin}${p}): ${tr(m.desc, lang)}`);
    if (cfg.bots.length) {
      lines.push("", "## Bots in the Bot Vault");
      for (const b of cfg.bots)
        lines.push(`- ${b.name} (${b.platform === "MQL4" ? "MetaTrader 4" : "MetaTrader 5"}${b.market ? `, ${b.market}` : ""}): ${b.desc_en || b.desc_ar}`);
    }
    lines.push("", "## FAQ");
    for (const f of faq) lines.push(`- ${f.q.en} ${f.a.en}`);
    lines.push("", `Risk warning: ${riskLine.en}`);
  }
  if (site === "ai") lines.push("", `Other AlgoQuant site: ${origins.trading}`);
  lines.push("");
  return lines.filter((x, i, a) => !(x === "" && a[i - 1] === "")).join("\n");
}
