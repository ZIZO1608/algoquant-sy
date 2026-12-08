/* AlgoQuant service worker: push notifications only. It does not cache pages, so a deploy is always live right away. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "AlgoQuant";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/app/icon-192.png",
      badge: "/app/badge-96.png",
      tag: data.tag || undefined,
      renotify: Boolean(data.tag),
      data: { url: data.url || "/", bid: data.bid || null },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  const bid = event.notification.data?.bid;
  event.waitUntil(
    (async () => {
      // count the open for the admin (visitor notifications only); never block opening the page on it
      if (bid)
        fetch("/api/push/click", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: bid }), keepalive: true }).catch(() => {});
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      // reuse an open tab of the same app (admin or site) if there is one
      const isAdmin = new URL(target).pathname.startsWith("/admin");
      const same = windows.find((w) => new URL(w.url).pathname.startsWith("/admin") === isAdmin);
      if (same) {
        await same.focus();
        if ("navigate" in same) return same.navigate(target).catch(() => self.clients.openWindow(target));
        return;
      }
      return self.clients.openWindow(target);
    })(),
  );
});
