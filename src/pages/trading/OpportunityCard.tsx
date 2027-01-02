import { Bell, Check, ChevronDown, Clock, Zap } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Fav } from "../../components/Fav";
import { INDICATORS, type Tf } from "../../content/indicators";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { liveOf, useMarket } from "../../lib/market";
import { play } from "../../lib/sound";
import { CHART, HOLD, styleOf, type Style } from "../../lib/style";
import { orbexLink, track } from "../../lib/track";
import { AlertDialog, Dialog, fmtPx, fmtWhen, LOAD_FAILED, marketName, pct, Side, tone, useApi } from "./bits";
import { hasLevels, LockedLevels, type WithLevels } from "./Access";
import { CheckList, ReachedBadge, SizeButton, type Checks } from "./Board";

// One published opportunity: its card, and the last look before an order goes to MetaTrader.

type Reason = { ind: string; k: number; label: string; trades: number; wins: number; net: number; pf: number | null };
export type Opportunity = {
  id: number; source: "auto" | "admin"; symbol: string; tf: Tf; side: 1 | -1; entry: number | null; stop: number | null; target: number | null; locked?: boolean;
  reasons: Reason[]; agree: number; total: number; note_en: string; note_ar: string;
  status: "open" | "target" | "stop" | "expired" | "closed"; openedAt: string; expiresAt: string; closedAt: string | null; closePrice: number | null; result: number | null; last: number | null;
  checks?: Checks;
  /** the price got to this level since the last check; the next one closes it */
  reached?: "stop" | "target" | null;
};
type OppRecord = { n: number; target: number; stop: number; wins: number; net: number };
export type Opportunities = { open: Opportunity[]; past: Opportunity[]; records: Record<Style, OppRecord>; updatedAt: string | null };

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

/** The tested settings behind a trade, and how each did over the last year (a scalp: the last 2 to 3 months). */
export function Reasons({ o }: { o: Opportunity }) {
  const { t } = useI18n();
  return (
    <ul className="space-y-2 text-sm">
      {o.reasons.map((r) => (
        <li key={`${r.ind}${r.k}`} className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 text-[#c4d4ea]">{t(INDICATORS.find((i) => i.id === r.ind)?.name ?? l(r.ind, r.ind))} <bdi dir="ltr" className="text-mute">{r.label}</bdi></span>
          <span className="shrink-0 text-xs text-mute">
            {t(styleOf(o.tf) === "scalp" ? l(`${r.wins} of ${r.trades} won in 2–3 months`, `ربح ${r.wins} من ${r.trades} خلال شهرين تلاتة`) : l(`${r.wins} of ${r.trades} won this year`, `ربح ${r.wins} من ${r.trades} خلال سنة`))} <bdi dir="ltr" className={`num ${tone(r.net)}`}>{pct(r.net, 1)}</bdi>
          </span>
        </li>
      ))}
    </ul>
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
          {t(l("Don't open this one now: it's over. Our next check closes it and adds it to the record.", "لا تفتحها هلق: خلصت. الفحص الجاي بيسكّرها وبيضيفها للسجل."))}
        </p>
      )}
      {note && <p className="mt-3 text-sm leading-relaxed text-[#c4d4ea]">{note}</p>}
      {o.reasons.length > 0 && (
        <div className="mt-4 border-t border-ink-line pt-2">
          <button type="button" aria-expanded={why} onClick={() => setWhy(!why)} className="flex min-h-[44px] w-full items-center justify-between gap-2 text-start text-sm font-semibold">
            <span>{t(l(`${o.agree} of ${o.total} tested indicators agreed when it opened`, `${o.agree} من ${o.total} مؤشر مختبر كانوا متفقين لما انفتحت`))}</span>
            <ChevronDown size={16} className={`shrink-0 text-mute transition-transform ${why ? "rotate-180" : ""}`} />
          </button>
          {why && <div className="animate-fade-in pb-1 pt-1"><Reasons o={o} /></div>}
        </div>
      )}
      <CheckList c={o.checks ?? {}} />
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        {o.reached ? null : features.mt5 ? (
          <button type="button" onClick={() => setAsk("accept")} className="btn-primary min-w-0 flex-1 px-3"><Zap size={16} /> {t(l("Accept", "اقبل الفرصة"))}</button>
        ) : (
          <a {...orbexLink("trading", `/opportunities/${o.symbol}`)} className="btn-primary min-w-0 flex-1 px-3">{t(l("Trade on Orbex", "تداول على Orbex"))}</a>
        )}
        <button type="button" onClick={() => setAsk("alert")} className="btn-ghost px-3"><Bell size={16} /> {t(l("Alert", "نبّهني"))}</button>
        {!o.reached && <SizeButton o={o} className="basis-full" />}
      </div>
      {ask === "alert" && <AlertDialog symbol={o.symbol} last={o.last} onClose={() => setAsk("")} />}
      {ask === "accept" && <Accept o={o} onClose={() => setAsk("")} />}
    </article>
  );
}

type Mt5 = { link: { account: string; riskPct: number; demo: boolean | null; online: boolean; balance: number | null; currency: string } | null };

/** The last look before an order goes to MetaTrader: which account, how much is at risk. */
export function Accept({ o, onClose }: { o: Opportunity; onClose: () => void }) {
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
          {styleOf(o.tf) === "scalp" && <p className="mt-2 text-xs leading-relaxed text-amber-200">{t(l("This is a scalp: if it reaches neither the stop nor the target, close it yourself after an hour. MetaTrader won't.", "هاي صفقة سكالبينغ: إذا ما وصلت لا للوقف ولا للهدف، سكّرها إنت بعد ساعة. MetaTrader ما بيسكّرها لحاله."))}</p>}
          {state && state !== "busy" && <p role="alert" className="mt-3 text-sm text-rose-300">{t(ACCEPT_ERROR[state] ?? LOAD_FAILED)}</p>}
          <button type="button" disabled={state === "busy"} onClick={send} className="btn-primary mt-5 w-full"><Zap size={16} /> {t(l("Open it on my account", "افتحها بحسابي"))}</button>
        </>
      )}
    </Dialog>
  );
}
