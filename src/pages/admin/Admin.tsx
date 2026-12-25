import { AnimatePresence, motion } from "framer-motion";
import { Bell, Compass, ExternalLink, Lock, LogOut, Menu, RefreshCw, X } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ErrorBoundary } from "../../components/ErrorBoundary";
import { Logo } from "../../components/ui";
import { Activity } from "./Activity";
import { Bots } from "./Bots";
import { Chats } from "./Chats";
import { Customers } from "./Customers";
import { Email } from "./Email";
import { Instagram } from "./Instagram";
import { ToastProvider, useToast } from "./kit";
import { Leads } from "./Leads";
import { api, send, UNAUTHORIZED, type Json } from "./lib";
import { Catalog, MarketView, Opportunities } from "./Market";
import { isTab, RoleProvider, SITE_NAME, TABS, tabsFor, useRole, type Go, type Role, type TabId } from "./nav";
import { InboxList, Notifications } from "./Notifications";
import { Overview } from "./Overview";
import { Prices } from "./Prices";
import { Services } from "./Services";
import { Settings } from "./Settings";
import { Submissions } from "./Submissions";

// the tour engine and its text load only after sign-in, in their own chunk
const AdminTour = lazy(() => import("../../tour/AdminTour"));

function Login({ onDone }: { onDone: (role: Role) => void }) {
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: new FormData(e.currentTarget).get("password") }),
    }).catch(() => null);
    const out = await res?.json().catch(() => ({}));
    setBusy(false);
    if (res?.ok) onDone(out?.role ?? "owner");
    else setErr(out?.error || "Login failed");
  };
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden p-5" dir="ltr">
      <div className="glow absolute inset-0" />
      <div className="grid-bg absolute inset-0 opacity-60" />
      <motion.form
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={submit}
        className="relative w-full max-w-sm rounded-3xl border border-ink-line bg-ink-2/80 p-7 shadow-2xl backdrop-blur-xl"
      >
        <Logo />
        <h1 className="mt-6 text-2xl font-extrabold">Admin sign in</h1>
        <p className="mt-1 text-sm text-mute">Use your own password. It opens the site you manage.</p>
        <div className="relative mt-6">
          <Lock size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input name="password" type="password" required autoFocus autoComplete="current-password" className="input ps-10" placeholder="Password" />
        </div>
        {err && <p className="mt-3 text-sm text-rose-300">{err}</p>}
        <button className="btn-primary mt-5 w-full" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </motion.form>
    </div>
  );
}

function BellMenu({ unread, onOpen, onChange }: { unread: number; onOpen: (n: Json) => void; onChange: () => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Json[] | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    api<Json>("/notifications?limit=15")
      .then((d) => setItems(d.items))
      .catch(() => setItems([]));
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open, unread]);
  const readAll = async () => {
    await api("/notifications/read", send("POST", {})).catch(() => null);
    setItems((xs) => xs?.map((x) => ({ ...x, read: 1 })) ?? null);
    onChange();
  };
  return (
    <div className="relative" ref={box}>
      <button data-tour="admin-bell" onClick={() => setOpen((o) => !o)} className="relative grid h-10 w-10 place-items-center rounded-xl border border-ink-line bg-white/5 hover:border-aq/60" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}>
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-aq-strong px-1 text-[12px] sm:text-[10px] font-bold tabular-nums shadow-[0_0_12px_rgba(8,155,251,.8)]">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="absolute end-0 top-full z-50 mt-2 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-ink-line bg-ink-2 shadow-2xl"
          >
            <header className="flex items-center justify-between border-b border-ink-line/70 px-4 py-3">
              <p className="text-sm font-bold">Notifications</p>
              {unread > 0 && (
                <button onClick={readAll} className="-my-2 min-h-10 text-xs font-bold text-aq-light hover:underline sm:my-0 sm:min-h-0">
                  Mark all read
                </button>
              )}
            </header>
            <div className="max-h-[60dvh] overflow-y-auto">
              {items ? (
                <InboxList
                  items={items}
                  onOpen={(n) => {
                    setOpen(false);
                    onOpen(n);
                  }}
                />
              ) : (
                <p className="p-6 text-center text-sm text-mute">Loading…</p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** The public site this admin manages, also when the admin is open on the other site's address. */
function siteHref(site: "trading" | "ai") {
  const { hostname, protocol } = window.location;
  return /^(localhost|127\.)/.test(hostname) ? `/?site=${site}` : `${protocol}//${site}.${hostname.replace(/^(ai|trading|www)\./, "")}`;
}

function AdminApp() {
  const [params, setParams] = useSearchParams();
  const role = useRole();
  const tabs = tabsFor(role);
  const asked = params.get("tab");
  // a link to a page of the other site opens the overview
  const tab: TabId = isTab(asked) && tabs.some((t) => t.id === asked) ? asked : "overview";
  const [summary, setSummary] = useState({ newLeads: 0, unread: 0, newSubmissions: 0, igWaiting: 0 });
  const [drawer, setDrawer] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const lastUnread = useRef<number | null>(null);
  const toast = useToast();

  const go: Go = useCallback(
    (next, extra) => {
      setParams(next === "overview" && !extra ? {} : { tab: next, ...extra });
      setDrawer(false);
      window.scrollTo({ top: 0 });
    },
    [setParams],
  );

  const refreshSummary = useCallback(() => {
    api<{ newLeads: number; unread: number; newSubmissions: number; igWaiting: number }>("/summary")
      .then((s) => {
        if (lastUnread.current !== null && s.unread > lastUnread.current) toast(`${s.unread - lastUnread.current} new notification${s.unread - lastUnread.current > 1 ? "s" : ""}`);
        lastUnread.current = s.unread;
        setSummary(s);
      })
      .catch(() => null);
  }, [toast]);

  useEffect(() => {
    refreshSummary();
    const t = setInterval(() => document.visibilityState === "visible" && refreshSummary(), 30_000);
    const vis = () => document.visibilityState === "visible" && refreshSummary();
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", vis);
    };
  }, [refreshSummary]);

  useEffect(() => {
    const label = TABS.find((t) => t.id === tab)?.label ?? "Admin";
    document.title = `${summary.unread ? `(${summary.unread}) ` : ""}${label} · AlgoQuant Admin`;
  }, [tab, summary.unread]);

  /** Opens what a notification points to, and marks it read. */
  const openNotification = (n: Json) => {
    if (!n.read) api("/notifications/read", send("POST", { id: n.id })).then(refreshSummary).catch(() => null);
    try {
      const url = new URL(n.link || "/admin", window.location.origin);
      const p = Object.fromEntries(url.searchParams.entries());
      const { tab: t, ...rest } = p;
      go(isTab(t ?? null) ? (t as TabId) : "notifications", rest);
    } catch {
      go("notifications");
    }
  };

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    window.dispatchEvent(new Event(UNAUTHORIZED));
  };

  const current = tabs.find((t) => t.id === tab)!;
  const groups = [...new Set(tabs.map((t) => t.group))];
  const badge = (id: TabId) => (id === "leads" ? summary.newLeads : id === "submissions" ? summary.newSubmissions : id === "notifications" ? summary.unread : id === "instagram" ? summary.igWaiting : 0);

  const nav = (
    <nav data-tour="admin-nav" className="flex flex-1 flex-col gap-5 overflow-y-auto [@media(max-height:860px)]:gap-3">
      {groups.map((g) => (
        <div key={g}>
          <p className="mb-1.5 px-3 text-[12px] sm:text-[10px] font-bold uppercase tracking-[0.18em] text-mute">{g}</p>
          <div className="space-y-0.5">
            {tabs.filter((t) => t.group === g).map((t) => {
              const Icon = t.icon;
              const on = tab === t.id;
              const n = badge(t.id);
              return (
                <button
                  key={t.id}
                  data-tour={`nav-${t.id}`}
                  onClick={() => go(t.id)}
                  className={`relative flex w-full items-center gap-3 rounded-xl px-3 py-2.5 [@media(max-height:860px)]:py-1.5 max-lg:min-h-10 text-sm font-semibold transition ${on ? "bg-aq/15 text-white" : "text-[#9fb4d1] hover:bg-white/[0.04] hover:text-white"}`}
                >
                  {on && <motion.span layoutId="admin-nav" className="absolute inset-y-2 start-0 w-1 rounded-full bg-aq" />}
                  <Icon size={17} className={on ? "text-aq-light" : ""} />
                  <span className="flex-1 text-start">{t.label}</span>
                  {n > 0 && <span className="rounded-md bg-aq-strong text-white px-1.5 py-0.5 text-[12px] sm:text-[10px] font-bold tabular-nums">{n}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  const sidebarFooter = (
    <div className="space-y-1 border-t border-ink-line/70 pt-4 [@media(max-height:860px)]:pt-2">
      <a href={role === "owner" ? "/" : siteHref(role)} target="_blank" rel="noreferrer" data-tour="admin-view-site" className="flex items-center gap-3 rounded-xl px-3 py-2.5 [@media(max-height:860px)]:py-1.5 max-lg:min-h-10 text-sm font-semibold text-[#9fb4d1] hover:bg-white/[0.04] hover:text-white">
        <ExternalLink size={17} /> View site
      </a>
      <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 [@media(max-height:860px)]:py-1.5 max-lg:min-h-10 text-sm font-semibold text-[#9fb4d1] hover:bg-white/[0.04] hover:text-white">
        <LogOut size={17} /> Log out
      </button>
    </div>
  );

  return (
    <div className="min-h-dvh bg-ink lg:ps-[264px]" dir="ltr">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-[264px] flex-col gap-6 [@media(max-height:860px)]:gap-4 border-e border-ink-line bg-ink-2/50 p-4 lg:flex">
        <div className="px-2 pt-1">
          <Logo size={30} />
          <p className="mt-1.5 text-[12px] sm:text-[11px] font-semibold uppercase tracking-widest text-mute">Admin · {role === "owner" ? "all sites" : SITE_NAME[role]}</p>
        </div>
        {nav}
        {sidebarFooter}
      </aside>

      {/* mobile drawer */}
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside
              className="fixed inset-y-0 start-0 z-50 flex w-[280px] flex-col gap-6 border-e border-ink-line bg-ink-2 p-4 lg:hidden"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
            >
              <div className="flex items-center justify-between px-2 pt-1">
                <Logo size={28} />
                <button data-tour="admin-menu-close" onClick={() => setDrawer(false)} className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 hover:bg-white/5" aria-label="Close menu">
                  <X size={18} />
                </button>
              </div>
              {nav}
              {sidebarFooter}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <header className="sticky top-0 z-20 border-b border-ink-line/70 bg-ink/85 backdrop-blur-md">
        <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-8">
          <button data-tour="admin-menu-button" onClick={() => setDrawer(true)} className="grid h-10 w-10 place-items-center rounded-xl border border-ink-line lg:hidden" aria-label="Open menu">
            <Menu size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold leading-tight sm:text-xl max-[359px]:text-[15px]">{current.label}</h1>
            <p className="hidden truncate text-xs text-mute sm:block">{current.sub}</p>
          </div>
          <button
            data-tour-start=""
            className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl border border-ink-line bg-white/5 px-2.5 text-sm font-semibold hover:border-aq/60 sm:px-3"
            aria-label="Take a tour"
            title="Take a tour"
          >
            <Compass size={16} /> <span className="hidden sm:inline">Tour</span>
          </button>
          <button
            onClick={() => {
              setReloadKey((k) => k + 1);
              refreshSummary();
            }}
            className="grid h-10 w-10 place-items-center rounded-xl border border-ink-line bg-white/5 hover:border-aq/60"
            aria-label="Refresh"
          >
            <RefreshCw size={16} />
          </button>
          <BellMenu unread={summary.unread} onOpen={openNotification} onChange={refreshSummary} />
        </div>
      </header>

      <main key={`${tab}-${reloadKey}`} className="px-4 py-6 sm:px-8 sm:py-8">
        {tab === "overview" && <Overview go={go} />}
        {tab === "leads" && <Leads openId={params.get("lead") ?? undefined} initialStatus={params.get("status") ?? undefined} onCount={refreshSummary} go={go} />}
        {tab === "chats" && <Chats openId={params.get("chat") ?? undefined} />}
        {tab === "instagram" && <Instagram openId={params.get("ig") ?? undefined} onChange={refreshSummary} />}
        {tab === "submissions" && <Submissions go={go} onChange={refreshSummary} />}
        {tab === "opportunities" && <Opportunities go={go} />}
        {tab === "market" && <MarketView go={go} />}
        {tab === "catalog" && <Catalog />}
        {tab === "bots" && <Bots />}
        {tab === "customers" && <Customers />}
        {tab === "services" && <Services />}
        {tab === "prices" && <Prices />}
        {tab === "email" && <Email leadId={params.get("lead") ?? undefined} />}
        {tab === "notifications" && <Notifications onOpen={openNotification} onChange={refreshSummary} />}
        {tab === "settings" && <Settings />}
        {tab === "activity" && <Activity />}
      </main>
      <ErrorBoundary quiet>
        <Suspense fallback={null}>
          <AdminTour role={role} />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}

export default function Admin() {
  /** null: still asking the server. false: signed out. */
  const [role, setRole] = useState<Role | false | null>(null);

  useEffect(() => {
    document.documentElement.dir = "ltr";
    document.documentElement.lang = "en";
    api<{ role: Role }>("/me")
      .then((r) => setRole(r.role))
      .catch(() => setRole(false));
    const out = () => setRole(false);
    window.addEventListener(UNAUTHORIZED, out);
    return () => window.removeEventListener(UNAUTHORIZED, out);
  }, []);

  if (role === null) return <div className="min-h-dvh bg-ink" />;
  return (
    <ToastProvider>
      {role ? (
        <RoleProvider value={role}>
          <AdminApp />
        </RoleProvider>
      ) : (
        <Login onDone={setRole} />
      )}
    </ToastProvider>
  );
}
