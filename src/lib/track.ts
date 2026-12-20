import type { Site } from "./site";

type Consent = "accepted" | "essential" | null;

const read = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};

export function getConsent(): Consent {
  const c = read("aq_consent");
  return c === "accepted" || c === "essential" ? c : null;
}

export function visitorId(): string {
  let id = read("aq_vid");
  if (!id) {
    id = crypto.randomUUID();
    write("aq_vid", id);
  }
  return id;
}

const device = () => (window.innerWidth < 768 ? "mobile" : window.innerWidth < 1100 ? "tablet" : "desktop");

/** A developer's private page address is its only key, so it never leaves the browser in an event. */
const safe = (s: string) => s.replace(/(\/submit\/t)\/[^?#]*/, "$1");

/** Sends an event. Personal details (visitor id, referrer, device, country) only go with consent. */
export function track(site: Site, type: string, path = window.location.pathname, meta?: unknown) {
  const consent = getConsent() === "accepted";
  const body = {
    consent,
    site,
    type,
    path: safe(path),
    lang: document.documentElement.lang,
    ...(consent ? { visitorId: visitorId(), ref: safe(document.referrer || ""), device: device(), meta } : {}),
  };
  const data = JSON.stringify(body);
  if (navigator.sendBeacon) navigator.sendBeacon("/api/track", new Blob([data], { type: "application/json" }));
  else fetch("/api/track", { method: "POST", headers: { "Content-Type": "application/json" }, body: data, keepalive: true });
}

export function setConsent(site: Site, value: Exclude<Consent, null>) {
  write("aq_consent", value);
  track(site, "consent", window.location.pathname, value);
  window.dispatchEvent(new Event("aq:consent"));
}

/** Link to the Orbex referral redirect, tagged so clicks are counted. */
export function orbexHref(site: Site, from: string) {
  const v = getConsent() === "accepted" ? visitorId() : "";
  return `/go/orbex?s=${site}&from=${encodeURIComponent(from)}${v ? `&v=${v}` : ""}`;
}

/** Props for any Orbex link (buttons and logos): the referral redirect, in a new tab so AlgoQuant stays open. */
export function orbexLink(site: Site, from: string) {
  return { href: orbexHref(site, from), target: "_blank", rel: "sponsored noopener" } as const;
}
