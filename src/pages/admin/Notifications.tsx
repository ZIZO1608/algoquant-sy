import {
  Activity, AtSign, Bell, BellOff, BellRing, CheckCheck, Clock, Inbox, MessageSquare, Megaphone, RefreshCw, Save, Send, Share, Smartphone, SquarePlus, Trash2,
  TrendingDown, TrendingUp,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { currentSubscription, deviceLabel, pushState, subscribe, type PushState } from "../../lib/push";
import { TOPICS, topicLabel } from "../../lib/topics";
import { Empty, Field, Panel, Skeleton, Toggle, useAction } from "./kit";
import { blankMsg, PushComposer, useAudience, type PushMsg } from "./push";
import { ago, api, fmt, num, send, type Json } from "./lib";
import { SITE_NAME, useRole } from "./nav";
import { adminLang, isAr, tr, trx } from "./tr";
import { alertInArabic } from "../../../server/alerts-ar.mjs";

const typeIcon: Record<string, typeof Bell> = { lead: Inbox, chat: MessageSquare, stale: Clock, instagram: AtSign };

// ---------------- this device ----------------
function DeviceAlerts() {
  const role = useRole();
  const [state, setState] = useState<PushState | null>(null);
  const [status, setStatus] = useState<Json | null>(null);
  const [prefs, setPrefs] = useState<Json | null>(null);
  const { run, busy } = useAction();

  const isRegistered = useCallback(async (endpoint: string) => (await api<Json>("/push/check", send("POST", { endpoint, lang: adminLang }))).registered as boolean, []);
  const refresh = useCallback(async () => {
    const [st, s] = await Promise.all([api<Json>("/push/status"), api<Json>("/settings")]);
    setStatus(st);
    setPrefs({ notify_lead: s.notify_lead !== "0", notify_chat: s.notify_chat !== "0", notify_submission: s.notify_submission !== "0", notify_stale: s.notify_stale !== "0" });
    setState(await pushState(isRegistered));
  }, [isRegistered]);
  useEffect(() => {
    run(refresh);
  }, [run, refresh]);

  const enable = () =>
    run(async () => {
      const sub = await subscribe(status!.publicKey);
      await api("/push/subscribe", send("POST", { subscription: sub.toJSON(), device: deviceLabel(), lang: adminLang }));
      await refresh();
    }, tr("Alerts are on for this device"));
  const disable = () =>
    run(async () => {
      const sub = await currentSubscription();
      if (sub) await api("/push/unsubscribe", send("POST", { endpoint: sub.endpoint }));
      await refresh();
    }, tr("Alerts are off for this device"));
  const removeDevice = (id: number) =>
    run(async () => {
      await api("/push/unsubscribe", send("POST", { id }));
      await refresh();
    }, tr("Device removed"));
  const test = () => run(() => api<Json>("/push/test", send("POST")), tr("Test sent. It should arrive in a few seconds."));
  const setPref = (key: string, on: boolean) => {
    setPrefs((p) => ({ ...p, [key]: on }));
    run(() => api("/settings", send("PUT", { [key]: on ? "1" : "0" })), tr("Saved"));
  };

  return (
    <Panel tour="notif-device" title={tr("Alerts on your phone")} action={state === "on" && <span className="chip">{tr("Active")}</span>}>
      {!state || !status ? (
        <Skeleton className="h-28" />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-col gap-4 rounded-2xl border border-ink-line bg-ink/60 p-4 sm:flex-row sm:items-center">
            <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${state === "on" ? "bg-emerald-500/15 text-emerald-300" : "bg-aq/10 text-aq-light"}`}>
              {state === "on" ? <BellRing size={22} /> : state === "denied" ? <BellOff size={22} /> : <Smartphone size={22} />}
            </span>
            <div className="flex-1 text-sm">
              <p className="font-bold">
                {state === "on" && tr("This device gets an alert for every new lead and chat.")}
                {state === "off" && tr("Get a notification on this device the moment a lead comes in.")}
                {state === "denied" && tr("Notifications are blocked for this site in your browser.")}
                {state === "needs-install" && tr("On iPhone, add the admin to your Home Screen first.")}
                {state === "unsupported" && tr("This browser can't receive push notifications.")}
              </p>
              <p className="mt-0.5 text-xs text-mute">{deviceLabel()}</p>
            </div>
            <div className="flex gap-2">
              {state === "off" && (
                <button className="btn-primary px-4 py-2.5 text-xs" onClick={enable} disabled={busy}>
                  <BellRing size={15} />{" "}{tr("Enable alerts")}</button>
              )}
              {state === "on" && (
                <>
                  <button className="btn-ghost px-4 py-2.5 text-xs" onClick={test} disabled={busy}>
                    <Send size={14} />{" "}{tr("Send test")}</button>
                  <button className="btn-ghost px-4 py-2.5 text-xs" onClick={disable} disabled={busy}>{tr("Turn off")}</button>
                </>
              )}
            </div>
          </div>

          {state === "needs-install" && (
            <ol className="grid gap-2 text-sm sm:grid-cols-3">
              {[
                [Share, tr("In Safari, tap Share")],
                [SquarePlus, tr("Choose “Add to Home Screen”")],
                [BellRing, tr("Open “AQ Admin” from the Home Screen and tap Enable alerts")],
              ].map(([Icon, text], i) => {
                const I = Icon as typeof Bell;
                return (
                  <li key={i} className="flex items-start gap-2.5 rounded-xl border border-ink-line p-3">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-aq/10 text-aq-light">
                      <I size={15} />
                    </span>
                    <span className="text-[#c9d7ea]">{text as string}</span>
                  </li>
                );
              })}
            </ol>
          )}
          {state === "denied" && <p className="text-xs text-mute">{tr("Open the site settings in your browser (the icon next to the address bar), allow Notifications, then reload this page.")}</p>}

          {/* these switches count for every admin's devices, so they stay with the owner */}
          {prefs && role === "owner" && (
            <div className="space-y-4 border-t border-ink-line/70 pt-5">
              <Toggle checked={prefs.notify_lead} onChange={(v) => setPref("notify_lead", v)} label={tr("New leads")} hint={tr("Quote requests and contact form messages.")} />
              <Toggle checked={prefs.notify_submission} onChange={(v) => setPref("notify_submission", v)} label={tr("Developers and bot ideas")} hint={tr("A new bot or idea, a developer's message, and a signed agreement.")} />
              <Toggle checked={prefs.notify_chat} onChange={(v) => setPref("notify_chat", v)} label={tr("New Algo chats")} hint={tr("When a visitor starts a conversation with the Algo guide.")} />
              <Toggle
                checked={prefs.notify_stale}
                onChange={(v) => setPref("notify_stale", v)}
                label={tr("Leads waiting over a day")}
                hint={tr("One reminder for each lead still marked New 24 hours after it came in. Not sent between 11 pm and 8 am.")}
              />
            </div>
          )}

          {status.adminDevices.length > 0 && (
            <div className="border-t border-ink-line/70 pt-5">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-mute">{trx("Devices with alerts ({0})", status.adminDevices.length)}</p>
              <ul className="space-y-1.5">
                {(status.adminDevices as Json[]).map((d) => (
                  <li key={d.id} className="flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
                    <Smartphone size={15} className="text-mute" />
                    <span className="flex-1 truncate">{d.device || tr("Device")}</span>
                    <span className="hidden text-xs text-mute sm:block">{trx("added {0}", ago(d.created_at))}</span>
                    <button onClick={() => removeDevice(d.id)} className="-my-1 -me-2 grid h-10 w-10 shrink-0 place-items-center text-mute hover:text-rose-300 sm:m-0 sm:block sm:h-auto sm:w-auto" aria-label={tr("Remove device")}>
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}

// ---------------- broadcast to visitors ----------------
function Broadcast({ history, status, reload }: { history: Json[] | null; status: Json | null; reload: () => void }) {
  const role = useRole();
  const sites = role === "owner" ? (Object.keys(TOPICS) as (keyof typeof TOPICS)[]) : [role];
  const blank = role === "owner" ? blankMsg : { ...blankMsg, site: role };
  const [m, setM] = useState<PushMsg>(blank);
  const { run, busy } = useAction();
  const aud = useAudience(m);
  const audience = aud?.n ?? 0;

  const sendIt = () => {
    if (!m.title_en && !m.title_ar) return;
    if (!confirm(tr("Send this notification to {0} subscriber{1}?", num(audience), audience === 1 ? "" : "s"))) return;
    run(async () => {
      const r = await api<Json>("/broadcasts", send("POST", m));
      setM(blank);
      reload();
      return r;
    }).then((r) => r && alert(tr("Sent to {0} device{1}{2}.", r.sent, r.sent === 1 ? "" : "s", r.failed ? tr(" · {0} could not be reached (removed if expired)", r.failed) : "")));
  };

  const byTopic = (status?.visitors.byTopic ?? {}) as Record<string, Record<string, number>>;

  return (
    <>
      <Panel
        tour="notif-broadcast"
        title={
          <span className="inline-flex items-center gap-2">
            <Megaphone size={16} className="text-aq-light" />{" "}{tr("Send a push notification to visitors")}</span>
        }
      >
        <div className="space-y-5">
          <div className={`grid gap-2 text-center ${role === "owner" ? "grid-cols-3" : "grid-cols-1"}`}>
            {[
              ...(role === "owner" ? [[tr("All subscribers"), status?.visitors.total]] : []),
              ...sites.map((site) => [role === "owner" ? SITE_NAME[site] : tr("Subscribers"), (status?.visitors.bySite as Json[] | undefined)?.find((r) => r.site === site)?.n ?? 0]),
            ].map(([k, v]) => (
              <div key={k as string} className="rounded-xl border border-ink-line bg-ink/60 px-1 py-3 sm:p-3">
                <p className="text-xl font-extrabold tabular-nums">{status ? num(v) : "…"}</p>
                <p className="text-[12px] sm:text-[11px] text-mute">{k}</p>
              </div>
            ))}
          </div>
          {status && (
            <div className="flex flex-wrap gap-2 text-xs">
              {sites.flatMap((site) =>
                TOPICS[site].map((t) => (
                  <span key={t.id} className="rounded-lg border border-ink-line bg-white/[0.03] px-2.5 py-1 text-mute">
                    {tr(t.admin)} <b className="ms-1 tabular-nums text-white">{num(byTopic[site]?.[t.id])}</b>
                  </span>
                )),
              )}
            </div>
          )}
          <PushComposer m={m} onChange={setM} />
          {aud?.lastSentAt && <p className="text-xs text-mute">{trx("Last notification to this site: {0}.", ago(aud.lastSentAt))}</p>}
          <button className="btn-primary px-5 py-3" onClick={sendIt} disabled={busy || (!m.title_en && !m.title_ar) || audience === 0}>
            <Send size={16} /> {audience === 0 ? tr("No subscribers for this yet") : tr("Send to {0}", num(audience))}
          </button>
        </div>
      </Panel>

      <Panel title={tr("Sent notifications")} pad={false}>
        {!history ? (
          <Skeleton className="m-4 h-20" />
        ) : history.length === 0 ? (
          <p className="p-6 text-center text-sm text-mute">{tr("Nothing sent yet.")}</p>
        ) : (
          <>
          {/* phones: one card per message instead of a 720px table */}
          <ul className="divide-y divide-ink-line/50 md:hidden">
            {history.map((b) => (
              <li key={b.id} className="space-y-1.5 px-5 py-3.5">
                <p className="line-clamp-2 text-left text-sm font-semibold" dir="auto">{b.title_en || b.title_ar}</p>
                <p className="line-clamp-2 text-left text-xs text-mute" dir="auto">{b.body_en || b.body_ar}</p>
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className={`rounded-md border px-1.5 py-0.5 font-bold ${KIND[b.kind]?.tone ?? KIND.manual.tone}`}>{KIND[b.kind]?.label ?? tr("Manual")}</span>
                  <span>{b.site === "all" ? tr("Everyone") : b.site === "ai" ? tr("AI site") : tr("Trading site")}</span>
                  {b.topic && <span className="text-mute">{tr(topicLabel(b.topic))}</span>}
                </p>
                <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs tabular-nums text-mute">
                  <span>{trx("{0}{1} delivered", <b className="text-white">{b.sent}</b>, b.failed > 0 && ` / ${b.sent + b.failed}`)}</span>
                  <span>{trx("{0} opened{1}", <b className="text-white">{b.clicks ?? 0}</b>, b.sent > 0 && ` (${Math.round(((b.clicks ?? 0) / b.sent) * 100)}%)`)}</span>
                  <span>{fmt(b.created_at)}</span>
                </p>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-xs uppercase tracking-wider text-mute">
                <tr className="border-b border-ink-line/70">
                  <th className="px-5 py-3 text-start">{tr("Message")}</th>
                  <th className="px-3 py-3 text-start">{tr("To")}</th>
                  <th className="px-3 py-3 text-start">{tr("How")}</th>
                  <th className="px-3 py-3 text-end">{tr("Delivered")}</th>
                  <th className="px-3 py-3 text-end">{tr("Opened")}</th>
                  <th className="px-5 py-3 text-end">{tr("Sent")}</th>
                </tr>
              </thead>
              <tbody>
                {history.map((b) => (
                  <tr key={b.id} className="border-b border-ink-line/40">
                    <td className="max-w-xs px-5 py-3">
                      <p className="truncate font-semibold">{b.title_en || b.title_ar}</p>
                      <p className="truncate text-xs text-mute">{b.body_en || b.body_ar}</p>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      {b.site === "all" ? tr("Everyone") : b.site === "ai" ? tr("AI site") : tr("Trading site")}
                      {b.topic && <span className="block text-mute">{tr(topicLabel(b.topic))}</span>}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <span className={`rounded-md border px-1.5 py-0.5 font-bold ${KIND[b.kind]?.tone ?? KIND.manual.tone}`}>{KIND[b.kind]?.label ?? tr("Manual")}</span>
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums">
                      {b.sent}
                      {b.failed > 0 && <span className="ms-1 text-xs text-mute">/ {b.sent + b.failed}</span>}
                    </td>
                    <td className="px-3 py-3 text-end tabular-nums">
                      {b.clicks ?? 0}
                      {b.sent > 0 && <span className="ms-1 text-xs text-mute">{Math.round(((b.clicks ?? 0) / b.sent) * 100)}%</span>}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3 text-end text-xs text-mute">{fmt(b.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </Panel>
    </>
  );
}

const KIND: Record<string, { label: string; tone: string }> = {
  opportunity: { label: tr("Opportunity"), tone: "border-emerald-400/40 text-emerald-300" },
  manual: { label: tr("Manual"), tone: "border-ink-line text-mute" },
  suggested: { label: tr("Approved"), tone: "border-aq/40 text-aq-light" },
  auto: { label: tr("Automatic"), tone: "border-emerald-400/40 text-emerald-300" },
};

// ---------------- market move alerts (automatic) ----------------
const MARKET_NAMES: Record<string, string> = { BTC: tr("Bitcoin"), ETH: tr("Ethereum"), GOLD: tr("Gold") };

function MarketAlerts({ onSent }: { onSent: () => void }) {
  const [st, setSt] = useState<Json | null>(null);
  const [form, setForm] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const load = useCallback(
    () =>
      run(() =>
        api<Json>("/market").then((s) => {
          setSt(s);
          setForm({
            market_alerts: s.on,
            market_th_BTC: String(s.thresholds.BTC || ""),
            market_th_ETH: String(s.thresholds.ETH || ""),
            market_th_GOLD: String(s.thresholds.GOLD || ""),
            market_cooldown_h: String(s.cooldownH),
            market_daily_max: String(s.dailyMax),
          });
        }),
      ),
    [run],
  );
  useEffect(() => {
    load();
  }, [load]);

  const save = (next: Json, msg = tr("Saved")) =>
    run(async () => {
      await api("/settings", send("PUT", { ...next, market_alerts: next.market_alerts ? "1" : "0" }));
      await load();
    }, msg);
  const checkNow = () =>
    run(async () => {
      const before = st?.sentLast24h ?? 0;
      const s = await api<Json>("/market/check", send("POST"));
      setSt(s);
      if (s.sentLast24h > before) onSent();
      return s;
    }, tr("Checked the markets"));

  const set = (k: string) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <Panel
      tour="notif-market"
      title={
        <span className="inline-flex items-center gap-2">
          <Activity size={16} className="text-emerald-300" />{" "}{tr("Market move alerts · automatic")}</span>
      }
      action={st && <span className={`chip ${st.on ? "" : "opacity-60"}`}>{st.on ? tr("On") : tr("Off")}</span>}
    >
      {!st || !form ? (
        <Skeleton className="h-40" />
      ) : (
        <div className="space-y-5">
          <Toggle
            checked={!!form.market_alerts}
            onChange={(v) => {
              setForm({ ...form, market_alerts: v });
              save({ ...form, market_alerts: v }, v ? tr("Market alerts are on") : tr("Market alerts are off"));
            }}
            label={tr("Send market alerts on their own")}
            hint={tr("Checked every 2 minutes. When a market moves more than its level within an hour, trading visitors who follow \"Market moves\" ({0} now) get an alert. No approval needed.", num(st.subscribers))}
          />
          <div className="grid gap-3 sm:grid-cols-3">
            {(st.markets as Json[]).map((mk) => {
              const hit = mk.pct !== null && mk.threshold > 0 && Math.abs(mk.pct) >= mk.threshold;
              return (
                <div key={mk.id} className={`min-w-0 rounded-xl border p-3 ${hit ? "border-amber-400/50 bg-amber-500/5" : "border-ink-line bg-ink/60"}`}>
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold">{MARKET_NAMES[mk.id] ?? mk.id}</p>
                    {mk.pct === null ? (
                      <span className="text-xs text-mute">{tr("no data")}</span>
                    ) : (
                      <span className={`inline-flex items-center gap-1 text-sm font-bold tabular-nums ${mk.pct >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
                        {mk.pct >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
                        {mk.pct >= 0 ? "+" : ""}
                        {mk.pct.toFixed(2)}%
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] sm:text-[11px] text-mute">{trx("last hour{0}", mk.lastAlertAt ? tr(" · last alert {0}", ago(mk.lastAlertAt)) : "")}</p>
                  <p className="mb-2 truncate text-[12px] sm:text-[11px] text-mute">{mk.bot ? tr("Mentions your bot: {0}", mk.bot) : tr("No bot for this market yet")}</p>
                  <Field label={tr("Alert at ± %")}>
                    <input className="input py-2" type="number" min="0.1" step="0.1" value={form[`market_th_${mk.id}`]} onChange={set(`market_th_${mk.id}`)} />
                  </Field>
                </div>
              );
            })}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={tr("Wait between alerts for the same market")} hint={tr("Hours. Stops a choppy market from sending alert after alert.")}>
              <input className="input py-2" type="number" min="1" max="72" value={form.market_cooldown_h} onChange={set("market_cooldown_h")} />
            </Field>
            <Field label={tr("Most alerts in 24 hours")} hint={tr("All markets together. {0} sent in the last 24 hours.", st.sentLast24h)}>
              <input className="input py-2" type="number" min="1" max="20" value={form.market_daily_max} onChange={set("market_daily_max")} />
            </Field>
          </div>
          <p className="text-xs text-mute">{tr("Example: “📉 Gold down 1.6% in the last hour. Now at $2,684.20. Our Gold Scalper bot trades gold: see it in the Bot Vault. Not investment advice.” When a visible bot's Market field matches (XAUUSD / gold, BTC, ETH), the alert mentions it and opens the Bot Vault; otherwise it opens the live chart. Arabic visitors get it in Arabic.")}</p>
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary px-4 py-2.5 text-xs" onClick={() => save(form)} disabled={busy}>
              <Save size={14} />{" "}{tr("Save levels")}</button>
            <button className="btn-ghost px-4 py-2.5 text-xs" onClick={checkNow} disabled={busy}>
              <RefreshCw size={14} />{" "}{tr("Check now")}</button>
          </div>
        </div>
      )}
    </Panel>
  );
}

// ---------------- inbox ----------------
const said = (n: Json) => (isAr ? alertInArabic({ type: n.type, title: n.title, body: n.body ?? "" }) : { title: n.title as string, body: n.body as string });
export function InboxList({ items, onOpen }: { items: Json[]; onOpen: (n: Json) => void }) {
  if (!items.length) return <Empty icon={Bell} title={tr("You're all caught up")} text={tr("New leads and chats show up here.")} />;
  return (
    <ul className="divide-y divide-ink-line/50">
      {items.map((n) => {
        const Icon = typeIcon[n.type] ?? Bell;
        return (
          <li key={n.id}>
            <button onClick={() => onOpen(n)} className={`flex w-full items-start gap-3 px-4 py-3 text-start transition hover:bg-white/[0.04] ${n.read ? "" : "bg-aq/[0.06]"}`}>
              <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg ${n.read ? "bg-white/5 text-mute" : "bg-aq/15 text-aq-light"}`}>
                <Icon size={15} />
              </span>
              <span className="min-w-0 flex-1">
                <span className={`line-clamp-2 text-sm sm:block sm:truncate ${n.read ? "text-[#c9d7ea]" : "font-bold"}`}>{said(n).title}</span>
                {n.body && <span className="line-clamp-2 text-left text-xs text-mute [overflow-wrap:anywhere]" dir="auto">{said(n).body}</span>}
              </span>
              <span className="shrink-0 text-[12px] sm:text-[11px] text-mute">{ago(n.created_at)}</span>
              {!n.read && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-aq" />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function InboxPanel({ onOpen, onChange }: { onOpen: (n: Json) => void; onChange: () => void }) {
  const [data, setData] = useState<Json | null>(null);
  const { run } = useAction();
  const load = useCallback(() => run(() => api<Json>("/notifications?limit=100").then(setData)), [run]);
  useEffect(() => {
    load();
  }, [load]);
  const readAll = () => run(() => api("/notifications/read", send("POST", {}))).then(() => (load(), onChange()));
  const clear = () => confirm(tr("Clear all notifications from the inbox?")) && run(() => api("/notifications", send("DELETE"))).then(() => (load(), onChange()));
  return (
    <Panel
      tour="notif-inbox"
      title={tr("Inbox{0}", data?.unread ? tr(" · {0} unread", data.unread) : "")}
      pad={false}
      action={
        <div className="-my-2 flex gap-1 sm:my-0">
          <button onClick={readAll} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 py-1 sm:min-h-0 text-xs font-bold text-aq-light hover:bg-aq/10">
            <CheckCheck size={14} />{" "}{tr("Mark all read")}</button>
          <button onClick={clear} className="min-h-10 rounded-lg px-2 py-1 text-xs font-bold text-mute sm:min-h-0 hover:bg-white/5 hover:text-white">{tr("Clear")}</button>
        </div>
      }
    >
      {!data ? <Skeleton className="m-4 h-24" /> : <div className="max-h-[520px] overflow-y-auto"><InboxList items={data.items} onOpen={onOpen} /></div>}
    </Panel>
  );
}

export function Notifications({ onOpen, onChange }: { onOpen: (n: Json) => void; onChange: () => void }) {
  const [status, setStatus] = useState<Json | null>(null);
  const role = useRole();
  const [history, setHistory] = useState<Json[] | null>(null);
  const { run } = useAction();
  const load = useCallback(() => run(() => Promise.all([api<Json>("/push/status").then(setStatus), api<Json[]>("/broadcasts").then(setHistory)])), [run]);
  useEffect(() => {
    load();
  }, [load]);
  return (
    <div className="space-y-5">
      <div className="grid gap-5 xl:grid-cols-[1fr_400px]">
        <DeviceAlerts />
        <InboxPanel onOpen={onOpen} onChange={onChange} />
      </div>
      {role !== "ai" && <MarketAlerts onSent={load} />}
      <Broadcast history={history} status={status} reload={load} />
    </div>
  );
}
