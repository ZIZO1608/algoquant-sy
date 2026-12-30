import { CircleCheck, CircleSlash, Eye, FlaskConical, Play, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Select } from "../../components/Select";
import { Empty, Field, Modal, Panel, Skeleton, Toggle, useAction } from "./kit";
import { ago, api, fmt, send, type Json } from "./lib";
import { isAr, tr, trServer, trx } from "./tr";

// The research engine (research/): its studies, why a timeframe was refused, approvals, and the owner's decisions.

const MODE: Record<string, string> = { scalp: tr("Scalping"), long: tr("Long term") };
const GATES: [string, string, string][] = [
  ["min_events", tr("Fewest signals"), tr("In the validation period.")],
  ["min_resolved_trades", tr("Fewest finished trades"), tr("In the validation period.")],
  ["min_oos_folds", tr("Fewest re-studies with trades"), tr("How many separate re-studies must have produced those trades.")],
  ["max_drawdown_pct", tr("Largest drop allowed (%)"), tr("Open losses included, at 1% risk per trade.")],
  ["min_coverage_pct", tr("Least price data (%)"), tr("Share of the expected candles that really exist.")],
  ["max_ambiguous_pct", tr("Most unclear trades (%)"), tr("One candle touched both the stop and the target. They count as a stop.")],
  ["max_cost_stress_degradation", tr("Most result lost when costs grow (0 to 1)"), tr("When costs are 1.5 times higher. 0.5 = it may lose half.")],
];
const REASON: Record<string, string> = {
  MIN_EVENTS: tr("too few signals"), MIN_RESOLVED_TRADES: tr("too few finished trades"), MIN_OOS_FOLDS: tr("too few re-studies with trades"), MAX_DRAWDOWN_PCT: tr("drop too large"),
  MIN_COVERAGE_PCT: tr("missing price data"), MAX_AMBIGUOUS_PCT: tr("too many unclear trades"), MAX_COST_STRESS_DEGRADATION: tr("too sensitive to costs"),
  VALIDATION_EXPECTANCY_NOT_POSITIVE: tr("lost money in validation"), FINAL_TEST_NOT_POSITIVE: tr("lost money in the final test"), NEEDS_BID_ASK_QUOTES: tr("needs Bid/Ask prices"), NO_CURRENT_SETTING: tr("no setting to use now"), NO_CANDIDATE: tr("no timeframe made money"),
};
const LABEL: Record<string, string> = { costs_approved: tr("costs"), execution_scalp: tr("scalping prices"), execution_long: tr("long-term prices"), ...Object.fromEntries(GATES.map(([k, n]) => [k, n.toLowerCase()])) };
const reason = (r: string) => {
  const [a, b] = r.split(":");
  if (a === "OWNER_DECISION") return tr("waiting for your decision: {0}", LABEL[b] ?? b);
  return b && REASON[b.trim()] ? `${a}: ${REASON[b.trim()]}` : (REASON[r] ?? r);
};
const TONE: Record<string, string> = { APPROVED: "border-emerald-400/40 text-emerald-300", CANDIDATE: "border-amber-400/40 text-amber-300", SUSPENDED: "border-rose-400/40 text-rose-300" };
const Tag = ({ s }: { s: string }) => <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${TONE[s] ?? "border-ink-line text-mute"}`}>{tr(s.toLowerCase().replace(/_/g, " "))}</span>;
const n = (v: number | null | undefined, d = 2) => (v == null ? "–" : v.toFixed(d));

function Decisions({ data, onSaved }: { data: Json; onSaved: () => void }) {
  const p = data.policy;
  const start = () => ({ ...Object.fromEntries(GATES.map(([k]) => [k, p.gates[k] ?? ""])), switch_margin: p.switch_margin }) as Record<string, string | number>;
  const [v, setV] = useState(start);
  const [o, setO] = useState<Json>({ costs_approved: p.costs_approved === true, execution_scalp: p.execution_scalp ?? "", execution_long: p.execution_long ?? "", publish_mode: p.publish_mode, show_params_to_clients: p.show_params_to_clients });
  const { run, busy } = useAction();
  const val = (k: string) => (String(v[k]).trim() === "" ? null : Number(v[k]));
  const save = () =>
    run(async () => {
      await api("/research/policy", send("POST", {
        change: {
          gates: Object.fromEntries(GATES.map(([k]) => [k, val(k)])), switch_margin: val("switch_margin") ?? 0,
          costs_approved: o.costs_approved ? true : null, execution_scalp: o.execution_scalp || null, execution_long: o.execution_long || null,
          publish_mode: o.publish_mode, show_params_to_clients: o.show_params_to_clients,
        },
      }));
      onSaved();
    }, tr("Saved. Everything is studied again with these rules."));
  const num = (k: string) => <input className="input" type="number" step="any" min={0} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} placeholder={tr("Not decided")} />;
  const exec = [{ value: "", label: tr("Not decided") }, { value: "bars", label: tr("Candles (stop first when unclear)") }, { value: "quotes", label: tr("Bid/Ask ticks only") }];
  return (
    <Panel title={tr("Owner decisions")} tour="research-decisions" action={<span className="text-xs text-mute">{trx("version {0}", data.policy_version)}</span>}>
      <p className="mb-5 text-sm text-mute">{tr("Nothing can be published while one of these is empty. They are your rules: the engine suggests no numbers. Saving studies everything again.")}</p>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {GATES.map(([k, label, hint]) => <Field key={k} label={label} hint={hint}>{num(k)}</Field>)}
        <Field label={tr("Prices for scalping")} hint={tr("Candles can't tell what was touched first inside 5 minutes.")}><Select value={o.execution_scalp} onChange={(x) => setO({ ...o, execution_scalp: x })} options={exec} /></Field>
        <Field label={tr("Prices for long term")}><Select value={o.execution_long} onChange={(x) => setO({ ...o, execution_long: x })} options={exec} /></Field>
        <Field label={tr("Points needed to replace a winner")} hint={tr("A new timeframe must score this much higher.")}>{num("switch_margin")}</Field>
        <Field label={tr("Publishing")} hint={tr("Either way, new numbers for a timeframe you approved go live by themselves while they pass every check.")}>
          <Select value={o.publish_mode} onChange={(x) => setO({ ...o, publish_mode: x })} options={[{ value: "manual", label: tr("Wait for my approval") }, { value: "auto", label: tr("By itself when every check passes") }]} />
        </Field>
      </div>
      <div className="mt-6 space-y-5 border-t border-ink-line pt-5">
        <Toggle
          checked={o.costs_approved}
          onChange={(x) => setO({ ...o, costs_approved: x })}
          label={tr("I checked the trading costs")}
          hint={Object.entries(data.costs as Record<string, Json>).map(([s, c]) => tr("{0}: spread {1}% of the price, commission {2}%, cost per night {3}", s, (c.spread * 100).toFixed(3), (c.commission * 100).toFixed(4), c.swap_per_day ? `${(c.swap_per_day * 100).toFixed(3)}%` : tr("0 (not known yet)"))).join(" · ")}
        />
        <Toggle checked={o.show_params_to_clients} onChange={(x) => setO({ ...o, show_params_to_clients: x })} label={tr("Show visitors the indicator's numbers")} hint={tr("Off: they see the timeframe, the levels and the results, not the settings behind them.")} />
      </div>
      <button className="btn-primary mt-6" disabled={busy} onClick={save}>{tr("Save decisions")}</button>
    </Panel>
  );
}

// The engine keeps minutes of the UTC day; the admin sees the clock of their own computer.
const DAY_MIN = 1440;
const shift = (min: number, by: number) => (((min + by) % DAY_MIN) + DAY_MIN) % DAY_MIN;
const toLocal = (min: number) => shift(min, -new Date().getTimezoneOffset());
const toUtc = (min: number) => shift(min, new Date().getTimezoneOffset());
const clock = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h * 60), label: clock(h * 60) }));

function Schedule({ s, onSaved }: { s: Json; onSaved: () => void }) {
  const [every, setEvery] = useState<string>(s.every_hours ? String(s.every_hours) : "");
  const [own, setOwn] = useState(!s.every_hours);
  const [limited, setLimited] = useState(s.from_min !== null);
  const [from, setFrom] = useState(String(toLocal(s.from_min ?? toUtc(22 * 60))));
  const [to, setTo] = useState(String(toLocal(s.to_min ?? toUtc(6 * 60))));
  const [auto, setAuto] = useState<boolean>(s.auto_trial);
  const { run, busy } = useAction();
  const n = Number(every);
  const wrong = !own && !(Number.isInteger(n) && n >= 1 && n <= 720) ? tr("Write a whole number of hours, from 1 to 720.") : limited && from === to ? tr("Choose two different hours.") : "";
  const save = () =>
    run(async () => {
      await api("/research/schedule", send("POST", { change: { every_hours: own ? null : n, from_min: limited ? toUtc(Number(from)) : null, to_min: limited ? toUtc(Number(to)) : null, auto_trial: auto } }));
      onSaved();
    }, tr("Saved. Nothing had to be studied again."));
  // a window saved from a half-hour time zone still shows its own hour
  const hours = (v: string) => (HOURS.some((h) => h.value === v) ? HOURS : [{ value: v, label: clock(Number(v)) }, ...HOURS]);
  return (
    <Panel title={tr("Automatic studies")} tour="research-schedule">
      <p className="mb-5 text-sm text-mute">{tr("The engine studies every indicator again by itself, day and night. Study now never waits for these hours.")}</p>
      <div data-tour="research-hours" className="grid gap-5 sm:grid-cols-2">
        <Field label={tr("How often")} hint={own ? tr("After 8 to 48 new candles, whichever number tested best for that indicator.") : tr("Counted from the last study. Nothing is studied while the market is closed, because there are no new prices.")}>
          <Select value={own ? "own" : "hours"} onChange={(x) => { setOwn(x === "own"); if (x !== "own" && !every) setEvery("24"); }} options={[{ value: "own", label: tr("The engine decides (recommended)") }, { value: "hours", label: tr("After the hours I choose") }]} />
        </Field>
        {!own && <Field label={tr("Hours between two studies")}><input className="input" type="number" min={1} max={720} step={1} value={every} onChange={(e) => setEvery(e.target.value)} /></Field>}
      </div>
      <div className="mt-6 space-y-5 border-t border-ink-line pt-5">
        <Toggle checked={limited} onChange={setLimited} label={tr("Only between two hours")} hint={tr("For example at night. A study that has started is always finished.")} />
        {limited && (
          <div className="grid grid-cols-2 gap-5 sm:max-w-sm">
            <Field label={tr("From")}><Select value={from} onChange={setFrom} options={hours(from)} /></Field>
            <Field label={tr("To")}><Select value={to} onChange={setTo} options={hours(to)} /></Field>
          </div>
        )}
        <div data-tour="research-auto">
          <Toggle checked={auto} onChange={setAuto} label={tr("Start private trials by itself")} hint={tr("A model that passes is followed privately at once, and you get a notification. Visitors see nothing until you press Publish.")} />
        </div>
      </div>
      <p className="mt-5 text-xs leading-relaxed text-mute">{tr("Published models and running trials keep the rhythm they were tested with. Studying more often doesn't make a model better.")}</p>
      {wrong && <p role="alert" className="mt-3 text-sm text-rose-200">{wrong}</p>}
      <button className="btn-primary mt-5" disabled={busy || Boolean(wrong)} onClick={save}>{tr("Save study hours")}</button>
    </Panel>
  );
}

function RunDetails({ id, onClose, act }: { id: number; onClose: () => void; act: (version: string, action: string) => Promise<void> }) {
  const [r, setR] = useState<Json | null>(null);
  const { run } = useAction();
  const load = useCallback(() => run(() => api<Json>(`/research/runs/${id}`).then(setR)), [id, run]);
  useEffect(() => void load(), [load]);
  const rank: string[] = r?.study?.ranking ?? [];
  const rows = [...((r?.timeframes ?? []) as Json[])].sort((a, b) => (rank.indexOf(a.timeframe) + 1 || 99) - (rank.indexOf(b.timeframe) + 1 || 99));
  return (
    <Modal open wide onClose={onClose} title={r ? tr("{0} · {1} · {2} · study {3}", r.symbol, r.indicator, MODE[r.mode], id) : tr("Study")}>
      {!r ? <Skeleton className="h-60" /> : (
        <div className="space-y-6">
          <p className="text-sm text-mute">
            {trx("{0}Prices from {1}{2}{3}. Decisions version {4}.", r.finished_at && <>{trx("Finished {0}.", fmt(r.finished_at))}{" "}</>, r.provider || "–", r.cutoff ? tr(" up to {0}", fmt(new Date(r.cutoff).toISOString())) : "", r.study?.quality?.coverage != null ? tr(", {0}% of the candles", (r.study.quality.coverage * 100).toFixed(1)) : "", r.policy_version)}</p>
          {r.study?.error && <p className="rounded-xl border border-rose-400/40 bg-rose-950/40 p-3 text-sm text-rose-200">{r.study.error}</p>}
          <div className="overflow-x-auto rounded-xl border border-ink-line">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-ink-line text-xs text-mute">{[tr("Timeframe"), tr("Score"), tr("Trades"), tr("Avg R"), "PF", tr("Drop"), tr("Final test R"), tr("Result")].map((h) => <th key={h} className="px-3 py-2 text-start font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-ink-line/60">
                {rows.map((t) => (
                  <tr key={t.timeframe} className={t.timeframe === r.study?.winner ? "bg-emerald-500/5" : ""}>
                    <td className="px-3 py-2.5 font-bold">{t.timeframe}</td>
                    <td className="px-3 py-2.5 tabular-nums">{n(t.score, 1)}</td>
                    <td className="px-3 py-2.5 tabular-nums">{t.validation?.n ?? "–"}</td>
                    <td className="px-3 py-2.5 tabular-nums">{n(t.validation?.expectancy_r, 3)}</td>
                    <td className="px-3 py-2.5 tabular-nums">{n(t.validation?.profit_factor)}</td>
                    <td className="px-3 py-2.5 tabular-nums">{t.validation?.max_drawdown_pct == null ? "–" : `${n(t.validation.max_drawdown_pct, 1)}%`}</td>
                    <td className="px-3 py-2.5 tabular-nums">{n(t.test?.expectancy_r, 3)}</td>
                    <td className="max-w-[260px] px-3 py-2.5 text-xs leading-relaxed text-mute">{t.status === "OK" ? (t.failed?.length ? t.failed.map(reason).join("; ") : <b className="text-emerald-300">{tr("passed")}</b>) : reason(t.reason ?? t.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-mute">{tr("The final test only confirms or refuses the best timeframe. Don't pick another one because of its final test number: that would make the test worthless.")}</p>
          {r.versions?.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-bold">{tr("Versions")}</h3>
              <ul className="divide-y divide-ink-line/60 rounded-xl border border-ink-line">
                {(r.versions as Json[]).map((v) => (
                  <li key={v.version} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0 flex-1"><b className="break-all">{v.version}</b> · {v.timeframe}<span className="block text-xs text-mute">{fmt(v.effective_at ?? v.created_at)}{v.approver ? tr(" by {0}", v.approver) : ""}{v.reason ? ` · ${v.reason}` : ""}</span></span>
                    <Tag s={v.status} />
                    {v.status === "SUPERSEDED" && <button className="btn-ghost px-3 text-xs" onClick={() => act(v.version, "rollback").then(load)}>{tr("Go back to this")}</button>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

const signed = (v: number | null | undefined, d = 2) => (v == null ? "–" : `${v > 0 ? "+" : ""}${v.toFixed(d)} R`);
const tone = (v: number | null | undefined) => (!v ? "" : v > 0 ? "text-emerald-300" : "text-rose-300");
const at = (ms: number) => fmt(new Date(ms).toISOString());
const ENDED: Record<string, string> = { TARGET_REACHED: tr("Target"), STOP_REACHED: tr("Stop"), EXPIRED: tr("Time ran out") };

function Trials({ list, goal, open, stop }: { list: Json[]; goal: number | null; open: (id: number) => void; stop: (t: Json) => void }) {
  return (
    <Panel title={tr("Private trials")} pad={false} tour="research-trials">
      <p className="px-5 pt-4 text-sm text-mute">{tr("Models followed on new prices before you decide. Visitors never see them, even when the public page is on. R is the amount risked on one trade.")}</p>
      <ul className="mt-2 divide-y divide-ink-line/60">
        {list.map((t, i) => (
          <li key={t.id} data-tour={i === 0 ? "research-trial" : undefined} className="space-y-3 px-5 py-4">
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 font-bold max-sm:basis-full">{t.symbol} · {t.indicator} · {t.timeframe} <span className="font-semibold text-mute">· {MODE[t.mode]}</span></p>
              <span className="text-xs text-mute">{t.ended_at ? tr("{0} to {1}", fmt(t.started_at), fmt(t.ended_at)) : tr("Since {0}", fmt(t.started_at))}</span>
              <button className="btn-ghost px-3 text-xs" onClick={() => open(t.id)}>{tr("Signals")}</button>
              {!t.ended_at && <button className="btn-ghost px-3 text-xs" onClick={() => stop(t)}>{isAr ? "إيقاف" : "Stop"}</button>}
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {([
                [tr("Finished trades"), goal ? tr("{0} of {1}", t.finished, goal) : t.finished, ""],
                [tr("Total"), t.finished ? signed(t.total_r) : "–", tone(t.finished ? t.total_r : null)],
                [tr("Average per trade"), signed(t.average_r, 3), tone(t.average_r)],
                [tr("Average in the study"), signed(t.expected_r, 3), ""],
              ] as [string, ReactNode, string][]).map(([k, v, c]) => <div key={k}><dt className="text-xs text-mute">{k}</dt><dd className={`font-bold tabular-nums ${c}`}>{v}</dd></div>)}
            </dl>
            {!t.ended_at && (t.paused || t.note) && (
              <p className="text-xs text-amber-200">{t.paused ? tr("No new signals for now: ") : tr("Still followed, but the last study did not pass: ")}{String(t.note).split(",").map(reason).join("; ")}</p>
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function TrialDetails({ id, onClose }: { id: number; onClose: () => void }) {
  const [t, setT] = useState<Json | null>(null);
  const [failed, setFailed] = useState("");
  useEffect(() => void api<Json>(`/research/trials/${id}`).then(setT).catch((e) => setFailed(e.message)), [id]);
  return (
    <Modal open wide onClose={onClose} title={t ? tr("Private trial · {0} · {1} · {2}", t.symbol, t.indicator, t.timeframe) : tr("Private trial")}>
      {failed ? <p role="alert" className="text-sm text-rose-200">{failed}</p> : !t ? <Skeleton className="h-60" /> : !t.rows.length ? (
        <Empty icon={Eye} title={tr("No signals yet")} text={tr("The first one appears when a candle closes with a signal.")} />
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-mute">{trx("{0} finished, {1} of them won. Total {2}, costs included.", t.finished, t.won, <b className={tone(t.total_r)}>{t.finished ? signed(t.total_r) : "–"}</b>)}</p>
          <div className="overflow-x-auto rounded-xl border border-ink-line">
            <table className="w-full min-w-[680px] text-sm">
              <thead><tr className="border-b border-ink-line text-xs text-mute">{[tr("Opened"), tr("Side"), tr("Entry"), tr("Stop"), tr("Target"), tr("How it ended"), tr("Result")].map((h) => <th key={h} className="px-3 py-2 text-start font-semibold">{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-ink-line/60">
                {(t.rows as Json[]).map((r) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2.5 text-xs">{at(r.entry_time)}</td>
                    <td className="px-3 py-2.5 font-bold">{r.side === "BUY" ? tr("Buy") : tr("Sell")}</td>
                    {[r.entry_ref, r.sl, r.tp].map((v: number, i) => <td key={i} className="px-3 py-2.5 tabular-nums">{v.toFixed(2)}</td>)}
                    <td className="px-3 py-2.5 text-xs text-mute">{r.status ? <>{ENDED[r.status] ?? r.status}<span className="block">{at(r.exit_time)}</span></> : <b className="text-amber-300">{tr("Open")}</b>}</td>
                    <td className={`px-3 py-2.5 font-bold tabular-nums ${tone(r.net_r)}`}>{signed(r.net_r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}

function Row({ r, act, study, open, trying }: { r: Json; trying: boolean; act: (version: string, action: string) => Promise<void>; study: () => void; open: () => void }) {
  const working = r.state === "running" || r.state === "queued";
  const line = (icon: ReactNode, text: ReactNode, buttons?: ReactNode) => <div className="flex flex-wrap items-center gap-2 text-sm"><span className="shrink-0">{icon}</span><span className="min-w-0 flex-1">{text}</span>{buttons}</div>;
  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 font-bold max-sm:basis-full">{r.symbol} · {r.indicator} <span className="font-semibold text-mute">· {MODE[r.mode]}</span></p>
        <span className="text-xs text-mute">{r.state === "running" ? tr("Studying {0}", r.progress) : r.state === "queued" ? tr("Waiting for its turn") : r.last_success ? tr("Studied {0}{1}", ago(r.last_success), r.next_due ? tr(" · next {0}", Date.parse(r.next_due) > Date.now() + 60_000 ? tr("about {0}", fmt(r.next_due)) : tr("soon")) : "") : ""}</span>
        {r.run && <button className="btn-ghost px-3 text-xs" onClick={open}>{tr("Details")}</button>}
        <button className="btn-ghost px-3 text-xs" disabled={working} onClick={study}><Play size={13} />{" "}{tr("Study now")}</button>
      </div>
      {r.error && line(<TriangleAlert size={16} className="text-rose-300" />, <span className="text-rose-200">{trServer(r.error)}</span>)}
      {r.winner
        ? line(<CircleCheck size={16} className="text-emerald-300" />, <>{trx("On the site: {0}, score {1}, since {2}", <b>{r.winner.timeframe}</b>, n(r.winner.score, 1), fmt(r.winner.effective_at))}</>, <button className="btn-ghost px-3 text-xs" onClick={() => act(r.winner.version, "suspend")}>{tr("Take off the site")}</button>)
        : line(<CircleSlash size={16} className="text-mute" />, <span className="text-mute">{trx("Nothing on the site.{0}", r.candidate ? "" : r.run?.closest ? tr(" Closest was {0}: {1}.", r.run.closest.timeframe, r.run.closest.reasons.map(reason).join("; ")) : r.run?.reasons?.length ? ` ${r.run.reasons.map(reason).join("; ")}.` : "")}</span>)}
      {r.candidate &&
        line(<FlaskConical size={16} className="text-amber-300" />, <>{trx("Waiting for you: {0}, score {1}", <b>{r.candidate.timeframe}</b>, n(r.candidate.score, 1))}{r.candidate.blocked && <span className="block text-xs text-amber-200">{trServer(r.candidate.blocked)}</span>}</>, (
          <span data-tour="research-try" className="flex flex-wrap gap-2 max-sm:basis-full">
            {trying ? <span className="self-center text-xs font-semibold text-mute">{tr("In a private trial")}</span> : <button className="btn-ghost px-3 text-xs" onClick={() => act(r.candidate.version, "try")}><Eye size={13} />{" "}{tr("Try privately")}</button>}
            <button className="btn-primary px-3 text-xs" disabled={Boolean(r.candidate.blocked)} onClick={() => act(r.candidate.version, "publish")}>{tr("Publish")}</button>
            <button className="btn-ghost px-3 text-xs" onClick={() => act(r.candidate.version, "reject")}>{tr("Turn down")}</button>
          </span>
        ))}
    </li>
  );
}

export function Research() {
  const [data, setData] = useState<Json | null>(null);
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [trial, setTrial] = useState<number | null>(null);
  const [stopping, setStopping] = useState<Json | null>(null);
  const { run } = useAction();
  const load = useCallback(() => api<Json>("/research/overview").then((j) => (setData(j), setFailed(""))).catch((e) => setFailed(e.message)), []);
  useEffect(() => {
    void load();
    const id = window.setInterval(() => document.visibilityState === "visible" && void load(), 10_000);
    return () => clearInterval(id);
  }, [load]);
  const SAID: Record<string, string> = { publish: tr("It's on the site."), reject: tr("Turned down."), suspend: tr("Taken off the site."), rollback: tr("The earlier version is back."), try: tr("The private trial has started. Only the admin can see it."), stop_try: tr("The trial is stopped. Its results stay here.") };
  const act = async (version: string, action: string) => {
    await run(() => api("/research/winners", send("POST", { version, action })), SAID[action]);
    await load();
  };
  if (!data) return failed ? <Panel><Empty icon={FlaskConical} title={tr("The research engine isn't there")} text={failed} /></Panel> : <Skeleton className="h-72" />;
  const trials: Json[] = data.trials ?? []; // an engine from before trials doesn't send them
  return (
    <div className="space-y-6">
      {failed && <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">{failed}</p>}
      <Panel title={tr("Studies")} pad={false} tour="research-studies">
        {data.rows.length ? (
          <ul className="divide-y divide-ink-line/60">
            {(data.rows as Json[]).map((r) => {
              const key = { mode: r.mode, symbol: r.symbol, indicator: r.indicator };
              return <Row key={Object.values(key).join()} r={r} act={act} trying={trials.some((t) => !t.ended_at && t.mode === r.mode && t.symbol === r.symbol && t.indicator === r.indicator)} open={() => setOpen(r.run.id)} study={() => void run(() => api("/research/runs", send("POST", key)), tr("It will start in a moment.")).then(load)} />;
            })}
          </ul>
        ) : <Empty icon={FlaskConical} title={tr("No studies yet")} text={tr("They appear here once the engine's worker has started.")} />}
      </Panel>
      {trials.length > 0 && <Trials list={trials} goal={data.policy.gates.min_resolved_trades} open={setTrial} stop={setStopping} />}
      <Panel title={tr("Prices")}>
        <ul className="space-y-2 text-sm">
          {(data.prices as Json[]).map((p) => (
            <li key={p.symbol + p.base} className="flex flex-wrap gap-x-3">
              <b>{p.symbol} {p.base}</b>
              <span className="text-mute">{trx("{0}, last candle {1}", p.provider, p.last ? fmt(new Date(p.last).toISOString()) : tr("none"))}</span>
              {Boolean(p.stale) && <span className="font-semibold text-amber-300">{tr("late")}</span>}
              {p.note && <span className="w-full text-xs text-rose-300">{p.note}</span>}
            </li>
          ))}
          {!data.prices.length && <li className="text-mute">{tr("None yet.")}</li>}
        </ul>
      </Panel>
      {data.schedule && <Schedule key={JSON.stringify(data.schedule)} s={data.schedule} onSaved={load} />}
      <Decisions key={data.policy_version} data={data} onSaved={load} />
      {open !== null && <RunDetails id={open} onClose={() => { setOpen(null); void load(); }} act={act} />}
      {trial !== null && <TrialDetails id={trial} onClose={() => setTrial(null)} />}
      {stopping && (
        <Modal open onClose={() => setStopping(null)} title={tr("Stop this trial?")}>
          <p className="text-sm text-mute">{trx("{0} · {1} · {2} gets no more signals. Its results stay in the list. Starting again begins a new trial from zero.", stopping.symbol, stopping.indicator, stopping.timeframe)}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <button className="btn-primary" onClick={() => { setStopping(null); void act(stopping.version, "stop_try"); }}>{tr("Stop the trial")}</button>
            <button className="btn-ghost" onClick={() => setStopping(null)}>{tr("Keep it")}</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
