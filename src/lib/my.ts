import { useSyncExternalStore } from "react";
import type { Style } from "./style";
import { currentSubscription } from "./push";
import { play } from "./sound";

// The visitor's desk: favourites, alerts and inbox, kept on our server behind a cookie (server/profile.mjs).
export type FavKind = "market" | "indicator" | "bot" | "opportunity";
export type Alert = {
  id: number;
  kind: "price" | "signal" | "opportunity";
  symbol: string;
  spec: { price?: number; dir?: "above" | "below"; tf?: string; ind?: string; k?: number; p?: number[]; src?: string; side?: string; label?: string; /** opportunity: only this trading style */ style?: Style };
  active: boolean;
  firedAt: string | null;
};
export type InboxItem = { id: number; title_en: string; title_ar: string; body_en: string; body_ar: string; url: string; read: number; created_at: string };
type Desk = { ready: boolean; favorites: string[]; alerts: Alert[]; inbox: InboxItem[]; push: boolean };

const EMPTY: Desk = { ready: false, favorites: [], alerts: [], inbox: [], push: false };
let desk: Desk = EMPTY;
const subs = new Set<() => void>();
let timer = 0;
const set = (patch: Partial<Desk>) => {
  desk = { ...desk, ...patch };
  subs.forEach((f) => f());
};

const lang = () => (document.documentElement.lang === "ar" ? "ar" : "en");
async function call(path: string, method = "GET", body?: object) {
  const r = await fetch(`/api/my/${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify({ ...body, lang: lang() }) : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (j.error === "sign_in") askSignIn();
    throw new Error(j.error || String(r.status));
  }
  return j;
}

/** Saving needs an account: the shell answers this with a window that offers to make one (SignInGate). */
export const SIGN_IN = "aq:sign-in";
export const askSignIn = () => window.dispatchEvent(new Event(SIGN_IN));

const unread = (d: Desk) => d.inbox.filter((x) => !x.read).length;
export async function loadDesk() {
  try {
    const before = desk.ready ? unread(desk) : null;
    set({ ...(await call("desk")), ready: true });
    if (before !== null && unread(desk) > before) play("alert");
  } catch {
    set({ ready: true });
  }
}

function subscribe(f: () => void) {
  subs.add(f);
  if (subs.size === 1) {
    if (!desk.ready) void loadDesk();
    // alerts that fire while the page is open show up without a reload
    timer = window.setInterval(() => document.visibilityState === "visible" && (desk.alerts.length || desk.inbox.length) && void loadDesk(), 60_000);
  }
  return () => {
    subs.delete(f);
    if (!subs.size) clearInterval(timer);
  };
}
const get = () => desk;
export const useDesk = () => useSyncExternalStore(subscribe, get, () => EMPTY);
export const useUnread = () => unread(useDesk());

/** The home board used to keep its stars in this browser only. They join the desk once there is an account. */
const OLD_STARS = "aq_favorites";
export async function moveOldStars() {
  let old: unknown = [];
  try {
    old = JSON.parse(localStorage.getItem(OLD_STARS) || "[]");
    localStorage.removeItem(OLD_STARS);
  } catch {
    /* nothing saved, or storage is blocked */
  }
  if (Array.isArray(old)) for (const ref of old.slice(0, 20)) await call("favorite", "POST", { kind: "market", ref: String(ref), on: true }).catch(() => null);
}

/** Favourites first; inside each half the list keeps the order it came in. */
export const favFirst = <T,>(list: T[], isFav: (x: T) => boolean) => [...list.filter(isFav), ...list.filter((x) => !isFav(x))];

/** Adds or removes a favourite right away and undoes it if the server refuses. */
export async function toggleFavorite(kind: FavKind, ref: string | number) {
  const id = `${kind}:${ref}`;
  const on = !desk.favorites.includes(id);
  const before = desk.favorites;
  set({ favorites: on ? [id, ...before] : before.filter((x) => x !== id) });
  play(on ? "save" : "remove");
  try {
    await call("favorite", "POST", { kind, ref: String(ref), on });
  } catch {
    set({ favorites: before });
  }
  return on;
}
export async function addAlert(a: { kind: Alert["kind"]; symbol: string; price?: number; dir?: string; tf?: string; ind?: string; k?: number; p?: number[]; src?: string; side?: string; style?: Style }) {
  set(await call("alerts", "POST", a));
  play("success");
  void linkPush();
}
export const removeAlert = async (id: number) => {
  set(await call(`alerts/${id}`, "DELETE"));
  play("remove");
};
export async function readInbox() {
  if (!unread(desk)) return;
  set({ inbox: desk.inbox.map((x) => ({ ...x, read: 1 })) });
  await call("inbox/read", "POST", {}).catch(() => null);
}
export const clearDesk = async () => set(await call("desk", "DELETE"));

/** If this browser gets our notifications, ties them to the desk so alerts reach the phone. */
export async function linkPush() {
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return false;
  const ok = await call("push", "POST", { endpoint: sub.endpoint }).then(() => true).catch(() => false);
  if (ok) set({ push: true });
  return ok;
}
