import { Activity, ArrowDownRight, ArrowUpRight, Gauge, Minus, Search, Target, Trophy } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Fav } from "../../components/Fav";
import { l, useI18n, type L } from "../../lib/i18n";
import { favFirst, useDesk } from "../../lib/my";
import { fmtPx, marketName, pct, tone, useApi } from "./bits";
import { STYLE_TFS, useStyle } from "../../lib/style";
import type { Opportunities } from "./OpportunityCard";

// "Market observatory": the top of the market page. Every number is computed from the same real data as the cards
// below it (server/brief.mjs and server/signals.mjs); nothing here is a model score made up for show.

export type Row = { symbol: string; last: number; d1: number | null; w1: number | null; m1: number | null; rsi: number | null; buys: number; sells: number; leaning: "up" | "down" | "mixed" };
type Period = "d1" | "w1" | "m1";
type Filter = "all" | "up" | "down" | "mixed";

const PERIODS: { id: Period; t: L }[] = [
  { id: "d1", t: l("24h", "24س") },
  { id: "w1", t: l("7d", "7أ") },
  { id: "m1", t: l("30d", "30ي") },
];
const FILTERS: { id: Filter; t: L }[] = [
  { id: "all", t: l("All", "الكل") },
  { id: "up", t: l("Leaning up", "صاعد") },
  { id: "down", t: l("Leaning down", "هابط") },
  { id: "mixed", t: l("Wait", "ترقّب") },
];
const READING = {
  up: { t: l("Upward momentum", "زخم صاعد"), c: "bg-emerald-500/15 text-emerald-300", icon: ArrowUpRight },
  down: { t: l("Downward momentum", "زخم هابط"), c: "bg-rose-500/15 text-rose-300", icon: ArrowDownRight },
  mixed: { t: l("Wait and watch", "ترقّب"), c: "bg-amber-400/15 text-amber-200", icon: Minus },
};

/** How strongly the tested indicators agree on one side, 50 to 100. */
const strength = (m: Row) => {
  const v = m.buys + m.sells;
  return v ? Math.round((Math.max(m.buys, m.sells) / v) * 100) : 50;
};
const ago = (iso: string | null, t: (x: L) => string) => {
  if (!iso) return "";
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60_000));
  return min < 60 ? t(l(`${min} min ago`, `قبل ${min} د`)) : t(l(`${Math.round(min / 60)} h ago`, `قبل ${Math.round(min / 60)} س`));
};

function Metric({ icon, label, value, foot }: { icon: ReactNode; label: string; value: ReactNode; foot: ReactNode }) {
  return (
    <div className="card flex min-h-[124px] flex-col p-4 sm:p-5">
      <p className="flex items-center justify-between gap-2 text-sm text-mute">
        {label} <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-ink-line text-aq-light">{icon}</span>
      </p>
      <p className="num mt-2 text-3xl font-bold tracking-tight"><bdi dir="ltr">{value}</bdi></p>
      <p className="mt-auto pt-1 text-xs text-mute">{foot}</p>
    </div>
  );
}

export function Observatory({ rows, updatedAt, onPick }: { rows: Row[]; updatedAt: string | null; onPick: (symbol: string) => void }) {
  const { t } = useI18n();
  const { data: opps } = useApi<Opportunities>("/api/opportunities", 5 * 60_000);
  const { favorites } = useDesk();
  const [period, setPeriod] = useState<Period>("d1");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");

  const buys = rows.reduce((s, m) => s + m.buys, 0);
  const sells = rows.reduce((s, m) => s + m.sells, 0);
  const mood = buys + sells ? Math.round((buys / (buys + sells)) * 100) : 50;
  const strong = rows.filter((m) => m.leaning !== "mixed" && strength(m) >= 75).length;
  const aligned = rows.filter((m) => m.leaning !== "mixed").length;
  // 0 when every market is split half and half, 100 when every indicator on every market says the same thing
  const pulse = rows.length ? Math.round(rows.reduce((s, m) => s + (strength(m) - 50) * 2, 0) / rows.length) : 0;
  const style = useStyle();
  const open = opps?.open.filter((o) => STYLE_TFS[style].includes(o.tf)) ?? [];
  const rec = opps?.records[style];

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return rows.filter((m) => (filter === "all" || m.leaning === filter) && (!s || m.symbol.toLowerCase().includes(s) || marketName(m.symbol).en.toLowerCase().includes(s) || marketName(m.symbol).ar.includes(s)));
  }, [rows, filter, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1.5 text-emerald-200">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60 motion-reduce:hidden" /><span className="relative h-2 w-2 rounded-full bg-emerald-400" /></span>
          {t(l(`Watching ${rows.length} markets`, `عم نراقب ${rows.length} سوق`))}
        </span>
        {updatedAt && <span className="text-mute">{t(l("Last check", "آخر فحص"))} {ago(updatedAt, t)}</span>}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric icon={<Target size={16} />} label={t(l("Open opportunities", "الفرص المفتوحة"))} value={opps ? open.length : "–"} foot={<Link to="/opportunities" className="font-semibold text-aq-light">{t(l("See them", "شوفها"))}</Link>} />
        <Metric icon={<Activity size={16} />} label={t(l("Strong signals", "إشارات قوية"))} value={strong} foot={t(l("75%+ of tested indicators agree", "75% أو أكتر من المؤشرات متفقة"))} />
        <Metric
          icon={<Gauge size={16} />}
          label={t(l("Market mood", "مزاج السوق"))}
          value={<>{mood}<small className="text-base font-medium text-mute">/100</small></>}
          foot={mood >= 58 ? t(l("Leaning to buyers", "مايل للمشترين")) : mood <= 42 ? t(l("Leaning to sellers", "مايل للبائعين")) : t(l("Balanced", "متوازن"))}
        />
        <Metric
          icon={<Trophy size={16} />}
          label={t(l("Our results, 90 days", "نتائجنا، 90 يوم"))}
          value={rec?.n ? `${rec.wins}/${rec.n}` : "–"}
          foot={rec?.n ? <span className={tone(rec.net)}><bdi dir="ltr">{pct(rec.net, 1)}</bdi> {t(l("in total", "بالمجموع"))}</span> : t(l("Shown once opportunities close", "بتبيّن لما تتسكّر الفرص"))}
        />
      </div>

      <div className="relative grid gap-x-8 gap-y-3 overflow-hidden rounded-[14px] border border-aq/40 bg-gradient-to-br from-aq/20 to-ink-2 p-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="flex items-end gap-3">
          <p className="num text-5xl font-bold leading-none text-aq-light">{pulse}</p>
          <p className="pb-1 text-xs text-mute">{t(l("out of 100", "من 100"))}</p>
        </div>
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="font-bold">{t(l("Algorithm pulse", "نبض الخوارزمية"))} <span className="text-sm font-normal text-mute">· {t(l("how much the tested indicators agree, across all markets", "قديش المؤشرات المختبرة متفقة، بكل الأسواق"))}</span></h3>
            <p className="text-sm text-[#c4d4ea]">{t(l("Markets with a direction", "أسواق إلها اتجاه"))} <strong className="text-white">{t(l(`${aligned} of ${rows.length}`, `${aligned} من ${rows.length}`))}</strong></p>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" dir="ltr"><div className="lean-bar h-full rounded-full bg-gradient-to-r from-aq-strong to-aq-light" style={{ width: `${pulse}%` }} /></div>
          <p className="mt-1.5 flex justify-between text-xs text-mute"><span>{t(l("Split", "تباين"))}</span><span>{t(l("Agree", "توافق عالي"))}</span></p>
        </div>
      </div>

      <div className="card overflow-hidden p-0">
          <div className="flex flex-wrap items-center gap-3 border-b border-ink-line p-4">
            <h3 className="me-auto font-bold">{t(l("Opportunity radar", "رادار الفرص"))}</h3>
            <label className="relative flex-1 sm:max-w-[220px]">
              <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-mute" />
              <input className="input h-10 ps-9 text-sm" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(l("Search a market", "دوّر على سوق"))} aria-label={t(l("Search a market", "دوّر على سوق"))} />
            </label>
            <div className="flex rounded-lg border border-ink-line p-0.5" role="group" aria-label={t(l("Period", "الفترة"))}>
              {PERIODS.map((p) => (
                <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)} className={`min-h-[36px] rounded-md px-3 text-xs font-semibold ${period === p.id ? "bg-aq text-white" : "text-mute hover:text-white"}`}>{t(p.t)}</button>
              ))}
            </div>
          </div>
          <div className="flex gap-1.5 overflow-x-auto border-b border-ink-line px-4 py-2.5">
            {FILTERS.map((f) => {
              const n = f.id === "all" ? rows.length : rows.filter((m) => m.leaning === f.id).length;
              return (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-[36px] shrink-0 rounded-full border px-3 text-xs font-semibold ${filter === f.id ? "border-aq bg-aq/15 text-white" : "border-ink-line text-mute hover:text-white"}`}>
                  {t(f.t)} <span className="num opacity-70">{n}</span>
                </button>
              );
            })}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-white/[0.03] text-xs text-mute">
                <tr>
                  {[l("Market", "السوق"), l("Price", "السعر"), l("Change", "التغيّر"), l("Reading", "القراءة"), l("Agreement", "قوة الإشارة"), l("", "")].map((h, i) => (
                    <th key={i} className="px-4 py-2.5 text-start font-medium">{t(h)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {favFirst(shown, (m) => favorites.includes(`market:${m.symbol}`)).map((m) => {
                  const r = READING[m.leaning];
                  const ch = m[period];
                  const s = strength(m);
                  const opp = open.find((o) => o.symbol === m.symbol);
                  const name = t(marketName(m.symbol));
                  return (
                    <tr key={m.symbol} className="border-t border-ink-line hover:bg-white/[0.03]">
                      <td className="px-4 py-2">
                        <button type="button" onClick={() => onPick(m.symbol)} className="flex min-h-[44px] items-center gap-2.5 text-start">
                          <MarketIcon id={m.symbol} size={32} />
                          <span>
                            <span className="block whitespace-nowrap font-bold">{name}</span>
                            <span className="block text-xs text-mute" dir="ltr">{m.symbol}</span>
                          </span>
                        </button>
                      </td>
                      <td className="num px-4 py-2" dir="ltr">{fmtPx(m.last)}</td>
                      <td className={`num px-4 py-2 ${ch == null ? "text-mute" : tone(ch)}`} dir="ltr">{ch == null ? "–" : pct(ch)}</td>
                      <td className="px-4 py-2">
                        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${r.c}`}><r.icon size={13} aria-hidden /> {t(r.t)}</span>
                        {m.rsi != null && (m.rsi >= 70 || m.rsi <= 30) && <span className="mt-1 block whitespace-nowrap text-xs text-amber-200">{m.rsi >= 70 ? t(l("stretched up", "طالع كتير")) : t(l("stretched down", "نازل كتير"))}</span>}
                      </td>
                      <td className="px-4 py-2">
                        <span className="flex items-center gap-2" title={t(l(`${m.buys} buy, ${m.sells} sell`, `${m.buys} شراء، ${m.sells} بيع`))}>
                          <span className="num w-10 text-xs">{s}%</span>
                          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/10" dir="ltr"><span className={`block h-full rounded-full ${s >= 75 ? "bg-emerald-400" : s >= 60 ? "bg-amber-300" : "bg-slate-400"}`} style={{ width: `${s}%` }} /></span>
                          <span className="text-xs text-mute">{m.buys >= m.sells ? t(l("buy", "شراء")) : t(l("sell", "بيع"))}</span>
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <span className="flex items-center justify-end gap-1">
                          {opp && <Link to={`/opportunities#o${opp.id}`} className="whitespace-nowrap rounded-md bg-aq/15 px-2 py-1 text-xs font-bold text-aq-light">{t(l("Open setup", "فرصة مفتوحة"))}</Link>}
                          <Fav kind="market" id={m.symbol} name={name} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {!shown.length && (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-mute">{t(l("No market matches.", "ما في سوق مطابق."))}</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <p className="border-t border-ink-line px-4 py-2.5 text-xs text-mute">{t(l(`Showing ${shown.length} of ${rows.length} markets. Agreement: how many tested indicators point the same way.`, `عم نعرض ${shown.length} من ${rows.length} سوق. قوة الإشارة: كم مؤشر مختبر متفق على نفس الاتجاه.`))}</p>
        </div>
    </div>
  );
}
