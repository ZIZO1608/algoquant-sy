import { ArrowDown, ArrowUp, Check, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Select } from "../../components/Select";
import { PageHero } from "../../components/ui";
import { INSTRUMENTS } from "../../content/indicators";
import { l, useI18n, type L } from "../../lib/i18n";
import { liveOf, useMarket } from "../../lib/market";
import { costOf, isStop, isTarget, lossPerLot, lotsFor, marginOf, MIN_LOT, moveOf, riskBudget, SPECS, stopFor, type Trade } from "../../lib/sizing";
import { Field, Risk } from "./bits";
import { digitsOf } from "./calculatorLink";

// The risk calculator (src/lib/sizing.ts does the arithmetic). Everything about the account is kept on this device, so the
// next time only the prices of the trade are typed. An opportunity opens it with its own prices in the address.

type Cur = "USD" | "EUR" | "GBP";
const CURS: Record<Cur, { sign: string; name: L; pair?: string }> = {
  USD: { sign: "$", name: l("US dollar", "دولار أمريكي") },
  EUR: { sign: "€", name: l("Euro", "يورو"), pair: "EURUSD" },
  GBP: { sign: "£", name: l("Pound", "باوند"), pair: "GBPUSD" },
};
/** As typed, so a half-written number stays as it is. */
type Account = { balance: string; cur: Cur; by: "pct" | "amount"; pct: string; amount: string; leverage: string; commission: string; contracts: Record<string, string> };
const SAVED = "aq_size";
const FRESH: Account = { balance: "1000", cur: "USD", by: "pct", pct: "1", amount: "20", leverage: "30", commission: "", contracts: {} };
function savedAccount(): Account {
  try {
    const v = JSON.parse(localStorage.getItem(SAVED) || "null");
    if (v && typeof v.balance === "string") return { ...FRESH, ...v, cur: v.cur in CURS ? v.cur : "USD", contracts: { ...v.contracts } };
    // what the old size window kept
    if (v && [v.capital, v.risk, v.leverage].every((x: unknown) => typeof x === "number" && Number.isFinite(x))) return { ...FRESH, balance: String(v.capital), pct: String(v.risk), leverage: String(v.leverage) };
  } catch {
    /* storage blocked or broken */
  }
  return FRESH;
}

/** Keeps digits and one point, also when they were typed on an Arabic keyboard. */
const clean = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[٫,،]/g, ".").replace(/[^\d.]/g, "").replace(/(\..*)\./g, "$1");
const MORE: [string, L][] = [["AUDUSD", l("AUD/USD", "أسترالي/دولار")], ["NZDUSD", l("NZD/USD", "نيوزلندي/دولار")], ["USDCHF", l("USD/CHF", "دولار/فرنك")], ["USDCAD", l("USD/CAD", "دولار/كندي")]];
const OTHER = "OTHER";
const LEVERAGES = ["10", "20", "30", "50", "100", "200", "400", "500"];

const Num = ({ value, onChange, label, prefix, invalid }: { value: string; onChange: (v: string) => void; label?: string; prefix?: string; invalid?: boolean }) => (
  <span className="relative block" dir="ltr">
    {prefix && <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-mute">{prefix}</span>}
    <input className={`input num ${prefix ? "pl-8" : ""} ${invalid ? "border-rose-400/70" : ""}`} inputMode="decimal" autoComplete="off" aria-label={label} aria-invalid={invalid} value={value} onChange={(e) => onChange(clean(e.target.value))} />
  </span>
);

function Two<T extends string>({ value, options, onChange, label }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-xl border border-ink-line bg-ink p-1">
      {options.map(([id, name]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className={`flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-bold transition-colors ${value === id ? "bg-aq/20 text-white" : "text-mute hover:text-white"}`}>{name}</button>
      ))}
    </div>
  );
}

export default function CalculatorPage() {
  const { t } = useI18n();
  const { tickers } = useMarket();
  const [params] = useSearchParams();
  const given = (k: string) => clean(params.get(k) ?? "");
  const [a, setA] = useState(savedAccount);
  const set = (patch: Partial<Account>) => setA((old) => ({ ...old, ...patch }));
  useEffect(() => {
    try {
      localStorage.setItem(SAVED, JSON.stringify(a));
    } catch {
      /* not saved, still works */
    }
  }, [a]);
  const [symbol, setSymbol] = useState(() => (params.get("s") ?? "") in SPECS ? params.get("s")! : "XAUUSD");
  const [side, setSide] = useState<"buy" | "sell">(params.get("side") === "sell" ? "sell" : "buy");
  const [entry, setEntry] = useState(given("entry"));
  const [stop, setStop] = useState(given("stop"));
  const [target, setTarget] = useState(given("target"));
  const [spread, setSpread] = useState(given("spread"));
  const [mode, setMode] = useState<"size" | "risk">("size");
  const [lotsTyped, setLots] = useState("0.01");
  const fromTrade = Boolean(given("entry") && given("stop"));

  const px = (s: string) => tickers[liveOf(s)?.pair ?? s]?.p ?? null;
  const quote = symbol === OTHER ? null : px(symbol);
  const live = quote === null ? null : quote.toFixed(digitsOf(quote));
  const pickMarket = (s: string) => {
    setSymbol(s);
    setEntry("");
    setStop("");
    setTarget("");
    setSpread("");
  };

  const base = SPECS[symbol] ?? { contract: 0, unit: "" };
  const contractText = a.contracts[symbol] ?? (base.contract ? String(base.contract) : "");
  const spec = { ...base, contract: Number(contractText) };
  const cur = CURS[a.cur];
  const rate = cur.pair ? px(cur.pair) : 1;
  const e = Number(entry), s = Number(stop), g = Number(target), balance = Number(a.balance);
  const dir = side === "buy" ? 1 : -1;
  const budget = a.by === "pct" ? riskBudget(balance, Number(a.pct)) : Number(a.amount) > 0 ? Number(a.amount) : null;
  const trade: Trade = { spec, side: dir, entry: e, rate: rate ?? 1, spread: Number(spread) || 0, commission: Number(a.commission) || 0 };
  const paid = trade.spread! + trade.commission! > 0;
  const badStop = stop !== "" && e > 0 && !isStop(dir, e, s);
  const badTarget = target !== "" && e > 0 && !isTarget(dir, e, g);
  const ready = e > 0 && spec.contract > 0 && rate !== null;
  const one = ready && !badStop && stop !== "" ? lossPerLot(trade, s) : null;
  const sized = one !== null && budget ? lotsFor(trade, s, budget) : null;
  const lots = mode === "size" ? sized : Number(lotsTyped) || null;
  const loss = one !== null && lots ? one * lots : null;
  const gain = ready && target !== "" && !badTarget && lots ? (moveOf(trade, g) - costOf(trade)) * lots : null;
  const ratio = loss && gain && gain > 0 ? gain / loss : null;
  const margin = ready && lots && Number(a.leverage) > 0 ? marginOf(trade, lots, Number(a.leverage)) : null;
  const ownStop = mode === "risk" && ready && lots && budget ? stopFor(trade, lots, budget) : null;

  const money = (v: number) => `${cur.sign}${Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const share = (v: number) => (balance > 0 ? `${((Math.abs(v) / balance) * 100).toFixed(2)}%` : "");
  const both = (v: number) => <>{money(v)} {share(v) && <span className="text-sm font-semibold opacity-80">({share(v)})</span>}</>;
  // towards the entry, so the rounded price never risks more than was chosen
  const price = (v: number) => {
    const d = digitsOf(e), f = 10 ** d;
    return ((dir === 1 ? Math.ceil(v * f - 1e-6) : Math.floor(v * f + 1e-6)) / f).toFixed(d);
  };
  const tooSmall = mode === "size" && sized === 0 && one !== null;
  const over = mode === "risk" && loss !== null && budget !== null && loss > budget + 0.005;

  const row = (k: L, v: ReactNode, c = "") => (
    <div className="flex items-baseline justify-between gap-4 border-t border-ink-line py-3"><dt className="text-sm text-mute">{t(k)}</dt><dd dir="ltr" className={`num text-end text-lg font-bold ${c}`}>{v}</dd></div>
  );
  const warn = (text: L, c = "text-amber-300") => <p className={`flex items-start gap-2 text-sm leading-relaxed ${c}`}><TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> <span>{t(text)}</span></p>;
  const missing = !(balance > 0) ? l("Enter your balance.", "حط رصيد حسابك.")
    : !budget ? l("Enter how much you accept to lose.", "حط قديش مستعد تخسر.")
    : rate === null ? l("Waiting for the live exchange rate of your currency.", "ناطرين سعر صرف عملتك المباشر.")
    : !(spec.contract > 0) ? l("Enter the contract size from your broker.", "حط حجم العقد من عند الوسيط تبعك.")
    : !(e > 0) ? l("Enter the entry price.", "حط سعر الدخول.")
    : mode === "risk" && !lots ? l("Enter your size in lots.", "حط حجم اللوت تبعك.")
    : mode === "size" && badStop ? l("The stop is on the wrong side of the entry.", "الوقف بالجهة الغلط من سعر الدخول.")
    : mode === "size" && stop === "" ? l("Enter the stop loss.", "حط وقف الخسارة.")
    : null;
  const inStep = lots ? lots.toFixed(Math.max(2, (String(lots).split(".")[1] ?? "").length)) : "";

  return (
    <>
      <PageHero title={l("Risk calculator", "حاسبة المخاطرة")} lead={l("How big should the trade be, so a loss never takes more than you chose?", "قديش لازم يكون حجم الصفقة، لحتى الخسارة ما تاخد أكتر من اللي اخترته؟")} />
      <section className="wrap grid items-start gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <div className="card space-y-4 p-4 sm:p-6" data-tour="calc-account">
            <h2 className="flex flex-wrap items-baseline justify-between gap-2 text-lg font-bold">{t(l("Your account", "حسابك"))} <span className="text-xs font-normal text-mute">{t(l("Saved on this device", "بينحفظ على هالجهاز"))}</span></h2>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t(l("Balance now", "الرصيد الحالي"))}><Num prefix={cur.sign} value={a.balance} onChange={(balance) => set({ balance })} /></Field>
              <Field label={t(l("Currency", "عملة الحساب"))}><Select value={a.cur} onChange={(v) => set({ cur: v })} options={(Object.keys(CURS) as Cur[]).map((c) => ({ value: c, label: `${c} · ${t(CURS[c].name)}` }))} /></Field>
              <div>
                <p className="mb-1.5 text-sm font-medium text-[#c4d4ea]">{t(l("I accept to lose", "مستعد اخسر"))}</p>
                <Two label={t(l("Risk as", "المخاطرة كـ"))} value={a.by} onChange={(by) => set({ by })} options={[["pct", "%"], ["amount", t(l("Amount", "مبلغ"))]]} />
              </div>
              <Field label={a.by === "pct" ? t(l("Percent of the balance", "نسبة من الرصيد")) : t(l("Amount", "المبلغ"))}>
                {a.by === "pct" ? <Num prefix="%" value={a.pct} onChange={(pct) => set({ pct })} /> : <Num prefix={cur.sign} value={a.amount} onChange={(amount) => set({ amount })} />}
              </Field>
            </div>
            {budget !== null && <p className="text-sm text-mute">{t(l("If the trade loses, you lose about", "إذا خسرت الصفقة، بتخسر تقريباً"))} <b dir="ltr" className="num text-white">{both(budget)}</b></p>}
            {budget !== null && balance > 0 && budget / balance > 0.02 + 1e-9 && warn(l("More than 2% a trade is a lot: a few losses in a row hurt badly.", "أكتر من 2% بالصفقة كتير: كم خسارة ورا بعض بيوجعوا كتير."))}
          </div>

          <div className="card space-y-4 p-4 sm:p-6" data-tour="calc-trade">
            <h2 className="text-lg font-bold">{t(l("The trade", "الصفقة"))}</h2>
            {fromTrade && <p className="flex items-start gap-2 text-sm text-emerald-300"><Check size={16} className="mt-0.5 shrink-0" aria-hidden /> {t(l("The prices came from the opportunity. Change them if yours differ.", "الأسعار إجت من الفرصة. غيّرها إذا الأسعار عندك مختلفة."))}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t(l("Market", "السوق"))}>
                <Select withIcon value={symbol} onChange={pickMarket} options={[...INSTRUMENTS.map((i) => ({ value: i.id, label: t(i.name), icon: <MarketIcon id={i.id} /> })), ...MORE.map(([id, name]) => ({ value: id, label: t(name) })), { value: OTHER, label: t(l("Another market (priced in dollars)", "سوق تاني (سعره بالدولار)")) }]} />
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-medium text-[#c4d4ea]">{t(l("Direction", "الاتجاه"))}</p>
                <Two label={t(l("Direction", "الاتجاه"))} value={side} onChange={setSide} options={[["buy", <><ArrowUp size={15} className="text-emerald-300" aria-hidden /> {t(l("Buy", "شراء"))}</>], ["sell", <><ArrowDown size={15} className="text-rose-300" aria-hidden /> {t(l("Sell", "بيع"))}</>]]} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-1">
                <Field label={t(l("Entry", "سعر الدخول"))}><Num value={entry} onChange={setEntry} /></Field>
                {live !== null && <button type="button" onClick={() => setEntry(live)} className="mt-1 inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-aq-light"><RefreshCw size={12} aria-hidden /> {t(l("Use the price now", "حط السعر الحالي"))} <bdi dir="ltr" className="num">{live}</bdi></button>}
              </div>
              <Field label={t(l("Stop loss", "وقف الخسارة"))}><Num value={stop} onChange={setStop} invalid={badStop} /></Field>
              <Field label={t(l("Take profit", "جني الأرباح"))}><Num value={target} onChange={setTarget} invalid={badTarget} /></Field>
            </div>
            {badStop && warn(side === "buy" ? l("When you buy, the stop is below the entry.", "بالشراء، الوقف بيكون تحت سعر الدخول.") : l("When you sell, the stop is above the entry.", "بالبيع، الوقف بيكون فوق سعر الدخول."), "text-rose-300")}
            {badTarget && warn(side === "buy" ? l("When you buy, the target is above the entry.", "بالشراء، الهدف بيكون فوق سعر الدخول.") : l("When you sell, the target is below the entry.", "بالبيع، الهدف بيكون تحت سعر الدخول."), "text-rose-300")}

            <details className="rounded-xl border border-ink-line" open={symbol === OTHER || undefined}>
              <summary className="flex min-h-[44px] cursor-pointer items-center px-3.5 text-sm font-semibold text-[#c4d4ea]">{t(l("From your broker: leverage, contract, costs", "من الوسيط: الرافعة، العقد، التكاليف"))}</summary>
              <div className="grid grid-cols-2 gap-3 border-t border-ink-line p-3.5">
                <Field label={t(l("Leverage", "الرافعة"))}>
                  <Select value={a.leverage} onChange={(leverage) => set({ leverage })} options={[{ value: "0", label: t(l("I don't know", "ما بعرف")) }, ...[...new Set([...LEVERAGES, a.leverage])].filter((x) => Number(x) > 0).sort((x, y) => Number(x) - Number(y)).map((x) => ({ value: x, label: `1:${x}` }))]} />
                </Field>
                <Field label={`${t(l("One lot is", "اللوت الواحد"))} ${spec.unit && spec.unit !== "index" ? `(${spec.unit})` : ""}`}>
                  <Num value={contractText} onChange={(v) => set({ contracts: { ...a.contracts, [symbol]: v } })} />
                </Field>
                <Field label={t(l("Spread (in price)", "السبريد (بالسعر)"))}><Num value={spread} onChange={setSpread} /></Field>
                <Field label={t(l("Commission per lot", "العمولة لكل لوت"))}><Num prefix={cur.sign} value={a.commission} onChange={(commission) => set({ commission })} /></Field>
                {a.contracts[symbol] !== undefined && base.contract > 0 && Number(a.contracts[symbol]) !== base.contract && (
                  <button type="button" onClick={() => setA(({ contracts: { [symbol]: _, ...contracts }, ...rest }) => ({ ...rest, contracts }))} className="col-span-2 min-h-[36px] text-start text-xs font-semibold text-aq-light">{t(l(`Back to the usual contract (${base.contract})`, `رجّع العقد المعتاد (${base.contract})`))}</button>
                )}
              </div>
            </details>
          </div>
        </div>

        {/* the answer */}
        <div className="card p-4 sm:p-6 lg:sticky lg:top-24" data-tour="calc-answer">
          <Two label={t(l("What do you want to know?", "شو بدك تعرف؟"))} value={mode} onChange={setMode} options={[["size", t(l("What size?", "قديش اللوت؟"))], ["risk", t(l("I have the size", "عندي حجم اللوت"))]]} />
          {mode === "risk" && <div className="mt-4"><Field label={t(l("Your size (lots)", "حجم اللوت تبعك"))}><Num value={lotsTyped} onChange={setLots} /></Field></div>}
          <div aria-live="polite" className="mt-4">
            {missing ? (
              <p className="py-10 text-center text-sm text-mute">{t(missing)}</p>
            ) : (
              <>
                {mode === "size" ? (
                  <div className="rounded-xl bg-aq/10 p-4 text-center">
                    <p className="text-sm text-[#c4d4ea]">{t(l("The right size", "حجم اللوت المناسب"))}</p>
                    <p dir="ltr" className="num mt-1 text-4xl font-extrabold text-white">{tooSmall ? "—" : <>{inStep} <span className="text-lg font-semibold text-aq-light">lot</span></>}</p>
                    <p className="mt-1 text-xs text-mute">{paid ? t(l("After the costs you entered", "بعد التكاليف اللي حطيتها")) : t(l("Before costs", "قبل التكاليف"))}</p>
                  </div>
                ) : (
                  <div className={`rounded-xl p-4 text-center ${over ? "bg-rose-400/10" : "bg-aq/10"}`}>
                    <p className="text-sm text-[#c4d4ea]">{loss !== null ? t(l("With this size you risk", "بهالحجم عم تخاطر بـ")) : t(l("Your stop should be at", "لازم يكون الوقف عند"))}</p>
                    <p dir="ltr" className={`num mt-1 text-3xl font-extrabold ${over ? "text-rose-300" : "text-white"}`}>{loss !== null ? both(loss) : ownStop !== null ? price(ownStop) : "—"}</p>
                    {loss !== null && <p className="mt-1 text-xs text-mute">{over ? t(l("More than you chose", "أكتر من اللي اخترته")) : t(l("Within what you chose", "ضمن اللي اخترته"))}</p>}
                  </div>
                )}
                {tooSmall && <div className="mt-4">{warn(l(`Even the smallest size (${MIN_LOT} lot) would lose ${money(one! * MIN_LOT)}, more than you chose. Skip this one, or use a closer stop only if the chart allows it.`, `حتى أصغر حجم (${MIN_LOT} لوت) بيخسّرك ${money(one! * MIN_LOT)}، أكتر من اللي اخترته. فوّتها، أو قرّب الوقف بس إذا الشارت بيسمح.`))}</div>}
                <dl className="mt-4">
                  {mode === "risk" && loss !== null && ownStop !== null && row(l(`Stop that risks ${money(budget!)}`, `الوقف اللي بيخاطر بـ ${money(budget!)}`), price(ownStop), "text-rose-300")}
                  {mode === "size" && loss !== null && row(l("If it hits the stop", "إذا ضرب الوقف"), <>−{both(loss)}</>, "text-rose-300")}
                  {gain !== null && row(l("If it reaches the target", "إذا وصل الهدف"), <>{gain >= 0 ? "+" : "−"}{both(gain)}</>, gain >= 0 ? "text-emerald-300" : "text-rose-300")}
                  {ratio !== null && row(l("Risk to reward", "المخاطرة إلى الربح"), `1 : ${ratio.toFixed(1)}`, ratio < 1 ? "text-amber-300" : "")}
                  {margin !== null && row(l(`Margin needed (1:${a.leverage})`, `الهامش المطلوب (1:${a.leverage})`), money(margin), margin > balance ? "text-rose-300" : "")}
                </dl>
                <div className="space-y-2">
                  {mode === "risk" && ownStop === null && warn(l("No stop can keep this size within your limit: use a smaller size.", "ما في وقف بيخلي هالحجم ضمن حدّك: صغّر الحجم."))}
                  {target === "" && <p className="text-sm text-mute">{t(l("Add a take profit to see the possible profit.", "حط جني الأرباح لتشوف الربح المتوقع."))}</p>}
                  {ratio !== null && ratio < 1 && warn(l("You risk more than you could make.", "عم تخاطر بأكتر من اللي ممكن تربحه."))}
                  {margin !== null && margin > balance && warn(l("The margin is more than your balance: the broker would refuse the trade.", "الهامش أكبر من رصيدك: الوسيط رح يرفض الصفقة."), "text-rose-300")}
                </div>
              </>
            )}
          </div>
          <p className="mt-5 border-t border-ink-line pt-4 text-xs leading-relaxed text-mute">
            {t(l(
              `${spec.contract > 0 ? `Worked out on 1 lot = ${spec.contract.toLocaleString("en-US")}${spec.unit && spec.unit !== "index" ? ` ${spec.unit}` : ""}. ` : ""}Contract sizes differ between brokers: check yours. In a fast market or a price gap the stop can fill at a worse price, and the loss can be bigger than shown.`,
              `${spec.contract > 0 ? `محسوبة على أساس 1 لوت = ${spec.contract.toLocaleString("en-US")}${spec.unit && spec.unit !== "index" ? ` ${spec.unit}` : ""}. ` : ""}مواصفات العقود بتختلف بين الوسطاء: تأكد من اللي عندك. ولما السوق يكون سريع أو يصير فجوة بالسعر، ممكن الوقف يتنفذ بسعر أسوأ وتكون الخسارة أكبر من هالرقم.`,
            ))}
          </p>
        </div>
        <div className="lg:col-span-2"><Risk /></div>
      </section>
    </>
  );
}
