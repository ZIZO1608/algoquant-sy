import { useLayoutEffect } from "react";
import { detectSite, rootDomain } from "../../lib/site";
import type { Role } from "./nav";

/** Whose sign-in page this address shows: trading.… is the trading admin's, ai.… the AI admin's. The owner signs in on either. */
export const signInSite = detectSite;

/** The admin's own address for a site, in full, to send to the person who manages it. */
export function adminUrl(site: "trading" | "ai") {
  const { hostname, origin, port, protocol } = window.location;
  return /^(localhost|127\.)/.test(hostname) ? `${origin}/admin?site=${site}` : `${protocol}//${site}.${rootDomain()}${port ? `:${port}` : ""}/admin`;
}

/** Colours the page for this admin (the sets are in src/index.css), and gives the public site its own back afterwards. */
export function useLook(look: Role) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const before = bar?.content;
    root.dataset.admin = look;
    if (bar) bar.content = `rgb(${getComputedStyle(root).getPropertyValue("--ink").trim().split(/\s+/).join(", ")})`;
    return () => {
      delete root.dataset.admin;
      if (bar && before) bar.content = before;
    };
  }, [look]);
}
