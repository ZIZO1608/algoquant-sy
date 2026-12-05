export type Site = "hub" | "ai" | "trading";

const host = () => window.location.hostname.toLowerCase();
const isLocal = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host()) || host().endsWith(".local");

/** Which of the three sites this hostname serves. On localhost use ?site=ai|trading. */
export function detectSite(): Site {
  const h = host();
  if (h.startsWith("ai.")) return "ai";
  if (h.startsWith("trading.")) return "trading";
  if (isLocal()) {
    const q = new URLSearchParams(window.location.search).get("site");
    if (q === "ai" || q === "trading" || q === "hub") sessionStorage.setItem("aq_site", q);
    const saved = sessionStorage.getItem("aq_site");
    if (saved === "ai" || saved === "trading") return saved;
  }
  return "hub";
}

/** The main domain, e.g. algoquant-sy.com, worked out from the current host. */
export function rootDomain(): string {
  return host().replace(/^(ai|trading|www)\./, "");
}

/** Link to a page on any of the three sites. Same-site links stay relative. */
export function siteHref(target: Site, path = "/", current: Site = detectSite()): string {
  if (target === current) return path;
  if (isLocal()) return `${path}${path.includes("?") ? "&" : "?"}site=${target}`;
  const sub = target === "hub" ? "" : `${target}.`;
  return `${window.location.protocol}//${sub}${rootDomain()}${window.location.port ? `:${window.location.port}` : ""}${path}`;
}
