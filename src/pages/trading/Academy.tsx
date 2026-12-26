import { ArrowRight, BookOpen, CandlestickChart, Check, CheckCircle2, Clock, GraduationCap, Lightbulb, MoveHorizontal, Pause, Play, RotateCcw, Search, ShieldCheck, Target, TriangleAlert, Wallet } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Select } from "../../components/Select";
import { PageHero } from "../../components/ui";
import { LESSONS, UNITS, type Lesson, type Workshop } from "../../content/academy";
import { l, useI18n, type L } from "../../lib/i18n";
import { Risk } from "./bits";

// The Academy: 24 short lessons in 5 units, each with a quiz and a hands-on simulator. Progress stays on this
// device only (no account needed).

export const ACADEMY_INSTAGRAM = "algoquant_academy";
/** The Instagram glyph (the icon set has no brand logos). */
export const InstagramIcon = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r="0.8" fill="currentColor" />
  </svg>
);
const STORE = "aq_academy";
const UNIT_ICON = [BookOpen, Wallet, MoveHorizontal, CandlestickChart, ShieldCheck];
const WORKSHOP: Record<Workshop, L> = {
  margin: l("Leverage and margin", "الرافعة والهامش"),
  orders: l("Order simulator", "محاكي الأوامر"),
  pips: l("Pip calculator", "حاسبة النقاط"),
  candles: l("Inside a candle", "تشريح الشمعة"),
};

const fmt = (v: number, d = 0) => new Intl.NumberFormat("en-US", { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
const usd = (v: number) => `$${fmt(v, 2)}`;
/** Search that ignores Arabic diacritics and the different forms of alef and ya. */
const norm = (v: string) => v.toLowerCase().replace(/[\u064B-\u065F\u0670]/g, "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي");
const reducedMotion = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function loadDone(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) || "null");
    // keep only ids that still exist, whatever was saved
    if (Array.isArray(v?.done)) return v.done.filter((x: unknown) => typeof x === "string" && LESSONS.some((ls) => ls.id === x));
  } catch {
    /* storage blocked or broken */
  }
  return [];
}
function saveDone(done: string[]) {
  try {
    localStorage.setItem(STORE, JSON.stringify({ done }));
  } catch {
    /* progress just isn't kept */
  }
}

const box = "rounded-[14px] border border-ink-line bg-ink-2";
const input = "mt-1 w-full rounded-xl border border-ink-line bg-ink px-3 py-2.5 text-base outline-none focus:border-aq";
const pill = (on: boolean) => `min-h-[40px] rounded-lg border px-3 text-sm font-bold transition ${on ? "border-aq bg-aq/15 text-white" : "border-ink-line text-mute hover:text-white"}`;

function Num({ label, value, onChange, step = 1, min = 0, max = 1e7, suffix }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="text-sm text-[#c4d4ea]">{label}</label>
      <div className="relative">
        <input id={id} type="number" dir="ltr" inputMode="decimal" value={value} step={step} min={min} max={max} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n))); }} className={`${input} ${suffix ? "pe-14" : ""}`} />
        {suffix && <span className="pointer-events-none absolute end-3 top-1/2 mt-0.5 -translate-y-1/2 text-xs text-mute">{suffix}</span>}
      </div>
    </div>
  );
}
function Note({ icon: Icon, title, children, warn }: { icon: typeof Lightbulb; title?: string; children: React.ReactNode; warn?: boolean }) {
  return (
    <div className={`mt-4 flex gap-3 rounded-xl border p-3 text-sm leading-relaxed ${warn ? "border-amber-400/30 bg-amber-400/5 text-amber-100" : "border-aq/30 bg-aq/5 text-[#c4d4ea]"}`}>
      <Icon size={18} className={`mt-0.5 shrink-0 ${warn ? "text-amber-300" : "text-aq-light"}`} />
      <p>{title && <b className="block text-white">{title}</b>}{children}</p>
    </div>
  );
}

function MarginLab() {
  const { t } = useI18n();
  const [notional, setNotional] = useState(10000);
  const [leverage, setLeverage] = useState(30);
  const [equity, setEquity] = useState(1000);
  const margin = notional / leverage;
  const free = equity - margin;
  const level = margin > 0 ? (equity / margin) * 100 : null;
  const used = equity > 0 ? Math.min(100, (margin / equity) * 100) : margin > 0 ? 100 : 0;
  const id = useId();
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-3">
        <Num label={t(l("Trade value (exposure)", "قيمة الصفقة (التعرّض)"))} value={notional} onChange={setNotional} step={1000} suffix="USD" />
        <Num label={t(l("Equity (after open profit or loss)", "حقوق الحساب (بعد الربح أو الخسارة العائمة)"))} value={equity} onChange={setEquity} step={100} suffix="USD" />
        <div>
          <label htmlFor={id} className="text-sm text-[#c4d4ea]">{t(l("Leverage", "الرافعة"))} <b dir="ltr" className="text-white">1:{leverage}</b></label>
          <input id={id} type="range" min={1} max={200} value={leverage} onChange={(e) => setLeverage(Number(e.target.value))} className="mt-2 w-full accent-[#0da8e8]" />
          <div className="mt-2 flex flex-wrap gap-1.5">{[1, 10, 30, 100].map((v) => <button key={v} type="button" dir="ltr" aria-pressed={leverage === v} onClick={() => setLeverage(v)} className={pill(leverage === v)}>1:{v}</button>)}</div>
        </div>
        <p className="text-xs leading-relaxed text-mute">{t(l("Everything in USD. The leverage here is an example, not a broker's offer.", "كل القيم بالدولار. الرافعة هون مثال، مو عرض من وسيط."))}</p>
      </div>
      <div aria-live="polite">
        <p className="text-xs text-mute">{t(l("Margin needed · simple model", "الهامش المطلوب · نموذج مبسّط"))}</p>
        <p dir="ltr" className="num mt-1 text-3xl font-bold text-aq-light rtl:text-right">{usd(margin)}</p>
        <p dir="ltr" className="num mt-1 text-xs text-mute rtl:text-right">{fmt(notional)} ÷ {leverage} = {fmt(margin, 2)} USD</p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-emerald-400/40" role="img" aria-label={t(l(`Margin uses ${fmt(used)}% of equity`, `الهامش بياخد ${fmt(used)}% من الحقوق`))}>
          <div className="h-full rounded-full bg-aq transition-[width] duration-300" style={{ width: `${used}%` }} />
        </div>
        <p className="mt-2 flex gap-4 text-xs text-mute"><span><i className="me-1 inline-block h-2 w-2 rounded-full bg-aq" />{t(l("Held as margin", "هامش محجوز"))}</span><span><i className="me-1 inline-block h-2 w-2 rounded-full bg-emerald-400" />{t(l("Equity left", "حقوق متبقية"))}</span></p>
        <dl className="mt-4 grid grid-cols-2 gap-3">
          <div className={`${box} p-3`}><dt className="text-xs text-mute">{t(l("Free margin", "الهامش الحر"))}</dt><dd dir="ltr" className={`num mt-1 font-bold rtl:text-right ${free < 0 ? "text-rose-300" : "text-emerald-300"}`}>{usd(free)}</dd></div>
          <div className={`${box} p-3`}><dt className="text-xs text-mute">{t(l("Margin level", "مستوى الهامش"))}</dt><dd dir="ltr" className="num mt-1 font-bold rtl:text-right">{level === null ? "—" : `${fmt(level, 1)}%`}</dd></div>
        </dl>
        {free < 0 && <Note icon={TriangleAlert} warn>{t(l("The margin is more than your equity: a broker may refuse this, or act under your account terms.", "الهامش أكبر من الحقوق: الوسيط ممكن يرفضها، أو يتصرف حسب شروط الحساب."))}</Note>}
        <Note icon={ShieldCheck} title={t(l("Margin ≠ the most you can lose", "الهامش ≠ أقصى خسارة"))}>{t(l("Leverage doesn't set your risk: your size and your stop do. Margin call and stop-out levels differ between brokers and accounts.", "الرافعة ما بتحدد مخاطرتك: الحجم والوقف هنن اللي بيحددوها. مستويات التنبيه والإغلاق بتختلف حسب الوسيط والحساب."))}</Note>
      </div>
    </div>
  );
}

type Order = "buy-limit" | "sell-limit" | "buy-stop" | "sell-stop";
const ORDERS: { id: Order; name: string; what: L; above: boolean }[] = [
  { id: "buy-limit", name: "Buy Limit", what: l("Buy after a drop", "شراء بعد هبوط"), above: false },
  { id: "sell-limit", name: "Sell Limit", what: l("Sell after a rise", "بيع بعد صعود"), above: true },
  { id: "buy-stop", name: "Buy Stop", what: l("Buy after a rise", "شراء بعد صعود"), above: true },
  { id: "sell-stop", name: "Sell Stop", what: l("Sell after a drop", "بيع بعد هبوط"), above: false },
];
function OrdersLab({ lessonId }: { lessonId: string }) {
  const { t } = useI18n();
  const fromLesson = ORDERS.find((o) => o.id === lessonId)?.id;
  const [type, setType] = useState<Order>(fromLesson ?? "buy-limit");
  const [progress, setProgress] = useState(0);
  const [running, setRunning] = useState(false);
  const sliderId = useId();
  useEffect(() => {
    if (fromLesson) (setType(fromLesson), setProgress(0), setRunning(false));
  }, [fromLesson]);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setProgress((v) => (v >= 100 ? (setRunning(false), 100) : Math.min(100, v + 2))), 80);
    return () => window.clearInterval(timer);
  }, [running]);
  const o = ORDERS.find((x) => x.id === type)!;
  const trigger = o.above ? 1.102 : 1.098;
  const dir = o.above ? 1 : -1;
  const priceAt = (x: number) => 1.1 + dir * 0.004 * x + Math.sin(x * Math.PI * 8) * 0.00008 * Math.sin(x * Math.PI);
  const price = priceAt(progress / 100);
  const crossed = o.above ? price >= trigger : price <= trigger;
  const y = (p: number) => 24 + ((1.104 - p) / 0.008) * 172;
  const pts = Array.from({ length: Math.floor(progress / 2) + 1 }, (_, i) => `${46 + i * 0.02 * 470},${y(priceAt(i * 0.02))}`);
  pts.push(`${46 + (progress / 100) * 470},${y(price)}`);
  const pick = (v: Order) => (setType(v), setProgress(0), setRunning(false));
  const play = () => {
    if (reducedMotion()) return (setProgress(100), setRunning(false));
    if (running) return setRunning(false);
    if (progress >= 100) setProgress(0);
    setRunning(true);
  };
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ORDERS.map((x) => (
          <button key={x.id} type="button" aria-pressed={type === x.id} onClick={() => pick(x.id)} className={`rounded-xl border p-2.5 text-start transition ${type === x.id ? "border-aq bg-aq/15" : "border-ink-line hover:border-white/30"}`}>
            <b dir="ltr" className="block text-sm">{x.name}</b>
            <span className="text-xs text-mute">{t(x.what)}</span>
          </button>
        ))}
      </div>
      <div className={`${box} mt-3 p-3`} dir="ltr">
        <div className="flex justify-between text-xs text-mute"><span>EUR/USD · {t(l("example path", "مسار افتراضي"))}</span><b className="num text-white">{price.toFixed(4)}</b></div>
        <svg viewBox="0 0 590 230" className="mt-1 w-full" role="img" aria-label={t(l(`Simulation: ${o.name} at ${trigger.toFixed(4)}, starting from 1.1000`, `محاكاة: ${o.name} عند ${trigger.toFixed(4)}، البداية 1.1000`))}>
          {[24, 67, 110, 153, 196].map((v, i) => (
            <g key={v}>
              <line x1="40" y1={v} x2="525" y2={v} stroke="rgba(255,255,255,.07)" />
              <text x="540" y={v + 4} fill="#7d8da5" fontSize="11">{(1.104 - i * 0.002).toFixed(4)}</text>
            </g>
          ))}
          <line x1="40" x2="525" y1={y(trigger)} y2={y(trigger)} stroke={crossed ? "#43d4aa" : "#f5b544"} strokeDasharray="6 5" strokeWidth="2" />
          <rect x="58" y={y(trigger) - 12} width="136" height="24" rx="5" fill="#173347" />
          <text x="126" y={y(trigger) + 4} textAnchor="middle" fill="#e6f1ff" fontSize="12" fontWeight="700">{o.name} · {trigger.toFixed(4)}</text>
          <circle cx="46" cy={y(1.1)} r="4" fill="#94a5bb" />
          <polyline points={pts.join(" ")} fill="none" stroke="#11a8e8" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={46 + (progress / 100) * 470} cy={y(price)} r="6" fill={crossed ? "#43d4aa" : "#11a8e8"} />
        </svg>
      </div>
      <p role="status" className={`mt-3 flex items-start gap-2 text-sm ${crossed ? "text-emerald-300" : "text-[#c4d4ea]"}`}>
        {crossed ? <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> : <Target size={18} className="mt-0.5 shrink-0" />}
        {crossed
          ? t(type.includes("limit") ? l("The price reached the limit on the chart. A real fill isn't guaranteed.", "السعر وصل الحد عالرسم. التنفيذ الحقيقي مو مضمون.") : l("The trigger was crossed. The real fill price can differ.", "انعبر شرط التفعيل. سعر التنفيذ الحقيقي ممكن يختلف."))
          : t(l(`The order waits for the price to ${o.above ? "rise" : "fall"} to ${trigger.toFixed(4)}.`, `الأمر ناطر السعر ${o.above ? "يطلع" : "ينزل"} لـ ${trigger.toFixed(4)}.`))}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={play} className="btn-ghost px-4">{running ? <Pause size={16} /> : <Play size={16} />} {running ? t(l("Pause", "وقّف")) : t(l("Play the move", "شغّل الحركة"))}</button>
        <button type="button" onClick={() => (setProgress(0), setRunning(false))} aria-label={t(l("Back to the start", "رجّع للبداية"))} className="grid h-11 w-11 place-items-center rounded-xl border border-ink-line text-mute hover:text-white"><RotateCcw size={17} /></button>
        <label htmlFor={sliderId} className="flex min-w-[200px] flex-1 items-center gap-2 text-xs text-mute">{t(l("Move the price yourself", "حرّك السعر بإيدك"))}
          <input id={sliderId} type="range" min={0} max={100} value={progress} onChange={(e) => (setProgress(Number(e.target.value)), setRunning(false))} className="flex-1 accent-[#0da8e8]" />
        </label>
      </div>
      <Note icon={TriangleAlert} warn>{t(l("One price for simplicity, not a real fill: buys usually fill at the Ask and sells at the Bid. Limit orders may not fill; stop orders and stop losses can slip. No real trade happens here.", "سعر واحد للتبسيط، مو تنفيذ حقيقي: الشراء عادةً على Ask والبيع على Bid. أوامر Limit ممكن ما تتنفذ، وأوامر Stop ووقف الخسارة ممكن ينزلقوا. ما في صفقة حقيقية هون."))}</Note>
    </div>
  );
}

function PipsLab() {
  const { t } = useI18n();
  const [pair, setPair] = useState<"EUR/USD" | "USD/JPY">("EUR/USD");
  const [start, setStart] = useState(1.1);
  const [end, setEnd] = useState(1.1025);
  const pip = pair === "EUR/USD" ? 0.0001 : 0.01;
  const d = pair === "EUR/USD" ? 4 : 2;
  const pips = (end - start) / pip;
  const change = (p: typeof pair) => (setPair(p), setStart(p === "EUR/USD" ? 1.1 : 150), setEnd(p === "EUR/USD" ? 1.1025 : 150.25));
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-3">
        <div className="flex gap-1.5">{(["EUR/USD", "USD/JPY"] as const).map((p) => <button key={p} type="button" dir="ltr" aria-pressed={pair === p} onClick={() => change(p)} className={pill(pair === p)}>{p}</button>)}</div>
        <Num label={t(l("Start price", "سعر البداية"))} value={start} onChange={setStart} step={pip} min={0.0001} max={10000} />
        <Num label={t(l("End price", "سعر النهاية"))} value={end} onChange={setEnd} step={pip} min={0.0001} max={10000} />
        <p className="text-xs text-mute">{t(l(`The usual pip for ${pair} is ${pip}. Example prices, not live ones.`, `حجم النقطة المعتاد لـ ${pair} هو ${pip}. أرقام تعليمية، مو أسعار حيّة.`))}</p>
      </div>
      <div>
        <p className="text-xs text-mute">{t(l("Change from start to end", "التغيّر من البداية للنهاية"))}</p>
        <p dir="ltr" className={`num mt-1 text-3xl font-bold rtl:text-right ${pips < 0 ? "text-rose-300" : "text-emerald-300"}`}>{pips > 0 ? "+" : ""}{fmt(pips, 1)} <small className="text-base">pips</small></p>
        <p dir="ltr" className="num mt-2 text-xs text-mute rtl:text-right">({end.toFixed(d)} − {start.toFixed(d)}) ÷ {pip}</p>
        <Note icon={Lightbulb} title={t(l("Pips aren't dollars", "النقاط مو دولارات"))}>{t(l("The money depends on the size of the trade, its direction, the account currency and the costs.", "المبلغ بيعتمد على حجم الصفقة واتجاهها وعملة الحساب والتكاليف."))}</Note>
      </div>
    </div>
  );
}

function CandleLab() {
  const { t } = useI18n();
  const [up, setUp] = useState(true);
  const [body, setBody] = useState(20);
  const id = useId();
  const open = 1.1;
  const close = open + (up ? 1 : -1) * body * 0.0001;
  const high = Math.max(open, close) + 0.001;
  const low = Math.min(open, close) - 0.001;
  const y = (p: number) => 22 + ((1.104 - p) / 0.008) * 216;
  const color = up ? "#43d4aa" : "#fa8091";
  const top = Math.min(y(open), y(close));
  const bottom = Math.max(y(open), y(close));
  const openY = up ? Math.max(y(open), y(close) + 22) : Math.min(y(open), y(close) - 22);
  const label = { fill: "#c4d4ea", fontSize: 12, fontWeight: 600 } as const;
  const guide = { stroke: "rgba(255,255,255,.25)", strokeDasharray: "3 4" } as const;
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-3">
        <div className="flex gap-1.5">
          <button type="button" aria-pressed={up} onClick={() => setUp(true)} className={pill(up)}>{t(l("Up candle", "صاعدة"))}</button>
          <button type="button" aria-pressed={!up} onClick={() => setUp(false)} className={pill(!up)}>{t(l("Down candle", "هابطة"))}</button>
        </div>
        <div>
          <label htmlFor={id} className="text-sm text-[#c4d4ea]">{t(l("Body size", "حجم الجسم"))} <b className="text-white">{t(l(`${body} pips`, `${body} نقطة`))}</b></label>
          <input id={id} type="range" min={1} max={30} value={body} onChange={(e) => setBody(Number(e.target.value))} className="mt-2 w-full accent-[#0da8e8]" />
        </div>
        <ul className="space-y-1.5 text-xs text-mute">
          <li><i className="me-2 inline-block h-2.5 w-2.5 rounded-sm" style={{ background: color }} />{t(l("Body: from open to close", "الجسم: من الافتتاح للإغلاق"))}</li>
          <li><i className="me-2 inline-block h-2.5 w-0.5 bg-white/60" />{t(l("Wicks: out to the high and the low", "الظلال: لعند الأعلى والأدنى"))}</li>
        </ul>
        <p className="text-xs leading-relaxed text-mute">{t(l("One example bar. Each wick stays 10 pips long; this isn't market data.", "شمعة افتراضية وحدة. كل ظل بيضل 10 نقاط؛ هي مو بيانات سوق."))}</p>
      </div>
      <div dir="ltr">
        <svg viewBox="0 0 440 265" className="w-full" role="img" aria-label={`${up ? "Up" : "Down"} candle: open ${open.toFixed(4)}, close ${close.toFixed(4)}, high ${high.toFixed(4)}, low ${low.toFixed(4)}`}>
          {[38, 84, 130, 176, 222].map((v) => <line key={v} x1="25" x2="415" y1={v} y2={v} stroke="rgba(255,255,255,.07)" />)}
          <line x1="224" x2="224" y1={y(high)} y2={y(low)} stroke={color} strokeWidth="3" />
          <rect x="196" y={top} width="56" height={Math.max(3, bottom - top)} rx="4" fill={color} className="transition-all duration-300" />
          <line x1="224" x2="312" y1={y(high)} y2={y(high)} {...guide} /><text x="320" y={y(high) + 4} {...label}>HIGH {high.toFixed(4)}</text>
          <line x1="224" x2="312" y1={y(low)} y2={y(low)} {...guide} /><text x="320" y={y(low) + 4} {...label}>LOW {low.toFixed(4)}</text>
          <polyline points={`196,${y(open)} 117,${y(open)} 95,${openY}`} fill="none" {...guide} /><text x="15" y={openY + 4} {...label}>OPEN {open.toFixed(4)}</text>
          <line x1="95" x2="196" y1={y(close)} y2={y(close)} {...guide} /><text x="15" y={y(close) + 4} {...label}>CLOSE {close.toFixed(4)}</text>
        </svg>
        <p dir="auto" className="mt-2 text-center text-xs text-mute">{t(l(`Range ${fmt((high - low) / 0.0001)} pips · body ${body} pips`, `المدى ${fmt((high - low) / 0.0001)} نقطة · الجسم ${body} نقطة`))}</p>
      </div>
    </div>
  );
}

function Quiz({ lesson }: { lesson: Lesson }) {
  const { t } = useI18n();
  const [pick, setPick] = useState<number | null>(null);
  const id = useId();
  useEffect(() => setPick(null), [lesson.id]);
  const right = pick === lesson.quiz.answer;
  return (
    <div className={`${box} p-5`}>
      <p className="kicker mb-2">{t(l("Check yourself", "اختبر فهمك"))}</p>
      <h4 id={id} className="font-bold">{t(lesson.quiz.question)}</h4>
      <div role="group" aria-labelledby={id} className="mt-3 grid gap-2">
        {lesson.quiz.options.map((o, i) => {
          const correct = pick !== null && i === lesson.quiz.answer;
          const wrong = pick === i && !right;
          return (
            <button key={i} type="button" aria-pressed={pick === i} onClick={() => setPick(i)} className={`flex min-h-[48px] items-center gap-3 rounded-xl border px-3 text-start text-sm transition ${correct ? "border-emerald-400/60 bg-emerald-400/10" : wrong ? "border-rose-400/60 bg-rose-400/10" : "border-ink-line hover:border-white/30"}`}>
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-white/5 text-xs font-bold">{correct ? <Check size={15} className="text-emerald-300" /> : t(l(["A", "B", "C"][i], ["أ", "ب", "ج"][i]))}</span>
              {t(o)}
            </button>
          );
        })}
      </div>
      {pick !== null && (
        <p role="status" className={`mt-3 text-sm leading-relaxed ${right ? "text-emerald-200" : "text-[#c4d4ea]"}`}>
          <b>{right ? t(l("Right.", "صح.")) : t(l("Not quite.", "مو تماماً."))}</b> {t(lesson.quiz.explanation)}
        </p>
      )}
    </div>
  );
}

/** Lessons that have a live page on this site to try the idea on. */
const TRY: Record<string, { to: string; label: L }> = {
  regimes: { to: "/regimes", label: l("See each market's state now", "شوف حالة كل سوق هلق") },
  "moving-average": { to: "/indicators", label: l("See which averages worked", "شوف أي متوسطات نجحت") },
  rsi: { to: "/indicators", label: l("See which RSI settings worked", "شوف أي إعدادات RSI نجحت") },
  backtesting: { to: "/indicators", label: l("See our yearly test", "شوف اختبارنا السنوي") },
  bias: { to: "/opportunities#board", label: l("See the five checks at work", "شوف الفحوصات الخمسة عم تشتغل") },
  "position-risk": { to: "/opportunities", label: l("Size a real opportunity", "احسب حجم فرصة حقيقية") },
  "sl-tp": { to: "/opportunities", label: l("See stops and targets on today's opportunities", "شوف الوقف والهدف بفرص اليوم") },
};

export default function AcademyPage() {
  const { t } = useI18n();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [done, setDone] = useState<string[]>(loadDone);
  const [q, setQ] = useState("");
  const [unit, setUnit] = useState("all");
  const asked = new URLSearchParams(search).get("lesson");
  const lesson = LESSONS.find((x) => x.id === asked) ?? LESSONS.find((x) => !done.includes(x.id)) ?? LESSONS[0];
  const index = LESSONS.indexOf(lesson);
  const go = (id: string) => {
    navigate({ search: `?lesson=${id}` }, { replace: false });
    document.getElementById("lesson")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
  };
  const toggle = () => {
    const next = done.includes(lesson.id) ? done.filter((x) => x !== lesson.id) : [...done, lesson.id];
    setDone(next);
    saveDone(next);
  };
  const list = useMemo(() => {
    const n = norm(q.trim());
    return LESSONS.filter((x) => (unit === "all" || x.module === unit) && (!n || norm([x.title.ar, x.title.en, x.subtitle.ar, x.subtitle.en, ...x.tags].join(" ")).includes(n)));
  }, [q, unit]);
  const pctDone = Math.round((done.length / LESSONS.length) * 100);
  const u = UNITS.find((x) => x.id === lesson.module)!;
  const tryIt = TRY[lesson.id];
  return (
    <>
      <PageHero
        kicker={l("AlgoQuant Academy", "أكاديمية AlgoQuant")}
        title={l("Understand the market before you risk money", "افهم السوق، قبل ما تخاطر")}
        lead={l(
          "Clear basics of currencies, margin and orders. 24 short lessons, each with a quick quiz and a hands-on simulator. Free, no account needed.",
          "أساس واضح بالعملات والهامش والأوامر. 24 درس قصير، كل واحد مع سؤال سريع ومحاكاة بتجرّبها بإيدك. ببلاش، وبدون حساب.",
        )}
      >
        <a href={`https://www.instagram.com/${ACADEMY_INSTAGRAM}`} target="_blank" rel="noopener noreferrer" className="btn-ghost"><InstagramIcon /> @{ACADEMY_INSTAGRAM}</a>
      </PageHero>

      <section className="wrap">
        <div className={`${box} flex flex-wrap items-center gap-4 p-5`}>
          <GraduationCap size={26} className="text-aq-light" />
          <div className="min-w-[200px] flex-1">
            <p className="font-bold">{t(l(`${done.length} of ${LESSONS.length} lessons done`, `خلّصت ${done.length} من ${LESSONS.length} درس`))}</p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-aq transition-[width] duration-500" style={{ width: `${pctDone}%` }} /></div>
          </div>
          <span dir="ltr" className="num text-2xl font-bold text-aq-light">{pctDone}%</span>
        </div>
        <p className="mt-2 text-xs text-mute">{t(l("Progress is saved on this device only.", "التقدّم محفوظ على هالجهاز بس."))}</p>

        <div data-tour="aca-units" className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
          {UNITS.map((x, i) => {
            const Icon = UNIT_ICON[i];
            const ls = LESSONS.filter((y) => y.module === x.id);
            const n = ls.filter((y) => done.includes(y.id)).length;
            const on = lesson.module === x.id;
            return (
              <button key={x.id} type="button" onClick={() => go(ls.find((y) => !done.includes(y.id))?.id ?? ls[0].id)} className={`card card-hover p-4 text-start ${on ? "border-aq" : ""}`}>
                <div className="flex items-center justify-between text-mute"><span dir="ltr" className="num text-xs">{x.number}</span><Icon size={18} className={on ? "text-aq-light" : ""} /></div>
                <p className="mt-3 font-bold leading-snug">{t(x.title)}</p>
                <p className="mt-1 text-xs text-mute">{t(l(`${ls.length} lessons · ${n} done`, `${ls.length} دروس · ${n} مخلّص`))}</p>
                <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-aq" style={{ width: `${(n / ls.length) * 100}%` }} /></div>
              </button>
            );
          })}
        </div>
      </section>

      <section id="lesson" className="wrap mt-10 grid scroll-mt-24 items-start gap-6 lg:grid-cols-[1fr_320px]">
        <article className="min-w-0 space-y-5">
          <div className={`${box} p-5 sm:p-7`}>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-mute">
              <span>{u.number} / {t(u.title)}</span>
              <span className="inline-flex items-center gap-1"><Clock size={13} /> {t(l(`${lesson.minutes} min`, `${lesson.minutes} دقائق`))}</span>
              <span>{t(l(`Lesson ${index + 1} of ${LESSONS.length}`, `درس ${index + 1} من ${LESSONS.length}`))}</span>
            </p>
            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">{t(lesson.title)}</h2>
            <p className="mt-1 text-[#c4d4ea]">{t(lesson.subtitle)}</p>
            <div className="mt-6 space-y-5 leading-relaxed">
              <div><p className="kicker mb-1">{t(l("The idea", "الفكرة ببساطة"))}</p><p className="text-[#dbe6f5]">{t(lesson.definition)}</p></div>
              <div><p className="kicker mb-1">{t(l("Example", "مثال"))}</p><p className="text-[#dbe6f5]">{t(lesson.example)}</p></div>
              <Note icon={TriangleAlert} warn title={t(l("Watch out", "انتبه"))}>{t(lesson.warning)}</Note>
              <Note icon={Lightbulb} title={t(l("Remember", "الخلاصة"))}>{t(lesson.takeaway)}</Note>
            </div>
          </div>

          <div data-tour="aca-try" className={`${box} p-5 sm:p-7`}>
            <p className="kicker mb-4">{t(l("Try it", "جرّب بإيدك"))} · {t(WORKSHOP[lesson.workshop])}</p>
            {lesson.workshop === "margin" ? <MarginLab /> : lesson.workshop === "pips" ? <PipsLab /> : lesson.workshop === "candles" ? <CandleLab /> : <OrdersLab lessonId={lesson.id} />}
          </div>

          <Quiz lesson={lesson} />

          {tryIt && (
            <Link to={tryIt.to} className={`${box} card-hover flex items-center justify-between gap-3 p-4 text-sm font-semibold text-aq-light`}>
              {t(tryIt.label)} <ArrowRight size={16} className="shrink-0 rtl:rotate-180" />
            </Link>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={toggle} aria-pressed={done.includes(lesson.id)} className={done.includes(lesson.id) ? "btn-ghost" : "btn-primary"}>
              <CheckCircle2 size={16} /> {done.includes(lesson.id) ? t(l("Done · undo", "مخلّص · تراجع")) : t(l("Mark as done", "خلّصت الدرس"))}
            </button>
            <div className="ms-auto flex gap-2">
              <button type="button" disabled={index === 0} onClick={() => go(LESSONS[index - 1].id)} className="btn-ghost px-3 disabled:opacity-40"><ArrowRight size={16} className="rotate-180 rtl:rotate-0" /> {t(l("Previous", "السابق"))}</button>
              <button type="button" disabled={index === LESSONS.length - 1} onClick={() => go(LESSONS[index + 1].id)} className="btn-ghost px-3 disabled:opacity-40">{t(l("Next", "التالي"))} <ArrowRight size={16} className="rtl:rotate-180" /></button>
            </div>
          </div>
        </article>

        <aside data-tour="aca-lessons" className={`${box} p-4 lg:sticky lg:top-24`}>
          <p className="mb-3 font-bold">{t(l("All lessons", "كل الدروس"))}</p>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-mute" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t(l("Search a lesson or idea…", "دوّر على درس أو فكرة…"))} aria-label={t(l("Search lessons", "دوّر بالدروس"))} className="w-full rounded-xl border border-ink-line bg-ink py-2.5 pe-3 ps-9 text-base outline-none focus:border-aq sm:text-sm" />
          </div>
          <Select
            value={unit}
            onChange={setUnit}
            aria-label={t(l("Unit", "الوحدة"))}
            className="mt-2 min-h-[44px] w-full rounded-xl border border-ink-line bg-ink px-3 text-sm outline-none focus:border-aq"
            options={[{ value: "all", label: t(l("All units", "كل الوحدات")) }, ...UNITS.map((x) => ({ value: x.id as string, label: `${x.number} · ${t(x.title)}` }))]}
          />
          <ul className="mt-3 max-h-[60vh] space-y-1 overflow-y-auto pe-1">
            {list.map((x) => {
              const on = x.id === lesson.id;
              return (
                <li key={x.id}>
                  <button type="button" onClick={() => go(x.id)} aria-current={on ? "true" : undefined} className={`flex min-h-[44px] w-full items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm transition ${on ? "bg-aq/15 text-white" : "text-[#c4d4ea] hover:bg-white/5"}`}>
                    {done.includes(x.id) ? <CheckCircle2 size={16} className="shrink-0 text-emerald-300" /> : <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full border border-white/25" />}
                    <span className="min-w-0 flex-1">{t(x.title)}</span>
                  </button>
                </li>
              );
            })}
            {!list.length && <li className="px-2 py-3 text-sm text-mute">{t(l("Nothing matches.", "ما في شي مطابق."))}</li>}
          </ul>
        </aside>
      </section>

      <section className="wrap mt-10">
        <p className="text-xs leading-relaxed text-mute">
          {t(l(
            "Learning, not investment advice. The numbers in the lessons are examples, not live prices. Leverage multiplies losses as well as gains. Some details are for CFDs and differ between brokers and products. Introductory reference: OANDA, “What is leveraged FX trading”.",
            "تعلّم، مو توصية استثمارية. الأرقام بالدروس أمثلة، مو أسعار حيّة. الرافعة بتضاعف الخسارة متل الربح. بعض التفاصيل خاصة بعقود الفروقات وبتختلف بين الوسطاء والمنتجات. المرجع التمهيدي: OANDA، «What is leveraged FX trading».",
          ))}
        </p>
        <Risk />
      </section>
    </>
  );
}
