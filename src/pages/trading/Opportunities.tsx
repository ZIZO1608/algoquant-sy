import { ArrowRight, Bell } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { PageHero } from "../../components/ui";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { setStyle, styleOf, STYLE_TFS, useStyle } from "../../lib/style";
import { AlertDialog, fmtWhen, Fold, marketName, pct, Risk, Side, tone, useApi } from "./bits";
import { Brief, MarketView, type Insights } from "./Insights";
import { TrialBar } from "./Access";
import { Deals } from "./Deals";
import type { Opportunities } from "./OpportunityCard";
import { StyleSwitch } from "./StylePicker";

// One sentence, the trading style, and one list (Deals.tsx). The past results and the daily reading of the market are
// closed under it, for whoever wants them.

const OUTCOME: Record<string, L> = {
  target: l("Reached the target", "وصلت الهدف"),
  stop: l("Hit the stop", "ضربت الوقف"),
  expired: l("Time ran out", "خلص وقتها"),
  closed: l("Closed by our team", "سكّرها فريقنا"),
};

export default function OpportunitiesPage() {
  const { t, lang } = useI18n();
  const { features, oppsLine } = useConfig();
  const showOpps = features.opportunities;
  const showView = features.insights;
  const { data } = useApi<Opportunities>("/api/opportunities", 60_000);
  const view = useApi<Insights>("/api/insights", 5 * 60_000);
  const [alert, setAlert] = useState(false);
  const { hash, search } = useLocation();
  const navigate = useNavigate();
  const mode = useStyle();
  const clearAddress = () => (search || hash) && navigate({ search: "", hash: "" }, { replace: true });
  // a link can name the style (?mode=swing) or one trade (#o12): the page switches to that style, or the trade isn't on it
  const asked = new URLSearchParams(search).get("mode");
  useEffect(() => {
    if (asked === "day" || asked === "swing") setStyle(asked);
  }, [asked]);
  const ready = Boolean(data);
  useEffect(() => {
    const linked = [...(data?.open ?? []), ...(data?.past ?? [])].find((o) => `#o${o.id}` === hash);
    if (linked) setStyle(styleOf(linked.tf));
  }, [ready, hash]); // eslint-disable-line react-hooks/exhaustive-deps
  // a notification opens /opportunities#o12: the list arrives after the page, so go there once it has
  useEffect(() => {
    if (!hash || !ready) return;
    let tries = 0;
    const id = window.setInterval(() => {
      const el = document.getElementById(hash.slice(1));
      if (el || ++tries > 20) clearInterval(id);
      el?.scrollIntoView({ block: "start" });
    }, 150);
    return () => clearInterval(id);
  }, [ready, hash, mode]);
  const past = data?.past.filter((o) => STYLE_TFS[mode].includes(o.tf)) ?? [];
  const r = data?.records[mode];
  const line = l(oppsLine.en || "Pick a market and see if there's a trade on it now.", oppsLine.ar || "اختار سوق، وشوف إذا في عليه صفقة هلق.");
  return (
    <>
      <PageHero title={showOpps ? l("Opportunities", "الفرص") : l("Understand the market today", "افهم السوق اليوم")} lead={showOpps ? line : l("Forex, metals, oil, indices and crypto in plain words, updated twice a day.", "العملات والمعادن والنفط والمؤشرات والكريبتو بكلام بسيط، مرتين باليوم.")} />
      {showOpps && (
        <div className="wrap -mt-4 scroll-mt-24" id="open">
          <TrialBar />
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div data-tour="opp-style"><StyleSwitch onPick={clearAddress} /></div>
            <button type="button" onClick={() => setAlert(true)} className="btn-ghost px-4"><Bell size={16} /> {t(l("Tell me about new ones", "خبرني بالجديد"))}</button>
          </div>
          <div id="board" className="scroll-mt-24"><Deals hash={hash} notes={showView ? view.data?.brief?.markets : undefined} onPick={clearAddress} /></div>
        </div>
      )}
      <div className="wrap mt-8 space-y-3">
        {showOpps && r && r.n > 0 && (
          <Fold id="record" tour="opp-record" force={past.some((o) => `#o${o.id}` === hash)} title={l("How the past ones ended", "كيف خلصت الفرص السابقة")} note={<>{t(l(`${r.n} closed in 90 days`, `${r.n} مسكّرة خلال 90 يوم`))} · <bdi dir="ltr" className={`num ${tone(r.net)}`}>{pct(r.net)}</bdi></>}>
            <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([
                [l("Closed", "مسكّرة"), String(r.n), ""],
                [l("Reached the target", "وصلت الهدف"), String(r.target), "text-emerald-300"],
                [l("Hit the stop", "ضربت الوقف"), String(r.stop), "text-rose-300"],
                [l("Sum of price moves", "مجموع حركة السعر"), pct(r.net), tone(r.net)],
              ] as [L, string, string][]).map(([k, v, c]) => (
                <div key={k.en} className="rounded-xl border border-ink-line bg-ink-2 p-4"><dt className="text-xs text-mute">{t(k)}</dt><dd dir="ltr" className={`num mt-1 text-xl font-bold rtl:text-right ${c}`}>{v}</dd></div>
              ))}
            </dl>
            <p className="mb-3 text-xs text-mute">{t(l("Every closed opportunity stays here, the losing ones too.", "كل فرصة مسكّرة بتضل هون، حتى الخسرانة."))}</p>
            <ul className="divide-y divide-ink-line rounded-xl border border-ink-line bg-ink-2">
              {past.map((o) => (
                <li key={o.id} id={`o${o.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-sm">
                  <MarketIcon id={o.symbol} />
                  <span className="font-semibold">{t(marketName(o.symbol))}</span>
                  <Side side={o.side} />
                  <span className="text-mute">{t(OUTCOME[o.status])}</span>
                  <span className="ms-auto text-xs text-mute">{o.closedAt && fmtWhen(o.closedAt, lang)}</span>
                  <bdi dir="ltr" className={`num w-20 text-end font-bold ${tone(o.result ?? 0)}`}>{pct(o.result ?? 0)}</bdi>
                </li>
              ))}
            </ul>
          </Fold>
        )}
        {showView && (
          <Fold id="view" tour="brief" force={hash === "#view" || !showOpps} title={l("The market today, in plain words", "السوق اليوم، بكلام بسيط")}>
            {view.data?.brief && <Brief b={view.data.brief} />}
            <MarketView data={view.data} failed={view.failed} />
          </Fold>
        )}
      </div>
      <section className="wrap mt-8 text-sm leading-relaxed text-mute">
        {t(l("General signals from tested indicators, not personal advice. Your broker's price can be a little different.", "إشارات عامة من مؤشرات مختبرة، مو نصيحة شخصية. سعر الوسيط عندك ممكن يختلف شوي."))}{" "}
        <Link to="/indicators" className="inline-flex items-center gap-1 font-semibold text-aq-light">{t(l("How the indicators are tested", "كيف منختبر المؤشرات"))} <ArrowRight size={14} className="rtl:rotate-180" /></Link>
        <Risk />
      </section>
      {alert && <AlertDialog kind={showOpps ? "opportunity" : "signal"} onClose={() => setAlert(false)} />}
    </>
  );
}
