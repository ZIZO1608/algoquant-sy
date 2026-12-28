import { CircleCheck, CircleSlash, FlaskConical, Play, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Select } from "../../components/Select";
import { Empty, Field, Modal, Panel, Skeleton, Toggle, useAction } from "./kit";
import { ago, api, fmt, send, type Json } from "./lib";

// The research engine (research/): its studies, why a timeframe was refused, approvals, and the owner's decisions.

const MODE: Record<string, string> = { scalp: "Scalping", long: "Long term" };
const GATES: [string, string, string][] = [
  ["min_events", "Fewest signals", "In the validation period."],
  ["min_resolved_trades", "Fewest finished trades", "In the validation period."],
  ["min_oos_folds", "Fewest re-studies with trades", "How many separate re-studies must have produced those trades."],
  ["max_drawdown_pct", "Largest drop allowed (%)", "Open losses included, at 1% risk per trade."],
  ["min_coverage_pct", "Least price data (%)", "Share of the expected candles that really exist."],
  ["max_ambiguous_pct", "Most unclear trades (%)", "One candle touched both the stop and the target. They count as a stop."],
  ["max_cost_stress_degradation", "Most result lost when costs grow (0 to 1)", "When costs are 1.5 times higher. 0.5 = it may lose half."],
];
const REASON: Record<string, string> = {
  MIN_EVENTS: "too few signals", MIN_RESOLVED_TRADES: "too few finished trades", MIN_OOS_FOLDS: "too few re-studies with trades", MAX_DRAWDOWN_PCT: "drop too large",
  MIN_COVERAGE_PCT: "missing price data", MAX_AMBIGUOUS_PCT: "too many unclear trades", MAX_COST_STRESS_DEGRADATION: "too sensitive to costs",
  VALIDATION_EXPECTANCY_NOT_POSITIVE: "lost money in validation", FINAL_TEST_NOT_POSITIVE: "lost money in the final test", NEEDS_BID_ASK_QUOTES: "needs Bid/Ask prices", NO_CURRENT_SETTING: "no setting to use now", NO_CANDIDATE: "no timeframe made money",
};
const LABEL: Record<string, string> = { costs_approved: "costs", execution_scalp: "scalping prices", execution_long: "long-term prices", ...Object.fromEntries(GATES.map(([k, n]) => [k, n.toLowerCase()])) };
const reason = (r: string) => {
  const [a, b] = r.split(":");
  if (a === "OWNER_DECISION") return `waiting for your decision: ${LABEL[b] ?? b}`;
  return b && REASON[b.trim()] ? `${a}: ${REASON[b.trim()]}` : (REASON[r] ?? r);
};
const TONE: Record<string, string> = { APPROVED: "border-emerald-400/40 text-emerald-300", CANDIDATE: "border-amber-400/40 text-amber-300", SUSPENDED: "border-rose-400/40 text-rose-300" };
const Tag = ({ s }: { s: string }) => <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${TONE[s] ?? "border-ink-line text-mute"}`}>{s.toLowerCase().replace(/_/g, " ")}</span>;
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
    }, "Saved. Everything is studied again with these rules.");
  const num = (k: string) => <input className="input" type="number" step="any" min={0} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} placeholder="Not decided" />;
  const exec = [{ value: "", label: "Not decided" }, { value: "bars", label: "Candles (stop first when unclear)" }, { value: "quotes", label: "Bid/Ask ticks only" }];
  return (
    <Panel title="Owner decisions" action={<span className="text-xs text-mute">version {data.policy_version}</span>}>
      <p className="mb-5 text-sm text-mute">Nothing can be published while one of these is empty. They are your rules: the engine suggests no numbers. Saving studies everything again.</p>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {GATES.map(([k, label, hint]) => <Field key={k} label={label} hint={hint}>{num(k)}</Field>)}
        <Field label="Prices for scalping" hint="Candles can't tell what was touched first inside 5 minutes."><Select value={o.execution_scalp} onChange={(x) => setO({ ...o, execution_scalp: x })} options={exec} /></Field>
        <Field label="Prices for long term"><Select value={o.execution_long} onChange={(x) => setO({ ...o, execution_long: x })} options={exec} /></Field>
        <Field label="Points needed to replace a winner" hint="A new timeframe must score this much higher.">{num("switch_margin")}</Field>
        <Field label="Publishing" hint="Either way, new numbers for a timeframe you approved go live by themselves while they pass every check.">
          <Select value={o.publish_mode} onChange={(x) => setO({ ...o, publish_mode: x })} options={[{ value: "manual", label: "Wait for my approval" }, { value: "auto", label: "By itself when every check passes" }]} />
        </Field>
      </div>
      <div className="mt-6 space-y-5 border-t border-ink-line pt-5">
        <Toggle
          checked={o.costs_approved}
          onChange={(x) => setO({ ...o, costs_approved: x })}
          label="I checked the trading costs"
          hint={Object.entries(data.costs as Record<string, Json>).map(([s, c]) => `${s}: spread ${(c.spread * 100).toFixed(3)}% of the price, commission ${(c.commission * 100).toFixed(4)}%, cost per night ${c.swap_per_day ? `${(c.swap_per_day * 100).toFixed(3)}%` : "0 (not known yet)"}`).join(" · ")}
        />
        <Toggle checked={o.show_params_to_clients} onChange={(x) => setO({ ...o, show_params_to_clients: x })} label="Show visitors the indicator's numbers" hint="Off: they see the timeframe, the levels and the results, not the settings behind them." />
      </div>
      <button className="btn-primary mt-6" disabled={busy} onClick={save}>Save decisions</button>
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
    <Modal open wide onClose={onClose} title={r ? `${r.symbol} · ${r.indicator} · ${MODE[r.mode]} · study ${id}` : "Study"}>
      {!r ? <Skeleton className="h-60" /> : (
        <div className="space-y-6">
          <p className="text-sm text-mute">
            {r.finished_at && <>Finished {fmt(r.finished_at)}. </>}Prices from {r.provider || "–"}{r.cutoff ? ` up to ${fmt(new Date(r.cutoff).toISOString())}` : ""}{r.study?.quality?.coverage != null ? `, ${(r.study.quality.coverage * 100).toFixed(1)}% of the candles` : ""}. Decisions version {r.policy_version}.
          </p>
          {r.study?.error && <p className="rounded-xl border border-rose-400/40 bg-rose-950/40 p-3 text-sm text-rose-200">{r.study.error}</p>}
          <div className="overflow-x-auto rounded-xl border border-ink-line">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="border-b border-ink-line text-xs text-mute">{["Timeframe", "Score", "Trades", "Avg R", "PF", "Drop", "Final test R", "Result"].map((h) => <th key={h} className="px-3 py-2 text-start font-semibold">{h}</th>)}</tr></thead>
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
                    <td className="max-w-[260px] px-3 py-2.5 text-xs leading-relaxed text-mute">{t.status === "OK" ? (t.failed?.length ? t.failed.map(reason).join("; ") : <b className="text-emerald-300">passed</b>) : reason(t.reason ?? t.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs leading-relaxed text-mute">The final test only confirms or refuses the best timeframe. Don't pick another one because of its final test number: that would make the test worthless.</p>
          {r.versions?.length > 0 && (
            <div>
              <h3 className="mb-2 text-sm font-bold">Versions</h3>
              <ul className="divide-y divide-ink-line/60 rounded-xl border border-ink-line">
                {(r.versions as Json[]).map((v) => (
                  <li key={v.version} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                    <span className="min-w-0 flex-1"><b className="break-all">{v.version}</b> · {v.timeframe}<span className="block text-xs text-mute">{fmt(v.effective_at ?? v.created_at)}{v.approver ? ` by ${v.approver}` : ""}{v.reason ? ` · ${v.reason}` : ""}</span></span>
                    <Tag s={v.status} />
                    {v.status === "SUPERSEDED" && <button className="btn-ghost px-3 text-xs" onClick={() => act(v.version, "rollback").then(load)}>Go back to this</button>}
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

function Row({ r, act, study, open }: { r: Json; act: (version: string, action: string) => Promise<void>; study: () => void; open: () => void }) {
  const working = r.state === "running" || r.state === "queued";
  const line = (icon: ReactNode, text: ReactNode, buttons?: ReactNode) => <div className="flex flex-wrap items-center gap-2 text-sm"><span className="shrink-0">{icon}</span><span className="min-w-0 flex-1">{text}</span>{buttons}</div>;
  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 font-bold max-sm:basis-full">{r.symbol} · {r.indicator} <span className="font-semibold text-mute">· {MODE[r.mode]}</span></p>
        <span className="text-xs text-mute">{r.state === "running" ? `Studying ${r.progress}` : r.state === "queued" ? "Waiting for its turn" : r.last_success ? `Studied ${ago(r.last_success)}` : ""}</span>
        {r.run && <button className="btn-ghost px-3 text-xs" onClick={open}>Details</button>}
        <button className="btn-ghost px-3 text-xs" disabled={working} onClick={study}><Play size={13} /> Study now</button>
      </div>
      {r.error && line(<TriangleAlert size={16} className="text-rose-300" />, <span className="text-rose-200">{r.error}</span>)}
      {r.winner
        ? line(<CircleCheck size={16} className="text-emerald-300" />, <>On the site: <b>{r.winner.timeframe}</b>, score {n(r.winner.score, 1)}, since {fmt(r.winner.effective_at)}</>, <button className="btn-ghost px-3 text-xs" onClick={() => act(r.winner.version, "suspend")}>Take off the site</button>)
        : line(<CircleSlash size={16} className="text-mute" />, <span className="text-mute">Nothing on the site.{r.run?.closest ? ` Closest was ${r.run.closest.timeframe}: ${r.run.closest.reasons.map(reason).join("; ")}.` : r.run?.reasons?.length ? ` ${r.run.reasons.map(reason).join("; ")}.` : ""}</span>)}
      {r.candidate &&
        line(<FlaskConical size={16} className="text-amber-300" />, <>Waiting for you: <b>{r.candidate.timeframe}</b>, score {n(r.candidate.score, 1)}{r.candidate.blocked && <span className="block text-xs text-amber-200">{r.candidate.blocked}</span>}</>, (
          <span className="flex gap-2">
            <button className="btn-primary px-3 text-xs" disabled={Boolean(r.candidate.blocked)} onClick={() => act(r.candidate.version, "publish")}>Publish</button>
            <button className="btn-ghost px-3 text-xs" onClick={() => act(r.candidate.version, "reject")}>Turn down</button>
          </span>
        ))}
    </li>
  );
}

export function Research() {
  const [data, setData] = useState<Json | null>(null);
  const [failed, setFailed] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const { run } = useAction();
  const load = useCallback(() => api<Json>("/research/overview").then((j) => (setData(j), setFailed(""))).catch((e) => setFailed(e.message)), []);
  useEffect(() => {
    void load();
    const id = window.setInterval(() => document.visibilityState === "visible" && void load(), 10_000);
    return () => clearInterval(id);
  }, [load]);
  const SAID: Record<string, string> = { publish: "It's on the site.", reject: "Turned down.", suspend: "Taken off the site.", rollback: "The earlier version is back." };
  const act = async (version: string, action: string) => {
    await run(() => api("/research/winners", send("POST", { version, action })), SAID[action]);
    await load();
  };
  if (!data) return failed ? <Panel><Empty icon={FlaskConical} title="The research engine isn't there" text={failed} /></Panel> : <Skeleton className="h-72" />;
  return (
    <div className="space-y-6">
      {failed && <p role="alert" className="rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">{failed}</p>}
      <Panel title="Studies" pad={false}>
        {data.rows.length ? (
          <ul className="divide-y divide-ink-line/60">
            {(data.rows as Json[]).map((r) => {
              const key = { mode: r.mode, symbol: r.symbol, indicator: r.indicator };
              return <Row key={Object.values(key).join()} r={r} act={act} open={() => setOpen(r.run.id)} study={() => void run(() => api("/research/runs", send("POST", key)), "It will start in a moment.").then(load)} />;
            })}
          </ul>
        ) : <Empty icon={FlaskConical} title="No studies yet" text="They appear here once the engine's worker has started." />}
      </Panel>
      <Panel title="Prices">
        <ul className="space-y-2 text-sm">
          {(data.prices as Json[]).map((p) => (
            <li key={p.symbol + p.base} className="flex flex-wrap gap-x-3">
              <b>{p.symbol} {p.base}</b>
              <span className="text-mute">{p.provider}, last candle {p.last ? fmt(new Date(p.last).toISOString()) : "none"}</span>
              {Boolean(p.stale) && <span className="font-semibold text-amber-300">late</span>}
              {p.note && <span className="w-full text-xs text-rose-300">{p.note}</span>}
            </li>
          ))}
          {!data.prices.length && <li className="text-mute">None yet.</li>}
        </ul>
      </Panel>
      <Decisions key={data.policy_version} data={data} onSaved={load} />
      {open !== null && <RunDetails id={open} onClose={() => { setOpen(null); void load(); }} act={act} />}
    </div>
  );
}
