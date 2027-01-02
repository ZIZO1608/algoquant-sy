import { ArrowRight, ChevronDown, FlaskConical } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { Fav } from "../../components/Fav";
import { IndicatorIcon } from "../../components/IndicatorIcon";
import { MarketIcon } from "../../components/MarketIcon";
import { PageHero } from "../../components/ui";
import { FORMULA, INDICATORS, INSTRUMENTS, LAB_TFS, MIN_TRADES, TF_LABEL, type IndicatorId } from "../../content/indicators";
import { l, useI18n, type L } from "../../lib/i18n";
import { setStyle, STYLE_NAME, STYLE_TFS, styleOf, useStyle } from "../../lib/style";
import { track } from "../../lib/track";
import { Fold, marketName, pct, Risk, tone, useApi } from "./bits";
import { Catalog, IndicatorLab, bestOf, SettingsTable, type Study } from "./Indicators";
import { Answer, ERRORS, Optimizer, VERDICT, type Result } from "./Optimizer";
import { StyleSwitch } from "./StylePicker";

// The Indicator Lab: every indicator has its own page, where the visitor only picks a market and presses "Test". The
// answer is one card; how we got to it (every setting, the unseen prices, other ways out) opens under it.

/** Old addresses carried the market, the chart and the indicator on one page: /indicators?s=XAUUSD&tf=H1#ind-rsi */
export default function LabPage() {
  const { t } = useI18n();
  const { hash, search } = useLocation();
  const [params] = useSearchParams();
  const asked = INDICATORS.find((i) => `#ind-${i.id}` === hash);
  if (asked) return <Navigate to={`/indicators/${asked.id}${search}`} replace />;
  return (
    <>
      <PageHero title={l("Indicator Lab", "مختبر المؤشرات")} lead={l("Pick an indicator, and see its best setting on your market.", "اختار مؤشر، وشوف أحسن إعداد إله على السوق اللي بدك ياه.")} />
      <section className="wrap -mt-4">
        <ul data-tour="lab-list" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {INDICATORS.map((i) => (
            <li key={i.id} id={`ind-${i.id}`}>
              <Link to={`/indicators/${i.id}${params.get("s") ? `?s=${params.get("s")}` : ""}`} className="card flex h-full flex-col items-start gap-3 p-4 sm:p-5">
                <IndicatorIcon id={i.id} size={48} />
                <b className="leading-snug">{t(i.name)}</b>
                <span className="mt-auto inline-flex items-center gap-1 text-sm font-semibold text-aq-light">{t(l("Test it", "اختبره"))} <ArrowRight size={14} className="rtl:rotate-180" /></span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="mt-8">
          <Fold id="compare" tour="lab-compare" force={Boolean(params.get("s")) || hash === "#compare"} title={l("Compare all the indicators on one market", "قارن كل المؤشرات على سوق واحد")} note={t(l("Every indicator side by side, tested daily", "كل المؤشرات جنب بعض، مختبرة كل يوم"))}>
            <p className="mb-5 max-w-[75ch] text-sm leading-relaxed text-mute">{t(l("This compares the usual settings over one period. The Test on an indicator's own page is stricter: the setting also has to work on prices it never saw. So one can rank high here and still not pass there.", "هون منقارن الإعدادات المعروفة على فترة وحدة. و«اختبار» بصفحة المؤشر أصعب: لازم الإعداد ينجح كمان على أسعار ما شافها. لهيك ممكن مؤشر يطلع عالي هون وما ينجح هناك."))}</p>
            <IndicatorLab />
          </Fold>
        </div>
        <Catalog />
        <Risk />
      </section>
    </>
  );
}

const SIMPLE: Record<"held" | "weak" | "failed" | "few", L> = {
  held: l("This setting was the steadiest on older prices, and it made money again on newer prices it had never seen.", "هالإعداد كان الأثبت على الأسعار القديمة، ورجع ربح كمان على أسعار أحدث ما كان شايفها."),
  weak: l("It was the steadiest on older prices, but on newer ones it gained too little to trust. That can be luck.", "كان الأثبت على الأسعار القديمة، بس على الأحدث ربحه قليل وما بيكفي لنوثق فيه. ممكن يكون حظ."),
  failed: l("It was the steadiest on older prices, but it lost on newer ones. Better not to trade it.", "كان الأثبت على الأسعار القديمة، بس خسر على الأحدث. الأحسن ما تتداول عليه."),
  few: l("It made too few trades on the newer prices to judge it.", "عمل صفقات قليلة على الأسعار الأحدث، وما منقدر نحكم عليه."),
};

const LUCKY = l("It lost on the older prices and only gained on the newer ones. That looks like luck, so it doesn't pass.", "خسر على الأسعار القديمة وربح بس على الأحدث. هاد بيشبه الحظ، لهيك ما نجح.");

function TestCard({ all, symbol, ind, details, onDetails }: { all: Result[]; symbol: string; ind: IndicatorId; details: boolean; onDetails: () => void }) {
  const { t, lang } = useI18n();
  const r = all[0];
  const b = r.best.both;
  const day = (ms: number) => new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(ms);
  const more = <button type="button" data-tour="lab-details" aria-expanded={details} onClick={onDetails} className="btn-ghost mt-5 w-full sm:w-auto">{t(l("Show the test's details", "عرض تفاصيل الاختبار"))} <ChevronDown size={16} className={`transition-transform ${details ? "rotate-180" : ""}`} /></button>;
  if (!b)
    return (
      <div className="card p-5 sm:p-7">
        <h2 className="text-xl font-extrabold">{t(l("No setting passed", "ما في إعداد ناجح"))}</h2>
        <p className="mt-2 text-sm leading-relaxed text-[#c4d4ea]">{t(l("No setting of this indicator made enough trades here to be judged.", "ولا إعداد من هالمؤشر عمل صفقات كفاية هون لنحكم عليه."))}</p>
        {more}
      </div>
    );
  const ok = b.verdict === "held";
  const s = b.test, won = s.n ? Math.round((s.wins / s.n) * 100) : 0;
  const V = VERDICT[b.verdict];
  const box = (k: L, v: React.ReactNode, c = "") => <div><dt className="text-xs text-mute">{t(k)}</dt><dd className={`mt-0.5 text-xl font-extrabold ${c}`}><bdi dir="ltr" className="num">{v}</bdi></dd></div>;
  return (
    <div data-tour="lab-result" className={`card p-5 sm:p-7 ${ok ? "border-emerald-400/50" : ""}`}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold ${V.c}`}><V.icon size={15} aria-hidden /> {t(ok ? l("Passed", "ناجح") : b.verdict === "weak" ? l("Weak: not passed", "ضعيف: ما نجح") : b.verdict === "few" ? l("Can't judge", "ما منقدر نحكم") : l("Didn't pass", "ما نجح"))}</span>
          <h2 className="mt-3 text-xl font-extrabold sm:text-2xl">{t(ok ? l("The best setting", "أفضل إعداد") : l("No setting passed. The closest one:", "ولا إعداد نجح. الأقرب:"))}</h2>
        </div>
        <p className="text-sm text-mute">{t(marketName(symbol))} · {t(TF_LABEL[r.tf])}</p>
      </div>
      <dl className="mt-4 flex flex-wrap gap-2">
        {FORMULA[ind].vars.map((x, i) => <div key={x.name.en} className={`min-w-[96px] rounded-xl border px-4 py-2.5 ${ok ? "border-aq/40 bg-aq/10" : "border-ink-line bg-ink/60"}`}><dt className="text-xs text-mute">{t(x.name)}</dt><dd dir="ltr" className="num text-2xl font-extrabold rtl:text-right">{b.p[i]}</dd></div>)}
      </dl>
      <p className="mt-4 max-w-[70ch] leading-relaxed text-[#c4d4ea]">{t(b.verdict === "weak" && b.train.net <= 0 ? LUCKY : SIMPLE[b.verdict])}</p>
      <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-ink-line pt-5 sm:grid-cols-5">
        {box(l("Net after costs", "الصافي بعد التكاليف"), s.n ? pct(s.net, 1) : "–", s.n ? tone(s.net) : "")}
        {box(l("Trades", "عدد الصفقات"), s.n)}
        {box(l("Won", "ربحت"), s.n ? `${won}%` : "–", "text-emerald-300")}
        {box(l("Lost", "خسرت"), s.n ? `${100 - won}%` : "–", "text-rose-300")}
        {box(l("Biggest drop", "أكبر تراجع"), s.n ? (s.dd ? `-${s.dd.toFixed(1)}%` : "0%") : "–", "text-rose-300")}
      </dl>
      <p className="mt-4 text-xs text-mute">{t(l("On prices the search never saw:", "على أسعار ما شافها البحث:"))} {day(r.split)} – {day(r.to)}. {t(l("Past results are not a promise.", "النتائج السابقة مو وعد."))}</p>
      {more}
    </div>
  );
}

/** Everything behind the card: how many settings, the other chart, both parts of the prices, every usual setting, and a search of their own. */
function Details({ all, symbol, ind }: { all: Result[]; symbol: string; ind: (typeof INDICATORS)[number] }) {
  const { t } = useI18n();
  const r = all[0];
  const study = useApi<Study>(`/api/indicators/${symbol}`);
  const list = study.data?.symbol === symbol ? study.data.tf[r.tf]?.ind[ind.id] : undefined;
  return (
    <div className="animate-fade-in space-y-4">
      <div className="card space-y-3 p-5 text-sm leading-relaxed text-[#c4d4ea]">
        <h3 className="text-lg font-bold text-white">{t(l("How we got here", "كيف وصلنا لهالنتيجة"))}</h3>
        <p>{t(ind.rule)}</p>
        <p>{t(l(
          `We tried ${(r.tried ?? 0).toLocaleString("en-US")} settings on ${r.bars.toLocaleString("en-US")} candles. The first 70% of the prices picked the winner: the steadiest one, whose close neighbours did well too, not the one with the biggest gain. Then we ran it on the last 30%, which it had never seen. Every trade pays a typical spread and ${r.exit === "scalp" ? "ends at its stop (1.5 × ATR), at its target (3 × ATR) or after an hour" : "stays open until the opposite signal"}.`,
          `جرّبنا ${(r.tried ?? 0).toLocaleString("en-US")} إعداد على ${r.bars.toLocaleString("en-US")} شمعة. أول 70% من الأسعار اختارت الفائز: الأثبت، واللي الإعدادات القريبة منه كانت منيحة كمان، مو اللي ربح أكتر شي. وبعدها شغّلناه على آخر 30% اللي ما شافها أبداً. كل صفقة محسوب عليها سبريد واقعي، ${r.exit === "scalp" ? "وبتخلص على الوقف (1.5 × ATR) أو الهدف (3 × ATR) أو بعد ساعة" : "وبتضل مفتوحة لحد الإشارة المعاكسة"}.`,
        ))}</p>
        {all.length > 1 && (
          <div>
            <p className="font-semibold text-white">{t(l("The charts we compared", "الشارتات اللي قارنّاها"))}</p>
            <ul className="mt-1.5 space-y-1">{all.map((x, i) => <li key={x.tf}>{t(TF_LABEL[x.tf])}: {x.best.both ? <><bdi dir="ltr" className="num">{ind.label(x.best.both.p)}</bdi> · {t(l("older prices", "الأسعار القديمة"))} <bdi dir="ltr" className={`num ${tone(x.best.both.train.net)}`}>{pct(x.best.both.train.net, 1)}</bdi> · {t(l("unseen", "ما شافها"))} <bdi dir="ltr" className={`num ${tone(x.best.both.test.net)}`}>{pct(x.best.both.test.net, 1)}</bdi></> : t(l("too few trades", "صفقات قليلة"))}{i === 0 && <b className="text-aq-light"> · {t(l("shown above, picked by the older prices", "المعروض فوق، اختارته الأسعار القديمة"))}</b>}</li>)}</ul>
          </div>
        )}
      </div>
      {r.best.both && <div className="card p-4 sm:p-5"><Answer r={r} side="both" symbol={symbol} ind={ind.id} /></div>}
      {list && (
        <div className="card overflow-hidden p-0">
          <h3 className="p-4 pb-3 text-lg font-bold sm:px-5">{t(l("The usual settings, one by one, over a year", "الإعدادات المعروفة، وحدة وحدة، خلال سنة"))}</h3>
          <SettingsTable symbol={symbol} tf={r.tf} period="1Y" ind={ind} list={list} bestK={bestOf(list, "1Y")?.k ?? null} />
          <p className="px-4 pb-4 text-xs text-mute sm:px-5">{t(l(`A setting with fewer than ${MIN_TRADES["1Y"]} trades is never called the best.`, `الإعداد اللي عنده أقل من ${MIN_TRADES["1Y"]} صفقة ما منسمّيه الأفضل.`))}</p>
        </div>
      )}
      <div className="card overflow-hidden p-0">
        <h3 className="p-4 pb-3 text-lg font-bold sm:px-5">{t(l("Try it another way", "جرّب بطريقة تانية"))} <span className="block text-sm font-normal text-mute">{t(l("Another way out of the trade, calm or wild markets only, or your own numbers.", "خروج مختلف من الصفقة، سوق هادي أو متقلّب بس، أو أرقامك إنت."))}</span></h3>
        <Optimizer symbol={symbol} tf={r.tf} ind={ind.id} />
      </div>
    </div>
  );
}

export function IndicatorPage() {
  const { t } = useI18n();
  const { id } = useParams();
  const ind = INDICATORS.find((i) => i.id === id);
  const [params] = useSearchParams();
  const style = useStyle();
  // a link to one chart (from an alert or a favourite) opens on the style that chart belongs to
  const tf = LAB_TFS.find((x) => x === params.get("tf"));
  useEffect(() => {
    if (tf) setStyle(styleOf(tf));
  }, [tf]);
  const [symbol, setSymbol] = useState(() => INSTRUMENTS.find((i) => i.id === params.get("s"))?.id ?? null);
  const [state, setState] = useState<"" | "busy" | L>("");
  const [res, setRes] = useState<{ key: string; all: Result[] } | null>(null);
  const [details, setDetails] = useState(false);
  const flight = useRef<AbortController | null>(null);
  const answer = useRef<HTMLDivElement>(null);
  const key = `${id}-${symbol}-${style}`;
  // an answer belongs to its indicator, market and style
  useEffect(() => {
    setState("");
    setDetails(false);
    return () => flight.current?.abort();
  }, [key]);
  if (!ind) return <Navigate to="/indicators" replace />;
  const run = async () => {
    flight.current?.abort();
    const ac = (flight.current = new AbortController());
    setState("busy");
    setDetails(false);
    requestAnimationFrame(() => answer.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" }));
    try {
      const all: Result[] = [];
      // one after the other: the server works each out from years of prices
      for (const chart of STYLE_TFS[style]) {
        const r = await fetch(`/api/optimize/${symbol}?${new URLSearchParams({ tf: chart, ind: ind.id, exit: style === "scalp" ? "scalp" : "signal", vol: "any", src: "close" })}`, { signal: ac.signal });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return setState(ERRORS[j.error] ?? ERRORS.no_prices);
        all.push(j);
      }
      // which chart to show is chosen like the setting was: by the older prices only, so the unseen part stays unseen
      const old = (x: Result) => x.best.both?.train.net ?? -Infinity;
      setRes({ key, all: all.sort((a, b) => old(b) - old(a)) });
      setState("");
      track("trading", "optimize", "/indicators", { ind: ind.id, symbol, tf: all[0].tf, own: false });
    } catch {
      if (!ac.signal.aborted) setState(ERRORS.no_prices);
    }
  };
  const busy = state === "busy";
  const shown = res?.key === key ? res.all : null;
  return (
    <>
      <PageHero title={ind.name} lead={ind.rule}>
        <Link to="/indicators" className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-aq-light"><ArrowRight size={15} className="ltr:rotate-180" /> {t(l("All indicators", "كل المؤشرات"))}</Link>
      </PageHero>
      <section className="wrap -mt-4 space-y-5">
        <div className="card p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold">{t(l("Pick the market", "اختار السوق"))}</h2>
            <span className="flex items-center gap-2"><StyleSwitch /><Fav kind="indicator" id={ind.id} name={t(ind.name)} /></span>
          </div>
          <div data-tour="lab-market" role="radiogroup" aria-label={t(l("Market", "السوق"))} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {INSTRUMENTS.map((i) => (
              <button key={i.id} type="button" role="radio" aria-checked={symbol === i.id} onClick={() => setSymbol(i.id)} className={`flex min-h-[48px] items-center gap-2 rounded-xl border pe-3 ps-2 text-start text-sm font-semibold transition-colors ${symbol === i.id ? "border-aq bg-aq/15 text-white" : "border-ink-line text-[#c4d4ea] hover:text-white"}`}><MarketIcon id={i.id} /> {t(i.name)}</button>
            ))}
          </div>
          <button type="button" data-tour="lab-test" disabled={!symbol || busy} onClick={() => void run()} className="btn-primary mt-5 h-12 w-full text-base sm:w-auto sm:px-12"><FlaskConical size={18} /> {busy ? t(l("Testing on real prices…", "عم نختبر على أسعار حقيقية…")) : t(l("Test", "اختبار"))}</button>
          {!symbol && <p className="mt-2 text-sm text-mute">{t(l("Pick a market first. We choose the settings.", "اختار السوق أول. الإعدادات علينا."))}</p>}
        </div>
        <div ref={answer} aria-live="polite" className="scroll-mt-24 scroll-mb-8 space-y-5">
          {busy && <div className="h-72 animate-pulse rounded-[14px] border border-ink-line bg-ink-2" />}
          {typeof state === "object" && <p role="alert" className="card p-4 text-sm text-rose-300">{t(state)}</p>}
          {shown && symbol && !busy && (
            <>
              <TestCard all={shown} symbol={symbol} ind={ind.id} details={details} onDetails={() => setDetails(!details)} />
              {details && <Details all={shown} symbol={symbol} ind={ind} />}
            </>
          )}
        </div>
        <p className="text-xs text-mute">{t(STYLE_NAME[style])}: {STYLE_TFS[style].map((x) => t(TF_LABEL[x])).join(" · ")}</p>
        <Risk />
      </section>
    </>
  );
}
