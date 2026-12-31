import { ArrowRight, Bell, Check, ChevronDown, Clock, Zap } from "lucide-react";
import { useEffect, useState, type CSSProperties } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Fav } from "../../components/Fav";
import { PageHero, SectionHead } from "../../components/ui";
import { INDICATORS, INSTRUMENTS, type Tf } from "../../content/indicators";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { liveOf, useMarket } from "../../lib/market";
import { favFirst, useDesk } from "../../lib/my";
import { play } from "../../lib/sound";
import { CHART, HOLD, setStyle, STYLE_NAME, styleOf, STYLE_TFS, useStyle, type Style } from "../../lib/style";
import { orbexLink, track } from "../../lib/track";
import { AlertDialog, Dialog, Empty, fmtPx, fmtWhen, Loading, LOAD_FAILED, marketName, pct, Risk, Side, tone, useApi } from "./bits";
import { Brief, MarketView, type Insights } from "./Insights";
import { hasLevels, LockedLevels, TrialBar, type WithLevels } from "./Access";
import { CheckList, MarketBoard, ReachedBadge, SizeButton, type Checks } from "./Board";
import { OtherStyle, StyleSwitch } from "./StylePicker";
import { SummaryBoard } from "./Summary";

type Reason = { ind: string; k: number; label: string; trades: number; wins: number; net: number; pf: number | null };
export type Opportunity = {
  id: number; source: "auto" | "admin"; symbol: string; tf: Tf; side: 1 | -1; entry: number | null; stop: number | null; target: number | null; locked?: boolean;
  reasons: Reason[]; agree: number; total: number; note_en: string; note_ar: string;
  status: "open" | "target" | "stop" | "expired" | "closed"; openedAt: string; expiresAt: string; closedAt: string | null; closePrice: number | null; result: number | null; last: number | null;
  checks?: Checks;
  /** the price got to this level since the last hourly check, which will close it */
  reached?: "stop" | "target" | null;
};
type OppRecord = { n: number; target: number; stop: number; wins: number; net: number };
export type Opportunities = { open: Opportunity[]; past: Opportunity[]; records: Record<Style, OppRecord>; updatedAt: string | null };

const OUTCOME: Record<string, L> = {
  target: l("Reached the target", "وصلت الهدف"),
  stop: l("Hit the stop", "ضربت الوقف"),
  expired: l("Time ran out", "خلص وقتها"),
  closed: l("Closed by our team", "سكّرها فريقنا"),
};
const ACCEPT_ERROR: Record<string, L> = {
  no_link: l("Connect your MetaTrader 5 first.", "اربط MetaTrader 5 أول."),
  offline: l("Your connector is offline. Open MetaTrader 5 on your computer and try again.", "برنامج الربط مو شغّال. افتح MetaTrader 5 على جهازك وجرّب مرة تانية."),
  over: l("This opportunity is already over.", "هالفرصة خلصت."),
  moved: l("The price has moved too far from the entry. We didn't send it.", "السعر ابتعد كتير عن سعر الدخول. ما بعتناها."),
  already: l("You already accepted this one.", "إنت قبلت هالفرصة من قبل."),
  no_price: l("We can't read the live price right now, so nothing was sent.", "ما عم نقدر نقرا السعر المباشر هلق، فما انبعت شي."),
  locked: l("Your free days are over: enter your access code first.", "خلصت أيامك المجانية: دخّل كود التفعيل أول."),
};

/** Stop on the left, target on the right, and where the price is between them. */
function Levels({ o }: { o: WithLevels }) {
  const { t } = useI18n();
  const at = (v: number) => Math.min(100, Math.max(0, ((v - o.stop) / (o.target - o.stop)) * 100));
  const entry = at(o.entry);
  const now = o.last == null ? null : at(o.last);
  const cell = (label: L, v: number, c: string, align: string) => (
    <div className={align}>
      <dt className="text-xs text-mute">{t(label)}</dt>
      <dd className={`num text-sm font-bold ${c}`}>{fmtPx(v)}</dd>
    </div>
  );
  return (
    <div dir="ltr">
      <div className="relative h-2 rounded-full bg-white/10">
        <div className="absolute inset-y-0 left-0 rounded-l-full bg-rose-400/50" style={{ width: `${entry}%` }} />
        <div className="absolute inset-y-0 right-0 rounded-r-full bg-emerald-400/50" style={{ width: `${100 - entry}%` }} />
        <span className="absolute -inset-y-1 w-0.5 bg-white/80" style={{ left: `${entry}%` }} />
        {now != null && <span className="lvl-dot absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-2 bg-white" style={{ left: `${now}%`, "--from": `${entry}%` } as CSSProperties} />}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2">
        {cell(l("Stop", "الوقف"), o.stop, "text-rose-300", "text-start")}
        {cell(l("Entry", "الدخول"), o.entry, "text-white", "text-center")}
        {cell(l("Target", "الهدف"), o.target, "text-emerald-300", "text-end")}
      </dl>
    </div>
  );
}

/** `embedded`: inside another list, so it doesn't claim the #o12 address of the real card. */
export function OpportunityCard({ o: sent, tour, embedded }: { o: Opportunity; tour?: boolean; embedded?: boolean }) {
  // the live price, like everywhere else on the page; the hourly one until it arrives
  const { tickers } = useMarket();
  const o = { ...sent, last: tickers[liveOf(sent.symbol)?.pair ?? ""]?.p ?? sent.last };
  const { t, lang } = useI18n();
  const { features } = useConfig();
  const [why, setWhy] = useState(false);
  const [ask, setAsk] = useState<"" | "alert" | "accept">("");
  const note = lang === "ar" ? o.note_ar || o.note_en : o.note_en || o.note_ar;
  const name = t(marketName(o.symbol));
  return (
    <article id={embedded ? undefined : `o${o.id}`} data-tour={tour ? "opp-card" : undefined} className="card card-hover flex scroll-mt-24 flex-col p-5">
      <div className="mb-4 flex items-start gap-3">
        <MarketIcon id={o.symbol} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-bold">{name}</h3>
            <Side side={o.side} />
            {o.reached && <ReachedBadge hit={o.reached} />}
            <span className="chip">{t(HOLD[o.tf])}</span>
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-mute">
            <Clock size={13} aria-hidden /> {fmtWhen(o.openedAt, lang)} · {t(CHART[o.tf])}
          </p>
        </div>
        <Fav kind="opportunity" id={o.id} name={`${name} ${o.side === 1 ? t(l("buy", "شراء")) : t(l("sell", "بيع"))}`} className="-me-2 -mt-2" />
      </div>
      {hasLevels(o) ? <Levels o={o} /> : <LockedLevels />}
      {o.last != null && (
        <p className="mt-3 text-sm text-mute">
          {t(l("Last price", "آخر سعر"))}{" "}
          <bdi dir="ltr" className="num text-white">{fmtPx(o.last)}</bdi>{" "}
          {o.entry != null && <bdi dir="ltr" className={`num ${tone(o.side * (o.last / o.entry - 1))}`}>({pct(o.side * (o.last / o.entry - 1) * 100)})</bdi>}
        </p>
      )}
      {o.reached && (
        <p className="mt-3 rounded-xl border border-ink-line bg-ink/60 p-3 text-sm leading-relaxed text-[#c4d4ea]">
          {t(l("Don't open this one now: it's over. The next hourly check closes it and adds it to the record.", "لا تفتحها هلق: خلصت. منفحص كل ساعة، والفحص الجاي بيسكّرها وبيضيفها للسجل."))}
        </p>
      )}
      {note && <p className="mt-3 text-sm leading-relaxed text-[#c4d4ea]">{note}</p>}
      {o.reasons.length > 0 && (
        <div className="mt-4 border-t border-ink-line pt-2">
          <button type="button" aria-expanded={why} onClick={() => setWhy(!why)} className="flex min-h-[44px] w-full items-center justify-between gap-2 text-start text-sm font-semibold">
            <span>{t(l(`${o.agree} of ${o.total} tested indicators agreed when it opened`, `${o.agree} من ${o.total} مؤشر مختبر كانوا متفقين لما انفتحت`))}</span>
            <ChevronDown size={16} className={`shrink-0 text-mute transition-transform ${why ? "rotate-180" : ""}`} />
          </button>
          {why && (
            <ul className="animate-fade-in space-y-2 pb-1 pt-1 text-sm">
              {o.reasons.map((r) => (
                <li key={`${r.ind}${r.k}`} className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 text-[#c4d4ea]">{t(INDICATORS.find((i) => i.id === r.ind)?.name ?? l(r.ind, r.ind))} <bdi dir="ltr" className="text-mute">{r.label}</bdi></span>
                  <span className="shrink-0 text-xs text-mute">
                    {t(l(`${r.wins} of ${r.trades} won this year`, `ربح ${r.wins} من ${r.trades} خلال سنة`))} <bdi dir="ltr" className={`num ${tone(r.net)}`}>{pct(r.net, 1)}</bdi>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <CheckList c={o.checks ?? {}} />
      <div className="mt-auto flex gap-2 pt-4">
        {o.reached ? null : features.mt5 ? (
          <button type="button" onClick={() => setAsk("accept")} className="btn-primary min-w-0 flex-1 px-3"><Zap size={16} /> {t(l("Accept", "اقبل الفرصة"))}</button>
        ) : (
          <a {...orbexLink("trading", `/opportunities/${o.symbol}`)} className="btn-primary min-w-0 flex-1 px-3">{t(l("Trade on Orbex", "تداول على Orbex"))}</a>
        )}
        <button type="button" onClick={() => setAsk("alert")} className="btn-ghost px-3"><Bell size={16} /> {t(l("Alert", "نبّهني"))}</button>
        {!o.reached && <SizeButton o={o} />}
      </div>
      {ask === "alert" && <AlertDialog symbol={o.symbol} last={o.last} onClose={() => setAsk("")} />}
      {ask === "accept" && <Accept o={o} onClose={() => setAsk("")} />}
    </article>
  );
}

type Mt5 = { link: { account: string; riskPct: number; demo: boolean | null; online: boolean; balance: number | null; currency: string } | null };

/** The last look before an order goes to MetaTrader: which account, how much is at risk. */
function Accept({ o, onClose }: { o: Opportunity; onClose: () => void }) {
  const { t } = useI18n();
  const { data } = useApi<Mt5>("/api/my/mt5");
  const [state, setState] = useState("");
  const link = data?.link;
  const send = async () => {
    setState("busy");
    const r = await fetch("/api/my/mt5/accept", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ opportunityId: o.id }) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (r?.ok) play("success");
    track("trading", "opportunity_accept", "/opportunities", { id: o.id, ok: Boolean(r?.ok) });
    setState(r?.ok ? "sent" : j?.error || "error");
  };
  const row = (k: string, v: string, c = "") => (
    <div className="flex justify-between gap-4 border-b border-ink-line py-2.5 text-sm"><dt className="text-mute">{k}</dt><dd className={`font-semibold ${c}`} dir="ltr">{v}</dd></div>
  );
  return (
    <Dialog title={`${t(marketName(o.symbol))} · ${o.side === 1 ? t(l("Buy", "شراء")) : t(l("Sell", "بيع"))}`} onClose={onClose}>
      {state === "sent" ? (
        <>
          <p className="flex items-start gap-2 text-sm leading-relaxed text-[#c4d4ea]"><Check size={18} className="mt-0.5 shrink-0 text-emerald-300" /> {t(l("Sent to your MetaTrader. You'll get a message when the trade opens, or if MetaTrader refuses it.", "انبعتت لـ MetaTrader تبعك. رح توصلك رسالة لما تنفتح الصفقة، أو إذا MetaTrader رفضها."))}</p>
          <Link to="/connect" className="btn-primary mt-5 w-full">{t(l("Follow my orders", "تابع أوامري"))}</Link>
        </>
      ) : !data ? (
        <div className="h-24 animate-pulse rounded-xl bg-white/5" />
      ) : !link ? (
        <>
          <p className="text-sm leading-relaxed text-[#c4d4ea]">{t(l("Connect your MetaTrader 5 once, then accepting an opportunity opens it on your account. We never ask for your password.", "اربط MetaTrader 5 مرة وحدة، وبعدها قبول الفرصة بيفتحها بحسابك. ما منطلب كلمة السر أبداً."))}</p>
          <Link to="/connect" className="btn-primary mt-5 w-full">{t(l("Connect MetaTrader 5", "اربط MetaTrader 5"))}</Link>
        </>
      ) : (
        <>
          <dl>
            {row(t(l("Account", "الحساب")), `${link.account}${link.demo ? " · Demo" : link.demo === false ? " · Real" : ""}`, link.demo === false ? "text-amber-300" : "")}
            {row(t(l("At risk if it hits the stop", "المخاطرة إذا ضرب الوقف")), `${link.riskPct}%${link.balance ? ` ≈ ${fmtPx((link.balance * link.riskPct) / 100)} ${link.currency}` : ""}`)}
            {hasLevels(o) && row(t(l("Stop / Target", "الوقف / الهدف")), `${fmtPx(o.stop)} / ${fmtPx(o.target)}`)}
          </dl>
          <p className="mt-3 text-xs leading-relaxed text-mute">{t(l("This opens a trade at the market price. The decision and the result are yours.", "هالشي بيفتح صفقة بسعر السوق. القرار والنتيجة عليك."))}</p>
          {state && state !== "busy" && <p role="alert" className="mt-3 text-sm text-rose-300">{t(ACCEPT_ERROR[state] ?? LOAD_FAILED)}</p>}
          <button type="button" disabled={state === "busy"} onClick={send} className="btn-primary mt-5 w-full"><Zap size={16} /> {t(l("Open it on my account", "افتحها بحسابي"))}</button>
        </>
      )}
    </Dialog>
  );
}

export default function OpportunitiesPage() {
  const { t, lang } = useI18n();
  const { features } = useConfig();
  const showOpps = features.opportunities;
  const showView = features.insights;
  const { data, failed } = useApi<Opportunities>("/api/opportunities", 60_000);
  const view = useApi<Insights>("/api/insights", 5 * 60_000);
  const [group, setGroup] = useState("all");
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
  // a notification opens /opportunities#o12: the cards arrive after the page, so scroll once they are there
  // (again when the market view above or below them has loaded and moved everything)
  const ready = Boolean(data);
  const viewReady = Boolean(view.data) || view.failed;
  useEffect(() => {
    const linked = [...(data?.open ?? []), ...(data?.past ?? [])].find((o) => `#o${o.id}` === hash);
    if (linked) setStyle(styleOf(linked.tf));
  }, [ready, hash]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!hash || !(ready || viewReady)) return;
    const el = document.getElementById(hash.slice(1));
    el?.scrollIntoView({ block: el.tagName === "SECTION" ? "start" : "center" });
  }, [ready, viewReady, hash, mode]);
  const mine = data?.open.filter((o) => STYLE_TFS[mode].includes(o.tf)) ?? [];
  const past = data?.past.filter((o) => STYLE_TFS[mode].includes(o.tf)) ?? [];
  const groups = [...new Map(INSTRUMENTS.map((i) => [i.group.en, i.group])).values()].filter((g) => mine.some((o) => INSTRUMENTS.find((i) => i.id === o.symbol)?.group.en === g.en));
  const { favorites } = useDesk();
  // a group picked in the other style may have nothing here
  const shownGroup = groups.some((g) => g.en === group) ? group : "all";
  const matching = mine.filter((o) => shownGroup === "all" || INSTRUMENTS.find((i) => i.id === o.symbol)?.group.en === shownGroup);
  // starred opportunities, and any on a starred market, come first
  const open = favFirst(matching, (o) => favorites.includes(`opportunity:${o.id}`) || favorites.includes(`market:${o.symbol}`));
  // one answer per market: its newest opportunity (highest id). An older one still being followed waits in a closed list
  const newest = (o: Opportunity) => !mine.some((x) => x.symbol === o.symbol && x.id > o.id);
  const main = open.filter(newest);
  const older = open.filter((o) => !newest(o));
  const r = data?.records[mode];
  return (
    <>
      <PageHero
        title={showOpps && showView ? l("The market today, and its opportunities", "السوق اليوم، والفرص اللي فيه") : showOpps ? l("Opportunities right now", "الفرص الموجودة هلق") : l("Understand the market today", "افهم السوق اليوم")}
        lead={showOpps ? l(
          "Every hour we check 11 markets. When several indicators that made money over the last year give the same signal, it shows here with its reasons, its stop and its target.",
          "كل ساعة منفحص 11 سوق. لما كذا مؤشر ربحان خلال آخر سنة يعطوا نفس الإشارة، بتنزل الفرصة هون مع أسبابها ووقفها وهدفها.",
        ) : l("Forex, metals, oil, indices and crypto in plain words, updated twice a day. The numbers come from real prices and tested indicators.", "العملات والمعادن والنفط والمؤشرات والكريبتو بكلام بسيط، مرتين باليوم. الأرقام من أسعار حقيقية ومؤشرات مختبرة.")}
      >
        <button type="button" onClick={() => setAlert(true)} className="btn-primary"><Bell size={16} /> {showOpps ? t(l("Tell me about new ones", "خبرني بالجديد")) : t(l("Make an alert", "اعمل تنبيه"))}</button>
        {showOpps && showView && (
          <>
            <a href="#open" className="btn-ghost">{t(l("Opportunities", "الفرص"))}</a>
            <a href="#view" className="btn-ghost">{t(l("Market view", "فهم السوق"))}</a>
            <a href="#board" className="btn-ghost">{t(l("Every market", "كل الأسواق"))}</a>
          </>
        )}
      </PageHero>
      {showOpps && <SummaryBoard className="mb-12" />}
      {showView && view.data?.brief && <div className="wrap mb-12"><Brief b={view.data.brief} /></div>}
      {showOpps && (
      <section className="wrap scroll-mt-20" id="open">
        <TrialBar />
        <StyleSwitch className="mb-4" onPick={clearAddress} />
        <p className="mb-5 text-xs leading-relaxed text-mute">
          {t(mode === "day"
            ? l("Read from the 1-hour chart, and followed for a day at most. Costs weigh more on small moves.", "محسوبة من شارت الساعة، ومنتابعها لحد يوم واحد. التكاليف بتأثر أكتر على الحركات الصغيرة.")
            : l("Read from the 4-hour and daily charts, and followed for up to 7 and 30 days.", "محسوبة من شارت 4 ساعات وشارت اليوم، ومنتابعها لحد 7 و30 يوم."))}
        </p>
        {groups.length > 1 && (
          <div className="mb-5 flex flex-wrap gap-2">
            {[{ en: "all", ar: "الكل" }, ...groups].map((g) => (
              <button key={g.en} type="button" aria-pressed={shownGroup === g.en} onClick={() => setGroup(g.en)} className={`min-h-[44px] rounded-xl border px-4 text-sm font-bold transition ${shownGroup === g.en ? "border-aq bg-aq/15" : "border-ink-line text-mute hover:text-white"}`}>
                {g.en === "all" ? t(l("All", "الكل")) : t(g)}
              </button>
            ))}
          </div>
        )}
        {!data ? (
          failed ? <Empty title={LOAD_FAILED} /> : <Loading />
        ) : open.length ? (
          <>
            <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">{main.map((o, i) => <OpportunityCard key={o.id} o={o} tour={i === 0} />)}</div>
            {older.length > 0 && (
              <details key={hash} open={older.some((o) => `#o${o.id}` === hash)} className="mt-5 rounded-[14px] border border-ink-line p-4">
                <summary className="min-h-[36px] cursor-pointer text-sm font-semibold text-[#c4d4ea]">{t(l(`Older ones we still follow (${older.length})`, `فرص أقدم لسا منتابعها (${older.length})`))} <span className="font-normal text-mute">{t(l("A newer one on the same market replaced them.", "طلعت بعدها فرصة أحدث على نفس السوق."))}</span></summary>
                <div className="mt-4 grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">{older.map((o) => <OpportunityCard key={o.id} o={o} />)}</div>
              </details>
            )}
          </>
        ) : (
          <Empty title={l("No opportunity right now", "ما في فرصة هلق")} text={l("We'd rather show nothing than a weak setup. Save an alert and we'll tell you when one appears.", "أحسن ما نعرض شي ضعيف. احفظ تنبيه ومنخبرك لما تطلع فرصة.")}>
            <button type="button" onClick={() => setAlert(true)} className="btn-primary"><Bell size={16} /> {t(l("Tell me", "خبرني"))}</button>
            {showView && <a href="#view" className="btn-ghost">{t(l("See the market view", "شوف فهم السوق"))}</a>}
          </Empty>
        )}
        {data && <OtherStyle count={(s) => new Set(data.open.filter((o) => STYLE_TFS[s].includes(o.tf) && !o.reached).map((o) => o.symbol)).size} onPick={clearAddress} className="mt-4" />}
        {data?.updatedAt && <p className="mt-4 text-xs text-mute">{t(l("Last check:", "آخر فحص:"))} {fmtWhen(data.updatedAt, lang)}</p>}
      </section>
      )}

      {showView && <MarketView data={view.data} failed={view.failed} />}

      {showOpps && (
      <section className="wrap mt-16 scroll-mt-20" id="board">
        <SectionHead
          title={l("Every market, right now", "كل الأسواق، هلق")}
          lead={l(
            "Filled colour is a full trade that passed the five checks. An outline is only where the tested indicators point, and the arrow says why there's no trade yet.",
            "اللون المليان صفقة كاملة نجحت بالفحوصات الخمسة. الإطار الفاضي بس وين المؤشرات المختبرة، والسهم بيقلك ليش لسا ما في صفقة.",
          )}
        />
        <MarketBoard mode={mode} />
        <p className="mt-3 text-xs text-mute">
          <Link to="/regimes" className="inline-flex items-center gap-1 font-semibold text-aq-light">{t(l("What the market states mean", "شو يعني كل حالة سوق"))} <ArrowRight size={14} className="rtl:rotate-180" /></Link>
        </p>
      </section>
      )}

      {showOpps && r && r.n > 0 && (
        <section className="wrap mt-20" data-tour="opp-record">
          <SectionHead kicker={STYLE_NAME[mode]} title={l("How the past ones ended", "كيف خلصت الفرص السابقة")} lead={l("Every closed opportunity stays here, the losing ones too. Last 90 days.", "كل فرصة مسكّرة بتضل هون، حتى الخسرانة. آخر 90 يوم.")} />
          <dl className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {([
              [l("Closed", "مسكّرة"), String(r.n), ""],
              [l("Reached the target", "وصلت الهدف"), String(r.target), "text-emerald-300"],
              [l("Hit the stop", "ضربت الوقف"), String(r.stop), "text-rose-300"],
              [l("Sum of price moves", "مجموع حركة السعر"), pct(r.net), tone(r.net)],
            ] as [L, string, string][]).map(([k, v, c]) => (
              <div key={k.en} className="rounded-[14px] border border-ink-line bg-ink-2 p-4"><dt className="text-xs text-mute">{t(k)}</dt><dd dir="ltr" className={`num mt-1 text-xl font-bold rtl:text-right ${c}`}>{v}</dd></div>
            ))}
          </dl>
          <ul className="divide-y divide-ink-line rounded-[14px] border border-ink-line bg-ink-2">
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
        </section>
      )}
      <section className="wrap mt-10">
        <div className="rounded-[14px] border border-ink-line bg-ink-2/60 p-5 text-sm leading-relaxed text-mute">
          {t(
            l(
              "These are general signals from tested indicators, not advice for you personally. Prices come from a public feed, so your broker's price can be a little different.",
              "هي إشارات عامة من مؤشرات مختبرة، مو نصيحة شخصية إلك. الأسعار من مصدر عام، فممكن يختلف سعر الوسيط عندك شوي.",
            ),
          )}{" "}
          <Link to="/indicators" className="inline-flex items-center gap-1 font-semibold text-aq-light">{t(l("How the indicators are tested", "كيف منختبر المؤشرات"))} <ArrowRight size={14} className="rtl:rotate-180" /></Link>
        </div>
        <Risk />
      </section>
      {alert && <AlertDialog kind={showOpps ? "opportunity" : "signal"} onClose={() => setAlert(false)} />}
    </>
  );
}
