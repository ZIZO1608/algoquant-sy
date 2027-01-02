import { ArrowRight, BellRing, Clock, Eye, Inbox, MessageSquare, MousePointerClick, TrendingUp, Users } from "lucide-react";
import { TOPICS } from "../../lib/topics";
import { useEffect, useState } from "react";
import { AreaChart, BarList, Panel, Segmented, Skeleton, StatCard } from "./kit";
import { ago, api, delta, fillDays, fmtDay, num, statusOf, type Json } from "./lib";
import { RetentionPanel } from "./Retention";
import { SITE_NAME, useRole, type Go } from "./nav";
import { tr, trx } from "./tr";

const pct = (a: number, b: number) => (b > 0 ? `${((a / b) * 100).toFixed(1)}%` : "—");

export function Overview({ go }: { go: Go }) {
  const role = useRole();
  const trading = role !== "ai"; // Orbex and practice numbers exist only on the trading site
  const [days, setDays] = useState(30);
  const [s, setS] = useState<Json | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    setErr("");
    api(`/stats?days=${days}`)
      .then(setS)
      .catch((e) => setErr(e.message));
  }, [days]);

  const range = (
    <Segmented
      value={days}
      onChange={setDays}
      options={[
        { id: 7, label: tr("7 days") },
        { id: 30, label: tr("30 days") },
        { id: 90, label: tr("90 days") },
      ]}
    />
  );

  if (err) return <p className="text-rose-300">{err}</p>;
  if (!s)
    return (
      <div className="space-y-5">
        {range}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
        <Skeleton className="h-72" />
      </div>
    );

  const t = s.totals;
  const p = s.prevTotals || {};
  const series = fillDays(s.byDay as Json[] as { day: string; n: number; visitors: number; orbex: number }[], days, (day) => ({ day, n: 0, visitors: 0, orbex: 0 }));
  const leadSeries = fillDays(s.leadsByDay as { day: string; n: number }[], days, (day) => ({ day, n: 0 }));
  const statusCount = (id: string) => (s.leadsByStatus as Json[]).find((r) => r.status === id)?.n ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {range}
        <p className="text-xs text-mute">{trx("Compared with the {0} days before", days)}</p>
      </div>

      <div data-tour="overview-stats" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={Eye} label={tr("Page views")} value={t.pageviews} change={delta(t.pageviews, p.pageviews)} spark={series.map((d) => d.n)} />
        <StatCard icon={Users} label={tr("Visitors")} value={t.visitors} change={delta(t.visitors, p.visitors)} spark={series.map((d) => d.visitors)} hint={tr("who accepted cookies")} />
        <StatCard icon={Inbox} label={tr("Leads")} value={t.leads} change={delta(t.leads, p.leads)} spark={leadSeries.map((d) => d.n)} />
        <StatCard icon={MessageSquare} label={tr("Algo chats")} value={t.chats} change={delta(t.chats, p.chats)} />
        {trading && <><StatCard icon={MousePointerClick} label={tr("Orbex clicks")} value={t.orbex_clicks} change={delta(t.orbex_clicks, p.orbex_clicks)} spark={series.map((d) => d.orbex)} />
        <StatCard icon={TrendingUp} label={tr("Practice trades")} value={t.practice_trades} change={delta(t.practice_trades, p.practice_trades)} /></>}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
        <Panel title={tr("Traffic")}>
          <AreaChart
            labels={series.map((d) => fmtDay(d.day))}
            series={[
              { key: "pv", label: tr("Page views"), color: "rgb(var(--aq))", values: series.map((d) => d.n) },
              { key: "v", label: tr("Visitors"), color: role === "ai" ? "#fbbf24" : "#a78bfa", values: series.map((d) => d.visitors) },
            ]}
          />
        </Panel>
        <Panel title={tr("Conversion")} tour="overview-conversion">
          <ul className="space-y-4">
            {[
              { label: tr("Visitor → lead"), value: pct(t.leads, t.visitors), sub: tr("{0} leads from {1} visitors", num(t.leads), num(t.visitors)) },
              ...(trading
                ? [
                    { label: tr("Visitor → Orbex click"), value: pct(t.orbex_clicks, t.visitors), sub: tr("{0} clicks", num(t.orbex_clicks)) },
                    { label: tr("Practice → Orbex click"), value: pct(t.orbex_clicks, t.practice_trades), sub: tr("{0} practice trades", num(t.practice_trades)) },
                  ]
                : []),
              { label: tr("Leads won (all time)"), value: pct(statusCount("won"), (s.leadsByStatus as Json[]).reduce((a, r) => a + r.n, 0)), sub: tr("{0} won · {1} lost", statusCount("won"), statusCount("lost")) },
            ].map((r) => (
              <li key={r.label} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{r.label}</p>
                  <p className="text-xs text-mute">{r.sub}</p>
                </div>
                <p className="text-xl font-extrabold tabular-nums text-aq-light">{r.value}</p>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      {s.retention && <RetentionPanel r={s.retention} />}

      <PushCard s={s} go={go} />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          tour="overview-latest-leads"
          title={tr("Latest leads")}
          pad={false}
          action={
            <button onClick={() => go("leads")} className="-my-2 inline-flex min-h-10 items-center gap-1 text-xs font-bold text-aq-light hover:underline sm:my-0 sm:min-h-0">{tr("All leads")}{" "}<ArrowRight size={13} />
            </button>
          }
        >
          {s.staleLeads > 0 && (
            <button
              onClick={() => go("leads", { status: "new" })}
              className="flex min-h-10 w-full items-center gap-2 border-b sm:min-h-0 border-ink-line/60 bg-amber-500/10 px-5 py-2.5 text-start text-xs font-semibold text-amber-200 hover:bg-amber-500/15"
            >
              <Clock size={14} /> {trx("{0} lead{1} been waiting over a day. Reply now", s.staleLeads, s.staleLeads === 1 ? " has" : "s have")}<ArrowRight size={13} className="ms-auto" />
            </button>
          )}
          {(s.recentLeads as Json[]).length === 0 ? (
            <p className="p-6 text-center text-sm text-mute">{tr("No leads yet. They show up here the moment someone sends the quote form.")}</p>
          ) : (
            <ul className="divide-y divide-ink-line/60">
              {(s.recentLeads as Json[]).map((r) => {
                const st = statusOf(r.status);
                return (
                  <li key={r.id}>
                    <button onClick={() => go("leads", { lead: String(r.id) })} className="flex w-full items-center gap-3 px-5 py-3 text-start hover:bg-white/[0.03]">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-aq/15 text-sm font-bold text-aq-light">{r.name.slice(0, 1).toUpperCase()}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-left text-sm font-semibold" dir="auto">{r.name}</span>
                        <span className="block truncate text-left text-xs text-mute" dir="auto">{r.service || r.contact}</span>
                      </span>
                      <span className={`rounded-full border px-2 py-0.5 text-[12px] sm:text-[11px] font-bold ${st.tone}`}>{st.label}</span>
                      <span className="hidden w-20 text-end text-xs text-mute sm:block">{ago(r.created_at)}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
        <Panel title={tr("Top pages")}>
          <BarList rows={(s.topPages as Json[]).map((r) => ({ key: `${r.site}${r.path}`, label: <><span className="me-2 rounded bg-white/5 px-1.5 py-0.5 text-[12px] sm:text-[10px] font-bold uppercase text-mute">{r.site}</span>{r.path || "/"}</>, value: r.n }))} />
        </Panel>
      </div>

      <div className={`grid gap-5 md:grid-cols-2 ${role === "owner" ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
        {role === "owner" && (
          <Panel title={tr("Sites")}>
            <BarList rows={(s.bySite as Json[]).map((r) => ({ label: r.site === "trading" ? tr("Trading") : r.site === "ai" ? tr("AI") : r.site, value: r.n }))} />
          </Panel>
        )}
        <Panel title={tr("Referrers")}>
          <BarList rows={(s.referrers as Json[]).map((r) => { let h = r.ref; try { h = new URL(r.ref).hostname; } catch { /* keep raw */ } return { label: h, value: r.n }; })} />
        </Panel>
        <Panel title={tr("Countries")}>
          <BarList rows={(s.countries as Json[]).map((r) => ({ label: r.country, value: r.n }))} empty={tr("Shown when the site is behind Cloudflare.")} />
        </Panel>
        <Panel title={tr("Devices · Language")}>
          <BarList rows={[...(s.devices as Json[]).map((r) => ({ label: tr(r.device), value: r.n })), ...(s.langs as Json[]).map((r) => ({ label: r.lang === "ar" ? tr("Arabic") : r.lang === "en" ? tr("English") : r.lang, value: r.n }))]} />
        </Panel>
      </div>

      {(s.leadsByService as Json[]).length > 0 && (
        <Panel title={tr("What leads ask for")}>
          <BarList rows={(s.leadsByService as Json[]).map((r) => ({ label: r.service, value: r.n }))} />
        </Panel>
      )}

      <p className="text-xs text-mute">{trx("Cookie choices in this period: {0} accepted · {1} essential only. Visitor details (device, country, referrer) are only recorded for visitors who accepted.", num(t.consent_accepted), num(t.consent_essential))}</p>
    </div>
  );
}

const SITE_LABEL: Record<string, string> = SITE_NAME;

/** Who gets push notifications, what they follow, and how the latest ones did. */
function PushCard({ s, go }: { s: Json; go: Go }) {
  const bySite = (site: string) => (s.pushBySite as Json[]).find((r) => r.site === site)?.n ?? 0;
  const sent = s.recentBroadcasts as Json[];
  const role = useRole();
  return (
    <Panel
      title={tr("Push notifications")}
      action={
        <button onClick={() => go("notifications")} className="-my-2 inline-flex min-h-10 items-center gap-1 text-xs font-bold text-aq-light hover:underline sm:my-0 sm:min-h-0">{tr("Send one")}{" "}<ArrowRight size={13} />
        </button>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="min-w-0">
          <p className="flex items-baseline gap-2">
            <BellRing size={16} className="self-center text-aq-light" />
            <span className="text-3xl font-extrabold tabular-nums">{num(s.pushSubscribers)}</span>
            <span className="text-sm text-mute">{tr("subscribers")}</span>
          </p>
          <div className="mt-4 space-y-4">
            {(role === "owner" ? (["trading", "ai"] as const) : [role]).map((site) => (
              <div key={site}>
                <p className="mb-1.5 text-xs font-bold uppercase tracking-wider text-mute">
                  {SITE_LABEL[site]} · {num(bySite(site))}
                </p>
                <BarList rows={TOPICS[site].map((t) => ({ label: tr(t.admin), value: s.pushTopics?.[site]?.[t.id] ?? 0 }))} empty={tr("No subscribers yet.")} />
              </div>
            ))}
          </div>
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-mute">{tr("Latest sent · opened")}</p>
          {sent.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink-line p-5 text-center text-sm text-mute">{tr("Nothing sent yet. Add a bot or a price and we'll offer to tell your subscribers.")}</p>
          ) : (
            <ul className="divide-y divide-ink-line/60">
              {sent.map((b) => {
                const rate = b.sent > 0 ? Math.round((b.clicks / b.sent) * 100) : 0;
                return (
                  <li key={b.id} className="flex items-center gap-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-left text-sm font-semibold" dir="auto">{b.title_en || b.title_ar}</p>
                      <p className="text-xs text-mute">
                        {b.site === "all" ? tr("Everyone") : SITE_LABEL[b.site]} · {b.kind === "auto" ? tr("Automatic") : b.kind === "suggested" ? tr("Approved") : tr("Manual")} · {ago(b.created_at)}
                      </p>
                    </div>
                    <div className="w-24 text-end">
                      <p className="text-sm font-extrabold tabular-nums">
                        {num(b.clicks)} <span className="text-xs font-normal text-mute">/ {num(b.sent)}</span>
                      </p>
                      <div className="mt-1 h-1 overflow-hidden rounded bg-ink-line">
                        <div className="h-full bg-aq" style={{ width: `${Math.min(rate, 100)}%` }} />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}
