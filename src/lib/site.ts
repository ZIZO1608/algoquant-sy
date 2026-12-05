/** "hub" is kept only so old links and chat tokens still resolve; it now means the AI site. */
export type Site = "hub" | "ai" | "trading";
type RealSite = Exclude<Site, "hub">;

const host = () => window.location.hostname.toLowerCase();
const isLocal = () => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host()) || host().endsWith(".local");
const real = (s: Site): RealSite => (s === "hub" ? "ai" : s);

/** Which site this hostname serves. On localhost use ?site=ai|trading. Anything else shows the AI site. */
export function detectSite(): RealSite {
  const h = host();
  if (h.startsWith("trading.")) return "trading";
  if (h.startsWith("ai.")) return "ai";
  if (isLocal()) {
    const q = new URLSearchParams(window.location.search).get("site");
    if (q === "ai" || q === "trading") sessionStorage.setItem("aq_site", q);
    if (sessionStorage.getItem("aq_site") === "trading") return "trading";
  }
  return "ai";
}

/** The main domain, e.g. algoquant-sy.com, worked out from the current host. */
export function rootDomain(): string {
  return host().replace(/^(ai|trading|www)\./, "");
}

/** Link to a page on either site. Same-site links stay relative. */
export function siteHref(target: Site, path = "/", current: Site = detectSite()): string {
  const to = real(target);
  if (to === real(current)) return path;
  if (isLocal()) return `${path}${path.includes("?") ? "&" : "?"}site=${to}`;
  return `${window.location.protocol}//${to}.${rootDomain()}${window.location.port ? `:${window.location.port}` : ""}${path}`;
}
