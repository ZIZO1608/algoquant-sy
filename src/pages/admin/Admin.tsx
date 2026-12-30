import { AnimatePresence, motion } from "framer-motion";
import { Bell, CandlestickChart, Compass, ExternalLink, Languages, Lock, LogOut, Menu, RefreshCw, Sparkles, User, X } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ErrorBoundary } from "../../components/ErrorBoundary";
import { Logo } from "../../components/ui";
import { currentSubscription, pushSupported } from "../../lib/push";
import { Activity } from "./Activity";
import { Bots } from "./Bots";
import { Chats } from "./Chats";
import { Customers } from "./Customers";
import { Email } from "./Email";
import { Instagram } from "./Instagram";
import { ToastProvider, useToast } from "./kit";
import { Leads } from "./Leads";
import { api, send, UNAUTHORIZED, type Json } from "./lib";
import { adminUrl, signInSite, useLook } from "./look";
import { Catalog, MarketView, Opportunities } from "./Market";
import { Research } from "./Research";
import { isTab, RoleProvider, TABS, tabsFor, useRole, type Go, type Role, type TabId } from "./nav";
import { InboxList, Notifications } from "./Notifications";
import { Overview } from "./Overview";
import { Prices } from "./Prices";
import { Services } from "./Services";
import { Settings } from "./Settings";
import { Submissions } from "./Submissions";
import { adminLang, isAr, switchLang, tr, trServer } from "./tr";

// the tour engine and its text load only after sign-in, in their own chunk
const AdminTour = lazy(() => import("../../tour/AdminTour"));

const SIGN_IN = {
  trading: { title: tr("Trading admin"), text: tr("Bots, customers, opportunities and the market view."), icon: CandlestickChart },
  ai: { title: tr("AI admin"), text: tr("AI services, prices, Instagram and customer chats."), icon: Sparkles },
};

function Login({ onDone }: { onDone: (role: Role) => void }) {
  const [err, setErr] = useState("");
  const [other, setOther] = useState<"trading" | "ai" | null>(null);
  const [busy, setBusy] = useState(false);
  const site = signInSite();
  const { title, text, icon: Icon } = SIGN_IN[site];
  useLook(site);
  useEffect(() => {
    document.title = tr("{0} · AlgoQuant", title);
  }, [title]);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr("");
    setOther(null);
    setBusy(true);
    const form = new FormData(e.currentTarget);
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: form.get("username"), password: form.get("password") }),
    }).catch(() => null);
    const out = await res?.json().catch(() => ({}));
    setBusy(false);
    if (res?.ok) return onDone(out?.role ?? "owner");
    setErr(out?.error ? trServer(out.error) : tr("Login failed"));
    if (out?.site) setOther(out.site);
  };
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-ink p-5">
      <SignInArt site={site} />
      <motion.form
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={submit}
        className="relative w-full max-w-sm rounded-3xl border border-ink-line bg-ink-2/90 p-7 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-center justify-between gap-3">
          <Logo />
          <button type="button" onClick={switchLang} lang={isAr ? "en" : "ar"} className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-mute hover:text-white">
            <Languages size={16} /> {isAr ? "English" : "العربية"}
          </button>
        </div>
        <div className="mt-6 flex items-center gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-aq/15 text-aq-light">
            <Icon size={22} />
          </span>
          <h1 className="text-2xl font-extrabold">{title}</h1>
        </div>
        <p className="mt-3 text-sm text-mute">{text}</p>
        <div className="relative mt-6">
          <User size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input name="username" required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={40} className="input ps-10" placeholder={tr("Username")} aria-label={tr("Username")} />
        </div>
        <div className="relative mt-3">
          <Lock size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input name="password" type="password" required autoComplete="current-password" className="input ps-10" placeholder={tr("Password")} aria-label={tr("Password")} />
        </div>
        {err && (
          <p role="alert" className="mt-3 text-sm text-rose-300">
            {err}{" "}
            {other && (
              <a href={adminUrl(other)} className="font-semibold text-aq-light underline">{other === "trading" ? tr("Open the trading sign-in page") : tr("Open the AI sign-in page")}
              </a>
            )}
          </p>
        )}
        <button className="btn-primary mt-5 w-full" disabled={busy}>
          {busy ? tr("Signing in…") : tr("Sign in")}
        </button>
      </motion.form>
    </div>
  );
}

/** Behind the sign-in form: candles for trading, a network of linked points for AI. */
function SignInArt({ site }: { site: "trading" | "ai" }) {
  const candles = [52, 40, 58, 46, 34, 44, 30, 38, 24, 33, 20, 28, 14, 22];
  const points = [[90, 120], [250, 60], [210, 300], [80, 460], [330, 540], [560, 90], [700, 520], [860, 70], [930, 260], [800, 330], [1080, 130], [1100, 440], [950, 540]];
  const links = [[0, 1], [0, 2], [1, 2], [2, 3], [2, 4], [3, 4], [1, 5], [5, 7], [4, 6], [7, 8], [8, 9], [7, 10], [8, 10], [8, 11], [9, 11], [9, 6], [11, 12], [6, 12]];
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full text-aq opacity-25" viewBox="0 0 1200 600" preserveAspectRatio="xMidYMid slice" aria-hidden>
      {site === "trading"
        ? candles.map((y, i) => (
            <g key={i} fill={i % 2 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2">
              <path d={`M${45 + i * 85},${y * 7}V${y * 7 + 190}`} />
              <rect x={30 + i * 85} y={y * 7 + 40} width="30" height={i % 2 ? 110 : 70} rx="3" />
            </g>
          ))
        : (
            <g stroke="currentColor" strokeWidth="1.5">
              {links.map(([a, b]) => <path key={`${a}-${b}`} d={`M${points[a].join()}L${points[b].join()}`} />)}
              {points.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 3 ? 7 : 12} fill="currentColor" />)}
            </g>
          )}
    </svg>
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
      <button data-tour="admin-bell" onClick={() => setOpen((o) => !o)} className="relative grid h-10 w-10 place-items-center rounded-xl border border-ink-line bg-white/5 hover:border-aq/60" aria-label={tr("Notifications{0}", unread ? tr(", {0} unread", unread) : "")}>
        <Bell size={17} />
        {unread > 0 && (
          <span className="absolute -end-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-aq-strong px-1 text-[12px] sm:text-[10px] font-bold tabular-nums shadow-[0_0_12px_rgb(var(--aq)/0.8)]">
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
              <p className="text-sm font-bold">{tr("Notifications")}</p>
              {unread > 0 && (
                <button onClick={readAll} className="-my-2 min-h-10 text-xs font-bold text-aq-light hover:underline sm:my-0 sm:min-h-0">{tr("Mark all read")}</button>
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
                <p className="p-6 text-center text-sm text-mute">{tr("Loading…")}</p>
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
  useLook(role);
  const tabs = tabsFor(role);
  const asked = params.get("tab");
  // a link to a page of the other site opens the overview
  const tab: TabId = isTab(asked) && tabs.some((t) => t.id === asked) ? asked : "overview";
  const [summary, setSummary] = useState({ newLeads: 0, unread: 0, newSubmissions: 0, igWaiting: 0 });
  const [drawer, setDrawer] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const lastUnread = useRef<number | null>(null);
  const toast = useToast();

  // the address always names the page on screen: the tours find their page by it
  useEffect(() => {
    if (asked === tab) return;
    setParams((p) => (p.set("tab", tab), p), { replace: true });
  }, [asked, tab, setParams]);

  const go: Go = useCallback(
    (next, extra) => {
      setParams({ tab: next, ...extra });
      setDrawer(false);
      window.scrollTo({ top: 0 });
    },
    [setParams],
  );

  const refreshSummary = useCallback(() => {
    api<{ newLeads: number; unread: number; newSubmissions: number; igWaiting: number }>("/summary")
      .then((s) => {
        if (lastUnread.current !== null && s.unread > lastUnread.current) toast(tr("{0} new notification{1}", s.unread - lastUnread.current, s.unread - lastUnread.current > 1 ? "s" : ""));
        lastUnread.current = s.unread;
        setSummary(s);
      })
      .catch(() => null);
  }, [toast]);

  // alerts on this device come in the language its admin is used in
  useEffect(() => {
    if (!pushSupported() || Notification.permission !== "granted") return;
    currentSubscription()
      .then((sub) => sub && api("/push/check", send("POST", { endpoint: sub.endpoint, lang: adminLang })))
      .catch(() => null);
  }, []);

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
    const label = TABS.find((t) => t.id === tab)?.label ?? tr("Admin");
    document.title = tr("{0}{1} · AlgoQuant {2}", summary.unread ? `(${summary.unread}) ` : "", label, role === "owner" ? tr("Admin") : SIGN_IN[role].title);
  }, [tab, summary.unread, role]);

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
        <ExternalLink size={17} />{" "}{tr("View site")}</a>
      <button onClick={switchLang} lang={isAr ? "en" : "ar"} data-tour="admin-language" className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 [@media(max-height:860px)]:py-1.5 max-lg:min-h-10 text-sm font-semibold text-[#9fb4d1] hover:bg-white/[0.04] hover:text-white">
        <Languages size={17} /> {isAr ? "English" : "العربية"}
      </button>
      <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 [@media(max-height:860px)]:py-1.5 max-lg:min-h-10 text-sm font-semibold text-[#9fb4d1] hover:bg-white/[0.04] hover:text-white">
        <LogOut size={17} className="rtl:rotate-180" />{" "}{tr("Log out")}</button>
    </div>
  );

  return (
    <div className="min-h-dvh bg-ink lg:ps-[264px]">
      {/* desktop sidebar */}
      <aside className="fixed inset-y-0 start-0 z-30 hidden w-[264px] flex-col gap-6 [@media(max-height:860px)]:gap-4 border-e border-ink-line bg-ink-2/50 p-4 lg:flex">
        <div className="px-2 pt-1">
          <Logo size={30} />
          <p className="mt-1.5 text-[12px] sm:text-[11px] font-semibold uppercase tracking-widest text-aq-light">{role === "owner" ? tr("Admin · all sites") : SIGN_IN[role].title}</p>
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
              initial={{ x: isAr ? 300 : -300 }}
              animate={{ x: 0 }}
              exit={{ x: isAr ? 300 : -300 }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
            >
              <div className="flex items-center justify-between px-2 pt-1">
                <div>
                  <Logo size={28} />
                  <p className="mt-1 text-[12px] font-semibold uppercase tracking-widest text-aq-light">{role === "owner" ? tr("Admin · all sites") : SIGN_IN[role].title}</p>
                </div>
                <button data-tour="admin-menu-close" onClick={() => setDrawer(false)} className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 hover:bg-white/5" aria-label={tr("Close menu")}>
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
          <button data-tour="admin-menu-button" onClick={() => setDrawer(true)} className="grid h-10 w-10 place-items-center rounded-xl border border-ink-line lg:hidden" aria-label={tr("Open menu")}>
            <Menu size={18} />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-extrabold leading-tight sm:text-xl max-[359px]:text-[15px]">{current.label}</h1>
            <p className="hidden truncate text-xs text-mute sm:block">{current.sub}</p>
          </div>
          <button
            data-tour-start=""
            className="inline-flex h-10 min-w-10 items-center justify-center gap-1.5 rounded-xl border border-ink-line bg-white/5 px-2.5 text-sm font-semibold hover:border-aq/60 sm:px-3"
            aria-label={tr("Take a tour")}
            title={tr("Take a tour")}
          >
            <Compass size={16} /> <span className="hidden sm:inline">{tr("Tour")}</span>
          </button>
          <button
            onClick={() => {
              setReloadKey((k) => k + 1);
              refreshSummary();
            }}
            className="grid h-10 w-10 place-items-center rounded-xl border border-ink-line bg-white/5 hover:border-aq/60"
            aria-label={tr("Refresh")}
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
        {tab === "research" && <Research />}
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
  const [waiting, setWaiting] = useState(false);

  useEffect(() => {
    let ended = false; // the server said the session is over (or this page is gone): stop asking
    let timer = 0;
    const out = () => {
      ended = true;
      setRole(false);
    };
    window.addEventListener(UNAUTHORIZED, out);
    // no answer (a restart during an update, a weak connection) is not a sign-out: ask again
    const ask = () =>
      api<{ role: Role }>("/me")
        .then((r) => !ended && setRole(r.role))
        .catch(() => {
          if (ended) return;
          setWaiting(true);
          timer = window.setTimeout(ask, 3000);
        });
    void ask();
    return () => {
      ended = true;
      clearTimeout(timer);
      window.removeEventListener(UNAUTHORIZED, out);
    };
  }, []);

  if (role === null) return <div className="grid min-h-dvh place-items-center bg-ink p-5 text-center text-sm text-mute">{waiting && <p role="status">{tr("The server isn't answering. Trying again by itself…")}</p>}</div>;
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
