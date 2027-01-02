import { ArrowRight } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Select } from "../../components/Select";
import { PageHero, SectionHead } from "../../components/ui";
import { INDICATORS, INSTRUMENTS, type LabTf } from "../../content/indicators";
import { REGIME, REGIME_IDS, type Regime, type RegimeId } from "../../content/regimes";
import { l, useI18n } from "../../lib/i18n";
import { CHART, STYLE_LAB_TFS, STYLE_TFS, useStyle } from "../../lib/style";
import { fmtWhen, Loading, LOAD_FAILED, marketName, Risk, useApi } from "./bits";
import { RegimeChip, type Board } from "./Board";
import { StyleSwitch } from "./StylePicker";

type Cell = [number, number, number]; // trades, wins, net %
type Study = { tf: Partial<Record<LabTf, { regime?: Regime | null; ind: Record<string, { p: number[]; reg?: Partial<Record<RegimeId, Cell>> }[]> }>>; updatedAt: string };

/** Where every market stands on the charts of the visitor's style. */
function NowTable() {
  const { t, lang } = useI18n();
  const style = useStyle();
  const { data, failed } = useApi<Board>(`/api/board?mode=${style}`, 300_000);
  if (!data || data.mode !== style) return failed ? <p className="text-sm text-mute">{t(LOAD_FAILED)}</p> : <Loading />;
  const tfs = STYLE_TFS[style];
  return (
    <>
      <div className="overflow-x-auto rounded-[14px] border border-ink-line bg-ink-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-ink-line text-xs text-mute">
              <th className="px-4 py-2.5 text-start font-semibold">{t(l("Market", "السوق"))}</th>
              {tfs.map((tf) => <th key={tf} className="px-3 py-2.5 text-start font-semibold">{t(CHART[tf])}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink-line">
            {data.rows.map((r, i) => (
              <tr key={r.id} data-tour={i === 0 ? "reg-now" : undefined}>
                <td className="px-4 py-3 font-semibold"><span className="flex items-center gap-2.5"><MarketIcon id={r.id} /> {t(marketName(r.id))}</span></td>
                {tfs.map((tf) => {
                  const g = r.tfs.find((x) => x.tf === tf)?.regime ?? null;
                  return (
                    <td key={tf} className="px-3 py-3">
                      <RegimeChip r={g} small />
                      {g?.adx != null && <span className="mt-1 block text-[11px] text-mute">ADX <bdi dir="ltr" className="num">{g.adx}</bdi> · {t(l(g.bars === 1 ? "since the last bar" : `for ${g.bars} bars`, g.bars === 1 ? "من آخر شمعة" : g.bars === 2 ? "من شمعتين" : `من ${g.bars} ${g.bars <= 10 ? "شمعات" : "شمعة"}`))}</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data.updatedAt && <p className="mt-3 text-xs text-mute">{t(style === "scalp" ? l("Worked out from real prices, every 5 minutes. Last check:", "محسوبة من أسعار حقيقية، كل 5 دقايق. آخر فحص:") : l("Worked out from real prices, every hour. Last check:", "محسوبة من أسعار حقيقية، كل ساعة. آخر فحص:"))} {fmtWhen(data.updatedAt, lang)}</p>}
    </>
  );
}

/** How each indicator did in each regime over the last year, all its tested settings together. */
function FitTable() {
  const { t } = useI18n();
  const [symbol, setSymbol] = useState("XAUUSD");
  const style = useStyle();
  const tfs = STYLE_LAB_TFS[style];
  const [picked, setTf] = useState<LabTf | null>(null);
  const tf = picked && tfs.includes(picked) ? picked : tfs.at(-1)!;
  const { data, failed } = useApi<Study>(`/api/indicators/${symbol}`);
  const study = data?.tf?.[tf];
  const rows = study
    ? INDICATORS.map((ind) => {
        const sum: Partial<Record<RegimeId, Cell>> = {};
        for (const s of study.ind[ind.id] ?? [])
          for (const [k, v] of Object.entries(s.reg ?? {}) as [RegimeId, Cell][]) {
            const c = (sum[k] ||= [0, 0, 0]);
            c[0] += v[0];
            c[1] += v[1];
            c[2] += v[2];
          }
        return { ind, sum };
      })
    : [];
  const hasReg = rows.some((r) => Object.keys(r.sum).length);
  return (
    <>
      <div data-tour="reg-pick" className="mb-4 flex flex-wrap items-center gap-2">
        <Select aria-label={t(l("Market", "السوق"))} withIcon value={symbol} onChange={setSymbol} className="min-h-[44px] w-48 rounded-xl border border-ink-line bg-ink-2 px-3 text-sm outline-none focus:border-aq" options={INSTRUMENTS.map((i) => ({ value: i.id, label: t(i.name), icon: <MarketIcon id={i.id} /> }))} />
        <div className="inline-flex gap-1 rounded-xl border border-ink-line bg-ink-2 p-1">
          {tfs.map((x) => (
            <button key={x} type="button" aria-pressed={tf === x} onClick={() => setTf(x)} className={`min-h-[36px] rounded-lg px-3 text-sm font-bold ${tf === x ? "bg-aq text-white" : "text-mute hover:text-white"}`}>{t(CHART[x])}</button>
          ))}
        </div>
        {study?.regime && <span className="text-sm text-mute">{t(l("Now:", "هلق:"))} <RegimeChip r={study.regime} small /></span>}
      </div>
      {!data ? (
        failed ? <p className="text-sm text-mute">{t(LOAD_FAILED)}</p> : <Loading />
      ) : !hasReg ? (
        <p className="rounded-[14px] border border-ink-line bg-ink-2 p-5 text-sm text-mute">{t(l("The yearly test is being redone with the market states. Check back in a little while.", "عم نعيد الاختبار السنوي مع حالات السوق. ارجع بعد شوي."))}</p>
      ) : (
        <div className="overflow-x-auto rounded-[14px] border border-ink-line bg-ink-2">
          <table className="w-full min-w-[640px] text-sm">
            <thead>
              <tr className="border-b border-ink-line text-xs text-mute">
                <th className="px-4 py-2.5 text-start font-semibold">{t(l("Indicator", "المؤشر"))}</th>
                {REGIME_IDS.map((id) => <th key={id} className="px-3 py-2.5 text-start font-semibold"><RegimeChip r={{ id } as Regime} small /></th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-line">
              {rows.map(({ ind, sum }) => (
                <tr key={ind.id}>
                  <td className="px-4 py-3 font-semibold">{t(ind.name)}</td>
                  {REGIME_IDS.map((id) => {
                    const c = sum[id];
                    if (!c || c[0] < 5) return <td key={id} className="px-3 py-3 text-xs text-mute">{t(l("too few", "قليل"))}</td>;
                    const avg = c[2] / c[0];
                    return (
                      <td key={id} className="px-3 py-3">
                        <bdi dir="ltr" className={`num font-bold ${avg > 0 ? "text-emerald-300" : "text-rose-300"}`}>{avg > 0 ? "+" : ""}{avg.toFixed(2)}%</bdi>
                        <span className="block text-[11px] text-mute">{t(l(`${Math.round((c[1] / c[0]) * 100)}% won · ${c[0]} trades`, `ربح ${Math.round((c[1] / c[0]) * 100)}% · ${c[0]} صفقة`))}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-mute">
        {t(l(
          `Average result per trade over ${style === "scalp" ? "the last 2–3 months" : "the last year"}, after the spread, all tested settings of the indicator together. Each trade counts in the state the market was in when its signal came. A past result is not a promise.`,
          `متوسط نتيجة الصفقة ${style === "scalp" ? "بآخر شهرين تلاتة" : "بآخر سنة"}، بعد السبريد، لكل إعدادات المؤشر المختبرة سوا. كل صفقة بتنحسب بالحالة اللي كان فيها السوق لما إجت إشارتها. النتيجة السابقة مو وعد.`,
        ))}
      </p>
    </>
  );
}

export default function RegimesPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHero
        kicker={l("Market states", "حالات السوق")}
        title={l("Read the state before the signal", "افهم الحالة قبل الإشارة")}
        lead={l(
          "The same indicator wins in one kind of market and loses in another. Every hour we sort each market into one of five states, from real prices, and only pass on signals that worked in the state we're in.",
          "نفس المؤشر بيربح بنوع سوق وبيخسر بنوع تاني. كل ساعة منصنّف كل سوق بوحدة من خمس حالات، من أسعار حقيقية، وما منمرّق إلا الإشارات اللي نجحت بالحالة اللي نحن فيها.",
        )}
      />
      <section className="wrap">
        <div data-tour="reg-states" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {REGIME_IDS.map((id, i) => {
            const g = REGIME[id];
            return (
              <article key={id} data-tour={i === 0 ? "reg-state" : undefined} className="card flex flex-col p-5">
                <span className={`mb-3 h-1 w-10 rounded-full ${g.bar}`} />
                <h3 className="text-lg font-bold">{t(g.name)}</h3>
                <p className="mt-1 text-sm text-[#c4d4ea]">{t(g.short)}</p>
                <p className="mt-3 text-xs leading-relaxed text-mute">{t(g.rule)}</p>
                <p className="mt-3 border-t border-ink-line pt-3 text-xs leading-relaxed text-[#c4d4ea]">{t(g.tip)}</p>
              </article>
            );
          })}
        </div>
        <p className="mt-4 max-w-3xl text-xs leading-relaxed text-mute">
          {t(l(
            "A plain rule, not a black box: ADX for trend strength, the 50 average and ±DI for direction, and today's movement compared with the last 250 bars. Each bar is judged only from the bars before it.",
            "قاعدة واضحة، مو صندوق أسود: ADX لقوة الاتجاه، ومتوسط 50 و±DI للاتجاه، وحجم الحركة مقارنةً بآخر 250 شمعة. كل شمعة بتنحكم بس من الشموع اللي قبلها.",
          ))}
        </p>
      </section>

      <section className="wrap mt-16">
        <SectionHead title={l("Where each market is now", "وين كل سوق هلق")} />
        <StyleSwitch className="mb-4" />
        <NowTable />
      </section>

      <section className="wrap mt-16">
        <SectionHead title={l("What worked in each state", "شو نجح بكل حالة")} lead={l("Pick a market and a timeframe.", "اختار سوق وإطار زمني.")} />
        <FitTable />
      </section>

      <section className="wrap mt-10">
        <div className="flex flex-wrap gap-3">
          <Link to="/opportunities#board" data-tour="reg-decisions" className="btn-primary">{t(l("See today's decisions", "شوف قرارات اليوم"))} <ArrowRight size={16} className="rtl:rotate-180" /></Link>
          <Link to="/academy?lesson=regimes" className="btn-ghost">{t(l("Lesson: trend, range or volatility?", "درس: اتجاه، نطاق أو تقلّب؟"))}</Link>
        </div>
        <Risk />
      </section>
    </>
  );
}
