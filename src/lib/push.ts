/** Web Push helpers shared by the public sites (visitor alerts) and the admin (lead/chat alerts). */

export type PushState = "unsupported" | "needs-install" | "denied" | "off" | "on";

const ua = () => navigator.userAgent || "";
export const isIos = () => /iPad|iPhone|iPod/.test(ua()) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
export const isStandalone = () =>
  window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const isAndroid = () => /Android/.test(ua());
/** Opened inside another app (Facebook, Instagram, Telegram…), where notifications never work. */
export const inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Line\/|; wv\)/.test(ua());

/** Calls back when the answer may have changed: the visitor returns from the settings, or the browser reports a new permission. */
export function onPermissionChange(cb: () => void): () => void {
  const back = () => document.visibilityState === "visible" && cb();
  document.addEventListener("visibilitychange", back);
  window.addEventListener("focus", back);
  let status: PermissionStatus | null = null;
  let over = false;
  navigator.permissions
    ?.query({ name: "notifications" })
    .then((s) => {
      if (over) return;
      status = s;
      s.addEventListener("change", cb);
    })
    .catch(() => null);
  return () => {
    over = true;
    document.removeEventListener("visibilitychange", back);
    window.removeEventListener("focus", back);
    status?.removeEventListener("change", cb);
  };
}

export const pushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Registers /sw.js once. Safe to call many times. */
export function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return Promise.resolve(null);
  return navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
}

/** The active service worker. Fails instead of waiting forever when the browser refuses to register it (e.g. some private modes). */
async function registration(): Promise<ServiceWorkerRegistration> {
  if (!(await registerSW())) throw new Error("This browser blocked the notification service.");
  const timeout = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("The notification service didn't start. Reload and try again.")), 10_000));
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await registration();
  return reg.pushManager.getSubscription();
}

/** Where this browser stands. On iPhone, push only works from the Home Screen app. */
export async function pushState(serverHas: (endpoint: string) => boolean | Promise<boolean> = () => true): Promise<PushState> {
  if (!pushSupported()) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
  if (Notification.permission === "denied") return "denied";
  const sub = await currentSubscription().catch(() => undefined);
  if (sub === undefined) return "unsupported";
  if (!sub || Notification.permission !== "granted") return "off";
  return (await serverHas(sub.endpoint)) ? "on" : "off";
}

function keyBytes(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (ch) => ch.charCodeAt(0));
}

/** Asks for permission (must run from a tap) and returns the browser subscription. */
export async function subscribe(publicKey: string): Promise<PushSubscription> {
  if (!pushSupported()) throw new Error("This browser can't receive notifications.");
  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Notifications were not allowed.");
  const reg = await registration();
  const existing = await reg.pushManager.getSubscription();
  if (existing) {
    // a subscription made with an older key can't receive our messages: replace it
    const current = existing.options?.applicationServerKey;
    const same = current && btoa(String.fromCharCode(...new Uint8Array(current))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "") === publicKey.replace(/=+$/, "");
    if (same || !current) return existing;
    await existing.unsubscribe();
  }
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

export const deviceLabel = () => {
  const u = ua();
  const os = /Android/.test(u) ? "Android" : isIos() ? "iPhone/iPad" : /Windows/.test(u) ? "Windows" : /Mac/.test(u) ? "Mac" : /Linux/.test(u) ? "Linux" : "Device";
  const browser = /Edg\//.test(u) ? "Edge" : /SamsungBrowser/.test(u) ? "Samsung" : /Firefox/.test(u) ? "Firefox" : /Chrome/.test(u) ? "Chrome" : /Safari/.test(u) ? "Safari" : "Browser";
  return `${os} · ${browser}${isStandalone() ? " (app)" : ""}`;
};
