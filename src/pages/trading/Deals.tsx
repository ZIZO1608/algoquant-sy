import { Bell, ChevronDown, CircleHelp, Lock, Zap } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { MarketIcon } from "../../components/MarketIcon";
import { Fav } from "../../components/Fav";
import { closedNote, REGIME, WHY } from "../../content/regimes";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { favFirst, useDesk } from "../../lib/my";
import { CHART, HOLD, STYLE_TFS, useStyle } from "../../lib/style";
import { orbexLink } from "../../lib/track";
import { hasLevels, LockedLevels } from "./Access";
import { CheckList, DirectionBadge, ReachedBadge, SignalBadge, SizeButton, StateDetail, type Board } from "./Board";
import { CandleChart } from "./CandleChart";
import { Accept, OpportunityCard, Reasons, type Opportunity } from "./OpportunityCard";
import { checkedAt, LeanNumbers, type Row, type Summary } from "./Summary";
import { NoScalps, OtherStyle } from "./StylePicker";
import { AlertDialog, fmtPx, fmtWhen, Loading, LOAD_FAILED, marketName, useApi } from "./bits";

// The opportunities page's one list: every market once, with buy, sell or wait. A tap opens its chart and levels, and
// everything we know about it waits behind "Why?". A market without a trade shows no price at all.

const Part = ({ title, children }: { title: L; children: ReactNode }) => {
  const { t } = useI18n();
  return <div className="rounded-xl border border-ink-line bg-ink-2 p-4"><h4 className="mb-2.5 text-sm font-bold">{t(title)}</h4>{children}</div>;
};

/** The reasons, the checks, every indicator now and how the prices were worked out. */
function Why({ r, o, note }: { r: Row; o: Opportunity | null; note?: L }) {
  const { t } = useI18n();
  const style = useStyle();
  const board = useApi<Board>(`/api/board?mode=${style}`);
  const b = board.data?.mode === style ? board.data.rows.find((x) => x.id === r.id) : undefined;
  const checks = o?.checks ?? b?.held[0]?.checks;
  const state = REGIME[b?.regime?.id ?? "unclear"];
  return (
    <div className="animate-fade-in mt-3 grid items-start gap-3 md:grid-cols-2">
      {o && o.reasons.length > 0 && <Part title={l(`${o.agree} of ${o.total} tested indicators agreed when it opened`, `${o.agree} من ${o.total} مؤشر مختبر كانوا متفقين لما انفتحت`)}><p className="mb-2 text-xs text-mute">{t(l("The ones that had just changed their signal and opened it:", "اللي غيّروا إشارتهم وقتها وفتحوا الفرصة:"))}</p><Reasons o={o} /></Part>}
      {o && (
        <Part title={l("How the prices were worked out", "كيف انحسبت الأسعار")}>
          <p className="text-sm leading-relaxed text-[#c4d4ea]">{t(l(
            "The entry is the price when the signal came. The stop is 1.5 times the market's usual move (ATR 14) away from it, and the target is 3 times. So the possible gain is twice the possible loss, before costs.",
            "الدخول هو السعر لما إجت الإشارة. الوقف أبعد منه بمرة ونص حركة السوق المعتادة (ATR 14)، والهدف بتلات مرات. يعني الربح الممكن ضعف الخسارة الممكنة، قبل التكاليف.",
          ))}{checks?.scalp && <> {t(l("If neither is reached within an hour, the trade ends at the price then.", "وإذا ما وصل لا لهاد ولا لهاد خلال ساعة، الصفقة بتخلص على سعر وقتها."))}</>}{o.source === "admin" && <> {t(l("Our team added this one and may have set its own levels.", "هالفرصة ضافها فريقنا، وممكن يكون حدد مستوياتها بنفسه."))}</>}</p>
        </Part>
      )}
      {checks?.fresh !== undefined && <Part title={l("The five checks", "الفحوصات الخمسة")}><div className="-mt-4"><CheckList c={checks} /></div></Part>}
      <Part title={l("The indicators right now", "المؤشرات هلق")}>{r.lean.buys + r.lean.sells ? <LeanNumbers r={r} /> : <p className="text-sm text-mute">{t(WHY[r.why ?? "nothing"] ?? WHY.nothing)}</p>}</Part>
      {b && (
        <Part title={l("The market's state", "حالة السوق")}>
          <StateDetail r={b} />
          <p className="mt-3 text-sm leading-relaxed text-[#c4d4ea]">{t(state.rule)}</p>
          <p className="mt-1.5 text-xs leading-relaxed text-mute">{t(state.tip)}</p>
        </Part>
      )}
      {note && r.dataStatus === "ready" && <Part title={l("In plain words", "بكلام بسيط")}><p className="text-sm leading-relaxed text-[#c4d4ea]">{t(note)}</p></Part>}
      {r.more.length > 0 && (
        <div className="md:col-span-2">
          <h4 className="mb-2.5 text-sm font-bold">{t(l("Older ones on this market we still follow", "فرص أقدم على هالسوق لسا منتابعها"))}</h4>
          <div className="grid items-start gap-3 md:grid-cols-2">{r.more.map((x) => <OpportunityCard key={x.id} o={x} />)}</div>
        </div>
      )}
    </div>
  );
}

function Detail({ r, o, note, linked }: { r: Row; o: Opportunity | null; note?: L; /** a link came for an older trade, which waits behind "Why?" */ linked: boolean }) {
  const { t, lang } = useI18n();
  const style = useStyle();
  const { features } = useConfig();
  const [why, setWhy] = useState(linked);
  const [ask, setAsk] = useState<"" | "alert" | "accept">("");
  const tf = o?.tf ?? STYLE_TFS[style].at(-1)!;
  const team = o && (lang === "ar" ? o.note_ar || o.note_en : o.note_en || o.note_ar);
  return (
    <div className="animate-fade-in border-t border-ink-line bg-ink/40 p-3 sm:p-5">
      {o?.reached ? (
        <p className="mb-3 text-sm leading-relaxed text-[#c4d4ea]">{t(l("Don't open this one now: it's over. Our next check closes it and adds it to the record.", "لا تفتحها هلق: خلصت. الفحص الجاي بيسكّرها وبيضيفها للسجل."))}</p>
      ) : !o ? (
        <p className="mb-3 text-sm leading-relaxed text-[#c4d4ea]"><b className="text-white">{t(l("No trade now.", "ما في صفقة هلق."))}</b> {t(r.why === "closed" ? closedNote(r.id) : WHY[r.why ?? "quiet"] ?? WHY.quiet)}</p>
      ) : r.dataStatus === "closed" ? (
        <p className="mb-3 text-sm leading-relaxed text-amber-200">{t(closedNote(r.id, true))}</p>
      ) : null}
      {team && <p className="mb-3 text-sm leading-relaxed text-[#c4d4ea]">{team}</p>}
      <CandleChart id={r.id} tf={tf} levels={o && hasLevels(o) ? o : null} />
      {o && !hasLevels(o) && <div className="mt-3"><LockedLevels /></div>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {o && !o.reached && <SizeButton o={o} className="max-sm:flex-1" />}
        {o && !o.reached && (features.mt5 ? (
          <button type="button" onClick={() => setAsk("accept")} className="btn-primary px-4 max-sm:flex-1"><Zap size={16} /> {t(l("Accept", "اقبل الفرصة"))}</button>
        ) : (
          <a {...orbexLink("trading", `/opportunities/${o.symbol}`)} className="btn-primary whitespace-nowrap px-4 max-sm:flex-1">{t(l("Trade on Orbex", "تداول على Orbex"))}</a>
        ))}
        <button type="button" onClick={() => setAsk("alert")} className={`${o ? "btn-ghost" : "btn-primary"} px-4`}><Bell size={16} /> {t(o ? l("Alert", "نبّهني") : l("Tell me when there's a trade", "خبرني لما تطلع صفقة"))}</button>
        {o && <Fav kind="opportunity" id={o.id} name={`${t(marketName(o.symbol))} ${o.side === 1 ? t(l("buy", "شراء")) : t(l("sell", "بيع"))}`} />}
        <button type="button" data-tour="deal-why" aria-expanded={why} onClick={() => setWhy(!why)} className="btn-ghost px-4 max-sm:w-full sm:ms-auto"><CircleHelp size={16} className="text-aq-light" /> {t(l("Why?", "افهم ليش؟"))} <ChevronDown size={15} className={`transition-transform ${why ? "rotate-180" : ""}`} /></button>
      </div>
      {why && <Why r={r} o={o} note={note} />}
      {ask === "alert" && <AlertDialog symbol={r.id} last={r.last} kind={o ? undefined : features.opportunities ? "opportunity" : "signal"} onClose={() => setAsk("")} />}
      {ask === "accept" && o && <Accept o={o} onClose={() => setAsk("")} />}
    </div>
  );
}

const COLS = "sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_1fr_1fr_1fr]";

function Deal({ r, open, onToggle, note, tour, linked }: { r: Row; open: boolean; onToggle: () => void; note?: L; tour: boolean; linked: boolean }) {
  const { t, lang } = useI18n();
  const o = r.opps[0] ?? null;
  const level = (name: L, v: number | null, c: string) => (
    <span className="block rounded-lg bg-ink/60 px-2 py-1.5 text-center sm:bg-transparent sm:p-0 sm:text-start">
      <span className="block text-[11px] text-mute sm:sr-only">{t(name)}</span>
      {v == null ? <Lock size={14} className="inline text-mute" aria-label={t(l("locked", "مقفول"))} /> : <bdi dir="ltr" className={`num text-sm font-bold sm:text-base ${c}`}>{fmtPx(v)}</bdi>}
    </span>
  );
  return (
    <li id={o ? `o${o.id}` : `deal-${r.id}`} data-tour={tour ? "deal-row" : undefined} className="scroll-mt-24">
      <button type="button" aria-expanded={open} onClick={onToggle} className={`flex w-full items-center gap-3 px-3 py-3.5 text-start transition-colors hover:bg-white/5 sm:px-5 ${open ? "bg-white/5" : ""}`}>
        <span className={`grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 ${COLS}`}>
          <span className="flex min-w-0 items-center gap-3">
            <MarketIcon id={r.id} size={36} />
            <span className="min-w-0"><b className="block leading-snug">{t(marketName(r.id))}</b>{o && <span className="block text-xs text-mute">{t(HOLD[o.tf])} · {fmtWhen(o.openedAt, lang)}</span>}</span>
          </span>
          <span>{o?.reached ? <ReachedBadge hit={o.reached} /> : o ? <DirectionBadge side={o.side} solid /> : <SignalBadge s="WAIT" />}</span>
          {o && (
            <span className="col-span-2 grid grid-cols-3 gap-2 sm:contents">
              {level(l("Entry", "الدخول"), o.entry, "text-white")}
              {level(l("Stop", "الوقف"), o.stop, "text-rose-300")}
              {level(l("Target", "الهدف"), o.target, "text-emerald-300")}
            </span>
          )}
        </span>
        <ChevronDown size={18} className={`shrink-0 self-start text-mute transition-transform max-sm:mt-2.5 sm:self-center ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <Detail key={o?.id ?? r.id} r={r} o={o} note={note} linked={linked} />}
    </li>
  );
}

export function Deals({ hash, notes, onPick }: { hash: string; notes?: Record<string, L>; onPick: () => void }) {
  const { t, lang } = useI18n();
  const { data, failed } = useApi<Summary>("/api/summary", 60_000);
  const style = useStyle();
  const { favorites } = useDesk();
  const [open, setOpen] = useState<string | null>(null);
  const rows = data?.[style];
  const linkedRow = rows?.find((r) => [...r.opps, ...r.more].some((o) => `#o${o.id}` === hash));
  useEffect(() => {
    if (linkedRow) setOpen(linkedRow.id);
  }, [linkedRow?.id, hash]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!data || !rows) return failed ? <p className="text-sm text-mute">{t(LOAD_FAILED)}</p> : <Loading />;
  // trades first, then the starred markets
  const sorted = favFirst(rows, (r) => favorites.includes(`market:${r.id}`) || r.opps.some((o) => favorites.includes(`opportunity:${o.id}`))).sort((a, b) => b.opps.length - a.opps.length);
  const trades = rows.filter((r) => r.opps.some((o) => !o.reached)).length;
  return (
    <>
      <p className="mb-3 text-sm text-mute">
        <b className="text-white">{trades ? t(l(`${trades} ${trades === 1 ? "trade" : "trades"} now`, trades === 1 ? "صفقة وحدة هلق" : trades === 2 ? "صفقتين هلق" : `${trades} ${trades < 11 ? "صفقات" : "صفقة"} هلق`)) : t(l("No trade right now", "ما في صفقة هلق"))}</b>
        {checkedAt(data, style) && <> · {t(l("Last check:", "آخر فحص:"))} {fmtWhen(checkedAt(data, style)!, lang)}</>}
      </p>
      <NoScalps rows={rows} className="mb-3" />
      <OtherStyle count={(s) => data[s].filter((r) => r.opps.some((o) => !o.reached)).length} onPick={onPick} className="mb-3" />
      <div className="overflow-hidden rounded-[14px] border border-ink-line bg-ink-2">
        <div className="hidden border-b border-ink-line px-5 py-2.5 text-xs font-semibold text-mute sm:flex sm:gap-3">
          <div className={`grid flex-1 gap-3 ${COLS}`}>{[l("Market", "السوق"), l("Decision", "القرار"), l("Entry", "الدخول"), l("Stop", "الوقف"), l("Target", "الهدف")].map((x) => <span key={x.en}>{t(x)}</span>)}</div>
          <span className="w-[18px]" />
        </div>
        <ul className="divide-y divide-ink-line">
          {sorted.map((r, i) => <Deal key={r.id} r={r} tour={i === 0} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} note={notes?.[r.id]} linked={r.more.some((o) => `#o${o.id}` === hash)} />)}
        </ul>
      </div>
    </>
  );
}
