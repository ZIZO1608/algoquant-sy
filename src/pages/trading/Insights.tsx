import { ArrowDownRight, ArrowRight, ArrowUpRight, Bell, MessageCircle, Minus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Fav } from "../../components/Fav";
import { SectionHead } from "../../components/ui";
import { INSTRUMENTS } from "../../content/indicators";
import { l, useI18n, type L } from "../../lib/i18n";
import { STYLE_NAME, useStyle, type Style } from "../../lib/style";
import { favFirst, useDesk } from "../../lib/my";
import { Observatory } from "./Observatory";
import { AlertDialog, Empty, fmtPx, fmtWhen, Loading, LOAD_FAILED, marketName, pct, tone } from "./bits";

type Row = { symbol: string; last: number; d1: number | null; w1: number | null; m1: number | null; rsi: number | null; atrPct: number | null; hi20: number; lo20: number; buys: number; sells: number; leaning: "up" | "down" | "mixed" };
/** As sent: the votes of the tested indicators, separately for each trading style. */
type Sent = Omit<Row, "buys" | "sells" | "leaning"> & { styles: Record<Style, Pick<Row, "buys" | "sells" | "leaning">> };
type Data = { brief: { headline: L; summary: L; markets: Record<string, L>; source: "ai" | "rules"; at: string } | null; markets: Sent[]; updatedAt: string | null };

const LEAN = {
  up: { text: l("Leaning up", "ميل للصعود"), icon: ArrowUpRight, c: "text-emerald-300" },
  down: { text: l("Leaning down", "ميل للهبوط"), icon: ArrowDownRight, c: "text-rose-300" },
  mixed: { text: l("No clear direction", "بدون اتجاه واضح"), icon: Minus, c: "text-mute" },
};

function MarketCard({ m, note, onAlert }: { m: Row; note?: L; onAlert: () => void }) {
  const { t } = useI18n();
  const lean = LEAN[m.leaning];
  const votes = m.buys + m.sells;
  const at = m.hi20 > m.lo20 ? Math.min(100, Math.max(0, ((m.last - m.lo20) / (m.hi20 - m.lo20)) * 100)) : 50;
  const name = t(marketName(m.symbol));
  return (
    <article id={`m-${m.symbol}`} className="card card-hover flex scroll-mt-24 flex-col p-5">
      <div className="flex items-start gap-3">
        <MarketIcon id={m.symbol} size={44} />
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">{name}</h3>
          <p className={`mt-0.5 flex items-center gap-1 text-sm font-semibold ${lean.c}`}><lean.icon size={16} aria-hidden /> {t(lean.text)}</p>
        </div>
        <div className="text-end" dir="ltr">
          <p className="num font-bold">{fmtPx(m.last)}</p>
          {m.d1 != null && <p className={`num text-sm ${tone(m.d1)}`}>{pct(m.d1)}</p>}
        </div>
      </div>
      {note && <p className="mt-4 text-sm leading-relaxed text-[#c4d4ea]">{t(note)}</p>}
      <div className="mt-4">
        <div className="mb-1.5 flex justify-between text-xs text-mute">
          <span>{t(l(`${m.buys} say buy`, `${m.buys} بيقولوا شراء`))}</span>
          <span>{t(l(`${m.sells} say sell`, `${m.sells} بيقولوا بيع`))}</span>
        </div>
        <div className="flex h-1.5 overflow-hidden rounded-full bg-rose-400/50"><div className="lean-bar bg-emerald-400" style={{ width: `${votes ? (m.buys / votes) * 100 : 50}%` }} /></div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-ink-line pt-4 text-center text-sm">
        {([[l("Week", "أسبوع"), m.w1], [l("Month", "شهر"), m.m1]] as [L, number | null][]).map(([k, v]) => (
          <div key={k.en}><dt className="text-xs text-mute">{t(k)}</dt><dd dir="ltr" className={`num font-semibold ${v == null ? "text-mute" : tone(v)}`}>{v == null ? "–" : pct(v, 1)}</dd></div>
        ))}
        <div><dt className="text-xs text-mute">RSI</dt><dd className="num font-semibold">{m.rsi == null ? "–" : Math.round(m.rsi)}</dd></div>
      </dl>
      <div className="mt-4" dir="ltr">
        <div className="relative h-1 rounded-full bg-white/10"><span className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-aq-light" style={{ left: `${at}%` }} /></div>
        <p className="mt-2 flex justify-between text-xs text-mute"><span className="num">{fmtPx(m.lo20)}</span><span>{t(l("20-day range", "مدى 20 يوم"))}</span><span className="num">{fmtPx(m.hi20)}</span></p>
      </div>
      <div className="mt-auto flex items-center gap-1 pt-3">
        <Link to={`/indicators?s=${m.symbol}`} className="me-auto inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-aq-light">{t(l("Best indicators", "أفضل المؤشرات"))} <ArrowRight size={15} className="nudge rtl:rotate-180" /></Link>
        <button type="button" onClick={onAlert} aria-label={`${t(l("Alert on", "تنبيه على"))} ${name}`} className="grid h-10 w-10 place-items-center rounded-lg text-mute hover:bg-white/5 hover:text-white"><Bell size={18} /></button>
        <Fav kind="market" id={m.symbol} name={name} />
      </div>
    </article>
  );
}

export type Insights = Data;

/** Today's market in words, at the top of the opportunities page. */
export function Brief({ b }: { b: NonNullable<Data["brief"]> }) {
  const { t, lang } = useI18n();
  return (
    <div data-tour="brief" className="rounded-[14px] border border-aq/40 bg-gradient-to-br from-aq/15 to-ink-2 p-6 sm:p-8">
      <h2 className="text-2xl font-bold leading-snug sm:text-3xl">{t(b.headline)}</h2>
      <p className="mt-4 max-w-[70ch] whitespace-pre-line leading-relaxed text-[#c4d4ea]">{t(b.summary)}</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-3">
        <button type="button" onClick={() => window.dispatchEvent(new Event("aq:chat"))} className="btn-primary"><MessageCircle size={16} /> {t(l("Ask Algo about it", "اسأل Algo عنه"))}</button>
        <p className="text-xs text-mute">
          {b.source === "ai" ? t(l("Written by AI from our data", "كتبه الذكاء الاصطناعي من بياناتنا")) : t(l("Made automatically from our data", "مكتوب تلقائياً من بياناتنا"))} · {fmtWhen(b.at, lang)}
        </p>
      </div>
    </div>
  );
}

/** Every market's direction and numbers: the observatory, then a card for each. */
export function MarketView({ data, failed }: { data: Data | null; failed: boolean }) {
  const { t } = useI18n();
  const [alert, setAlert] = useState<Row | null>(null);
  const { favorites } = useDesk();
  const b = data?.brief;
  const pick = (symbol: string) => {
    const el = document.getElementById(`m-${symbol}`);
    el?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
    el?.animate([{ borderColor: "#089bfb" }, { borderColor: "#1b3456" }], { duration: 1600 });
  };
  const style = useStyle();
  const rows = INSTRUMENTS.flatMap((i): Row[] => {
    const m = data?.markets.find((x) => x.symbol === i.id);
    return m ? [{ ...m, ...m.styles[style] }] : [];
  });
  return (
    <section id="view" className="wrap mt-16 scroll-mt-20 space-y-10">
      {!data ? (
        failed ? <Empty title={LOAD_FAILED} /> : <Loading />
      ) : rows.length > 0 ? (
        <>
          <div>
            <SectionHead kicker={STYLE_NAME[style]} title={l("Market view", "فهم السوق")} lead={l("Every number here comes from real prices and the indicators we tested on them.", "كل رقم هون من أسعار حقيقية ومن المؤشرات اللي اختبرناها عليها.")} />
            <Observatory rows={rows} updatedAt={data.updatedAt} onPick={pick} />
          </div>
          <div>
            <SectionHead title={l("Market by market", "سوق بسوق")} lead={l("The bar shows how many tested indicators say buy and how many say sell right now.", "الخط بيورجيك كم مؤشر مختبر عم يقول شراء وكم واحد بيع هلق.")} />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{favFirst(rows, (m) => favorites.includes(`market:${m.symbol}`)).map((m) => <MarketCard key={m.symbol} m={m} note={b?.markets[m.symbol]} onAlert={() => setAlert(m)} />)}</div>
          </div>
        </>
      ) : (
        !b && <Empty title={l("The first market view is being prepared", "أول قراءة للسوق عم تتجهّز")} text={l("Come back in a few minutes.", "ارجع بعد كم دقيقة.")} />
      )}
      {alert && <AlertDialog symbol={alert.symbol} last={alert.last} onClose={() => setAlert(null)} />}
    </section>
  );
}
