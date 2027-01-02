import { ArrowDown, ArrowUp, Check, CircleAlert, FlaskConical, Pencil, Sparkles, TriangleAlert, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FORMULA, INDICATORS, isFast, TF_LABEL, type IndicatorId, type LabTf, type Tf } from "../../content/indicators";
import { l, useI18n, type L } from "../../lib/i18n";
import { track } from "../../lib/track";
import { fmtPx, fmtWhen, marketName, pct, SignalAlert, tone } from "./bits";

// "Find the best numbers" (server/optimizer.mjs): tries the settings of one indicator on the market's real history, then
// shows how the winner did on the last 30%, which it never saw. The visitor can also test numbers of their own.

type Exit = "signal" | "days" | "sltp" | "scalp";
type Vol = "any" | "calm" | "normal" | "high";
type Side = "both" | "buy" | "sell";
type Sum = { n: number; wins: number; net: number; pf: number | null; dd: number; avg: number };
type Best = {
  p: number[]; x: number[]; train: Sum; test: Sum; verdict: "held" | "weak" | "failed" | "few";
  byVol: Record<Exclude<Vol, "any">, Sum>; curve: [number, number][]; last: { side: 1 | -1; t: number; /** null: it opened a trade whose levels are locked */ p: number | null; age: number } | null;
};
export type Result = { tf: Tf; exit: Exit; /** the market's volatility now */ vol: Vol | null; src: string; p?: number[]; from: number; split: number; to: number; bars: number; atr: number; price: number; minTest: number; tried?: number; best: Record<Side, Best | null> };

const EXITS: [Exit, L, L][] = [
  ["scalp", l("Within an hour", "خلال ساعة"), l("Stop at 1.5 × ATR, target at 3 × ATR, and out after an hour: the scalping rule", "وقف عند 1.5 × ATR، هدف عند 3 × ATR، وخروج بعد ساعة: قاعدة السكالبينغ")],
  ["signal", l("Opposite signal", "الإشارة المعاكسة"), l("Stay in until the indicator turns", "ضل بالصفقة لحد ما المؤشر يقلب")],
  ["days", l("After some days", "بعد كم يوم"), l("Close after a fixed time", "سكّر بعد مدة محددة")],
  ["sltp", l("Stop loss / take profit", "وقف خسارة / جني ربح"), l("Close at a level, sized to how much the market moves", "سكّر عند مستوى، حسب حركة السوق")],
];
const VOLS: [Vol, L][] = [
  ["any", l("Any", "الكل")],
  ["calm", l("Calm", "هادي")],
  ["normal", l("Normal", "عادي")],
  ["high", l("High", "عالي")],
];
const volName = (v: string | null): L => VOLS.find(([id]) => id === v)?.[1] ?? l("unknown", "مو معروف");
export const VERDICT: Record<Best["verdict"], { t: L; c: string; icon: typeof Check }> = {
  held: { t: l("Held up: it also made money on prices it had never seen.", "صمدت: ربحت كمان على أسعار ما شافتها من قبل."), c: "border-emerald-400/40 bg-emerald-400/10 text-emerald-200", icon: Check },
  weak: { t: l("Weak: a small gain on unseen prices. That can be luck.", "ضعيفة: ربح صغير على أسعار ما شافتها. ممكن يكون حظ."), c: "border-amber-300/40 bg-amber-300/10 text-amber-200", icon: TriangleAlert },
  failed: { t: l("Didn't hold: it lost on unseen prices. Better not to trade it.", "ما صمدت: خسرت على أسعار ما شافتها. الأحسن ما تتداول عليها."), c: "border-rose-400/40 bg-rose-400/10 text-rose-200", icon: X },
  few: { t: l("Too few trades on unseen prices to judge.", "الصفقات على الأسعار الجديدة قليلة لنحكم."), c: "border-ink-line bg-white/5 text-[#c4d4ea]", icon: CircleAlert },
};
export const ERRORS: Record<string, L> = {
  slow_down: l("That was a lot of tests. Wait a minute and try again.", "جرّبت كتير ورا بعض. استنى دقيقة وارجع جرّب."),
  busy: l("Many people are testing right now. Try again in a few seconds.", "في ناس كتير عم يجرّبوا هلق. ارجع بعد كم ثانية."),
  no_prices: l("We can't get this market's prices right now. Try again shortly.", "ما قدرنا نجيب أسعار هالسوق هلق. جرّب بعد شوي."),
};

function Pick<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, L][]; onChange: (v: T) => void }) {
  const { t } = useI18n();
  return (
    <div>
      <p className="mb-1.5 text-xs font-medium text-mute">{label}</p>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
        {options.map(([id, name]) => (
          <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className={`min-h-[40px] rounded-lg border px-3 text-sm font-semibold transition-colors ${value === id ? "border-aq bg-aq/15 text-white" : "border-ink-line text-mute hover:text-white"}`}>
            {t(name)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Running total of the trades; the shaded part is the 30% the search never saw. */
function Curve({ best, split }: { best: Best; split: number }) {
  const { t } = useI18n();
  const c = best.curve;
  if (c.length < 3) return null;
  const W = 600, H = 120;
  const t0 = c[0][0], span = c[c.length - 1][0] - t0 || 1;
  const v = c.map((x) => x[1]);
  const min = Math.min(0, ...v), max = Math.max(0, ...v), range = max - min || 1;
  const x = (ms: number) => Math.min(W, Math.max(0, ((ms - t0) / span) * W));
  const y = (n: number) => 6 + ((max - n) / range) * (H - 12);
  return (
    <figure dir="ltr">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="h-28 w-full rounded-xl bg-ink/60" role="img" aria-label={t(l(`Running total of the trades, ending at ${pct(v[v.length - 1])}`, `مجموع الصفقات مع الوقت، وآخره ${pct(v[v.length - 1])}`))}>
        <rect x={x(split)} y="0" width={W - x(split)} height={H} fill="#089bfb" opacity=".12" />
        <line x1="0" x2={W} y1={y(0)} y2={y(0)} stroke="#72889e" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" opacity=".6" />
        <polyline fill="none" stroke="#4cb8ff" strokeWidth="2" vectorEffect="non-scaling-stroke" points={c.map((p) => `${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(" ")} />
      </svg>
      <figcaption className="mt-1.5 flex justify-between gap-3 text-xs text-mute"><span>{t(l("Picked here", "هون انختارت"))}</span><span className="text-aq-light">{t(l("Never seen before", "أسعار ما شافتها"))}</span></figcaption>
    </figure>
  );
}

const Row = ({ name, s, strong = false }: { name: string; s: Sum; strong?: boolean }) => (
  <tr className={`border-t border-ink-line/60 ${strong ? "bg-aq/10 font-semibold" : ""}`}>
    <th scope="row" className="px-3 py-2 text-start font-medium">{name}</th>
    <td dir="ltr" className={`num px-2 py-2 text-end font-bold ${s.n ? tone(s.net) : "text-mute"}`}>{s.n ? pct(s.net, 1) : "–"}</td>
    <td className="num px-2 py-2 text-end">{s.n}</td>
    <td className="num px-2 py-2 text-end">{s.n ? `${Math.round((s.wins / s.n) * 100)}%` : "–"}</td>
    <td className="num hidden px-3 py-2 text-end sm:table-cell">{s.n ? (s.pf == null ? "∞" : s.pf.toFixed(2)) : "–"}</td>
  </tr>
);

export function Answer({ r, side, symbol, ind, onEdit }: { r: Result; side: Side; symbol: string; ind: IndicatorId; /** without it the numbers can only be read */ onEdit?: (b: Best) => void }) {
  const { t, lang } = useI18n();
  const b = r.best[side];
  if (!b) return <p className="rounded-xl border border-ink-line p-4 text-sm text-mute">{t(l("No setting had enough trades here to be judged. Try another volatility or exit.", "ولا إعداد عمل صفقات كفاية لنحكم عليه. جرّب تذبذب تاني أو خروج تاني."))}</p>;
  const v = VERDICT[b.verdict];
  const vars = FORMULA[ind].vars;
  const box = "rounded-xl border border-ink-line bg-ink/60 px-3 py-2";
  const d = r.price < 10 ? 5 : 2;
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {vars.map((x, i) => (
          <div key={x.name.en} className={`${box} border-aq/40`}><dt className="text-xs text-mute">{t(x.name)}</dt><dd className="num text-2xl font-extrabold text-white" dir="ltr">{b.p[i]}</dd></div>
        ))}
        {r.exit === "days" && <div className={box}><dt className="text-xs text-mute">{t(l("Close after", "سكّر بعد"))}</dt><dd className="num text-2xl font-extrabold">{b.x[0]} <span className="text-sm font-medium text-mute">{t(l("days", "يوم"))}</span></dd></div>}
        {r.exit === "sltp" &&
          ([[l("Stop loss", "وقف الخسارة"), b.x[0], "text-rose-300"], [l("Take profit", "جني الربح"), b.x[1], "text-emerald-300"]] as [L, number, string][]).map(([k, m, c]) => (
            <div key={k.en} className={box}>
              <dt className="text-xs text-mute">{t(k)}</dt>
              <dd dir="ltr" className={`rtl:text-right ${c}`}><span className="num text-xl font-extrabold">{(m * r.atr).toFixed(d)}</span> <span className="text-xs text-mute">{m} × ATR</span></dd>
            </div>
          ))}
      </dl>
      <p className={`flex items-start gap-2 rounded-xl border px-3.5 py-3 text-sm font-semibold ${v.c}`}><v.icon size={17} className="mt-0.5 shrink-0" aria-hidden /> {t(v.t)}</p>

      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <table className="w-full overflow-hidden rounded-xl border border-ink-line text-sm">
            <thead><tr className="text-xs text-mute"><th className="px-3 py-2 text-start font-medium">{t(l("Prices", "الأسعار"))}</th><th className="px-2 py-2 text-end font-medium">{t(l("Net", "الصافي"))}</th><th className="px-2 py-2 text-end font-medium">{t(l("Trades", "صفقات"))}</th><th className="px-2 py-2 text-end font-medium">{t(l("Won", "ربحت"))}</th><th className="hidden px-3 py-2 text-end font-medium sm:table-cell">{t(l("Profit factor", "معامل الربح"))}</th></tr></thead>
            <tbody>
              <Row name={t(l("Unseen (last 30%)", "ما شافتها (آخر 30%)"))} s={b.test} strong />
              <Row name={t(r.p ? l("First 70%", "أول 70%") : l("Used to pick (70%)", "اللي انختارت منها (70%)"))} s={b.train} />
            </tbody>
            <tbody>
              <tr><th colSpan={5} className="border-t border-ink-line px-3 pb-1 pt-3 text-start text-xs font-medium text-mute">{t(l("By volatility, all prices", "حسب التذبذب، كل الأسعار"))}</th></tr>
              {(["calm", "normal", "high"] as const).filter((x) => b.byVol[x].n > 0).map((x) => <Row key={x} name={t(volName(x))} s={b.byVol[x]} />)}
            </tbody>
          </table>
        </div>
        <div className="space-y-3">
          <Curve best={b} split={r.split} />
          {b.last && (
            <p className="text-sm text-mute">
              {t(l("Last signal:", "آخر إشارة:"))} <b className={b.last.side === 1 ? "text-emerald-300" : "text-rose-300"}>{b.last.side === 1 ? t(l("BUY", "شراء")) : t(l("SELL", "بيع"))}</b> · {fmtWhen(new Date(b.last.t).toISOString(), lang)} · {b.last.p == null ? <span>{t(l("its price opens with the levels", "سعرها بيفتح مع المستويات"))}</span> : <bdi dir="ltr" className="num text-white">{fmtPx(b.last.p)}</bdi>}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {!isFast(r.tf) && <SignalAlert wide symbol={symbol} tf={r.tf} ind={ind} p={b.p} src={r.src} label={INDICATORS.find((i) => i.id === ind)!.label(b.p)} />}
        {onEdit && <button type="button" onClick={() => onEdit(b)} className="btn-ghost px-4 text-sm"><Pencil size={15} /> {t(l("Change these numbers", "غيّر هالأرقام"))}</button>}
      </div>
    </div>
  );
}

export function Optimizer({ symbol, tf: labTf, ind }: { symbol: string; tf: LabTf; ind: IndicatorId }) {
  const { t } = useI18n();
  // there is no search on 30 minutes: the 15-minute chart is the closest
  const tf: Tf = labTf === "M30" ? "M15" : labTf;
  const exits = EXITS.filter(([id]) => (isFast(tf) ? id !== "days" : id !== "scalp"));
  const vars = FORMULA[ind].vars;
  const [exit, setExit] = useState<Exit>(isFast(tf) ? "scalp" : "signal");
  const [vol, setVol] = useState<Vol>("any");
  const [src, setSrc] = useState("close");
  const [side, setSide] = useState<Side>("both");
  const [own, setOwn] = useState(false);
  const [p, setP] = useState(() => vars.map((v) => String(v.std)));
  const [x, setX] = useState<Record<Exit, string[]>>({ signal: [], days: ["5"], scalp: [], sltp: ["1.5", "3"] });
  const [r, setR] = useState<{ res: Result; asked: { exit: Exit; vol: Vol } } | null>(null);
  const [state, setState] = useState<"" | "busy" | L>("");
  const [took, setTook] = useState(0);
  const flight = useRef<AbortController | null>(null);
  // an answer belongs to its market and timeframe
  useEffect(() => {
    setR(null);
    setState("");
    setExit(isFast(tf) ? "scalp" : "signal");
    return () => flight.current?.abort();
  }, [symbol, tf]);

  const ask = async (numbers: boolean) => {
    flight.current?.abort();
    const ac = (flight.current = new AbortController());
    setState("busy");
    const q = new URLSearchParams({ tf, ind, exit, vol, src });
    if (numbers) {
      q.set("p", p.join(","));
      if (x[exit].length) q.set("x", x[exit].join(","));
    }
    const t0 = performance.now();
    try {
      const res = await fetch(`/api/optimize/${symbol}?${q}`, { signal: ac.signal });
      const j = await res.json().catch(() => ({}));
      if (ac.signal.aborted) return;
      if (!res.ok) {
        const lim = j.limits as number[][] | undefined;
        const text = lim?.map((m, i) => `${vars[i].name.en} ${m[0]}–${m[1]}`).join(", ");
        const ar = lim?.map((m, i) => `${vars[i].name.ar} ${m[0]}–${m[1]}`).join("، ");
        return setState(j.error === "numbers" ? l(`These numbers don't work. Allowed: ${text}. The fast one must be smaller than the slow one.`, `هالأرقام ما بتزبط. المسموح: ${ar}. والسريع لازم يكون أصغر من البطيء.`) : ERRORS[j.error] ?? ERRORS.no_prices);
      }
      setTook((performance.now() - t0) / 1000);
      setR({ res: j as Result, asked: { exit, vol } });
      setState("");
      track("trading", "optimize", "/indicators", { ind, symbol, tf, own: numbers });
    } catch {
      if (!ac.signal.aborted) setState(ERRORS.no_prices);
    }
  };
  const num = (v: string) => v.replace(",", ".").replace(/[^\d.]/g, "");
  const field = (key: string, name: L, value: string, set: (v: string) => void) => (
    <label key={key} className="block w-28"><span className="mb-1 block text-xs text-mute">{t(name)}</span><input className="input num" dir="ltr" inputMode="decimal" required value={value} onChange={(e) => set(num(e.target.value))} /></label>
  );
  const xs = exit === "days" ? [l("Days", "أيام")] : exit === "sltp" ? [l("Stop × ATR", "الوقف × ATR"), l("Target × ATR", "الهدف × ATR")] : [];
  const busy = state === "busy";
  const stale = r && (r.asked.exit !== exit || r.asked.vol !== vol || r.res.src !== src);

  return (
    <div className="space-y-5 border-t border-ink-line p-4 sm:p-5">
      <div className="rounded-xl border border-ink-line bg-ink/60 p-3.5">
        <p className="mb-1.5 text-xs font-medium text-mute">{t(l("The formula", "المعادلة"))}</p>
        {FORMULA[ind].lines.map((x) => <p key={x} dir="ltr" className="break-words font-mono text-[13px] leading-relaxed text-aq-soft sm:text-sm rtl:text-left">{x}</p>)}
        <p className="mt-2 text-xs text-mute">{t(l("Numbers to choose:", "الأرقام اللي بتنختار:"))} <span className="text-[#c4d4ea]">{vars.map((v) => t(v.name)).join(" · ")}</span></p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <Pick label={t(l("When does the trade close?", "إيمتى بتتسكّر الصفقة؟"))} value={exit} onChange={setExit} options={exits.map(([id, n]) => [id, n])} />
          <p className="mt-1.5 text-xs text-mute">{t(EXITS.find(([id]) => id === exit)![2])}</p>
        </div>
        <Pick label={t(l("Volatility: trade only when the market is", "حالة التذبذب: تداول بس لما السوق يكون"))} value={vol} onChange={setVol} options={VOLS} />
        <Pick label={t(l("Calculate from", "احسب من"))} value={src} onChange={setSrc} options={[["close", l("Closing price", "سعر الإغلاق")], ["average", l("Average price", "متوسط السعر")]]} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => void ask(false)} className="btn-primary px-5"><Sparkles size={17} /> {busy ? t(l("Testing on real prices…", "عم نختبر على أسعار حقيقية…")) : t(l("Find the best numbers", "لاقيلي أحسن أرقام"))}</button>
        <button type="button" aria-expanded={own} onClick={() => setOwn(!own)} className="btn-ghost px-4 text-sm"><Pencil size={15} /> {t(l("Use my own numbers", "حط أرقامي أنا"))}</button>
        {tf !== labTf && <span className="text-xs text-mute">{t(l(`This search uses the ${TF_LABEL[tf].en} chart.`, `هالبحث على فريم ${TF_LABEL[tf].ar}.`))}</span>}
      </div>

      {own && (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl border border-ink-line p-3.5"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            void ask(true);
          }}
        >
          {vars.map((v, i) => field(`p${i}`, v.name, p[i], (n) => setP(p.map((o, k) => (k === i ? n : o)))))}
          {xs.map((n, i) => field(`x${i}`, n, x[exit][i], (val) => setX({ ...x, [exit]: x[exit].map((o, k) => (k === i ? val : o)) })))}
          <button className="btn-primary h-11 px-4 text-sm" disabled={busy}><FlaskConical size={16} /> {t(l("Test them", "اختبرها"))}</button>
        </form>
      )}

      <div aria-live="polite">
        {busy && <div className="h-40 animate-pulse rounded-xl bg-white/5" />}
        {typeof state === "object" && <p role="alert" className="text-sm text-rose-300">{t(state)}</p>}
        {r && !busy && (
          <div className={`space-y-4 ${stale ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="tablist" aria-label={t(l("Side", "النوع"))} className="flex rounded-xl border border-ink-line bg-ink p-1">
                {([["both", l("Buy & sell", "شراء وبيع"), null], ["buy", l("Buy only", "شراء بس"), ArrowUp], ["sell", l("Sell only", "بيع بس"), ArrowDown]] as const).map(([id, name, Icon]) => (
                  <button key={id} type="button" role="tab" aria-selected={side === id} onClick={() => setSide(id)} className={`flex min-h-[40px] items-center gap-1 rounded-lg px-3 text-sm font-semibold ${side === id ? "bg-aq/20 text-white" : "text-mute hover:text-white"}`}>{Icon && <Icon size={14} />} {t(name)}</button>
                ))}
              </div>
              <p className="text-xs text-mute">
                {r.res.tried ? t(l(`${r.res.tried.toLocaleString("en-US")} settings tested in ${took.toFixed(1)} s`, `${r.res.tried.toLocaleString("en-US")} إعداد انختبر بـ ${took.toFixed(1)} ثانية`)) : t(l("Your numbers", "أرقامك"))} · {t(marketName(symbol))} · {t(TF_LABEL[r.res.tf])} · {t(l(`${r.res.bars.toLocaleString("en-US")} candles`, `${r.res.bars.toLocaleString("en-US")} شمعة`))}
              </p>
            </div>
            {stale && <p className="text-xs font-semibold text-amber-200">{t(l("You changed the choices: press the button again.", "غيّرت الخيارات: اضغط الزر مرة تانية."))}</p>}
            <Answer
              r={r.res}
              side={side}
              symbol={symbol}
              ind={ind}
              onEdit={(b) => {
                setP(b.p.map(String));
                if (b.x.length) setX({ ...x, [r.res.exit]: b.x.map(String) });
                setExit(r.res.exit);
                setOwn(true);
              }}
            />
            <p className="text-xs leading-relaxed text-mute">
              {t(l(`Volatility on this market now: ${volName(r.res.vol).en}. `, `تذبذب هالسوق هلق: ${volName(r.res.vol).ar}. `))}
              {vol !== "any" && t(l("The alert follows the indicator's signal, not the volatility choice. ", "التنبيه بيتبع إشارة المؤشر، مو خيار التذبذب. "))}
              {t(l("Every trade pays a typical spread. Past results are not a promise, and no numbers win every time.", "كل صفقة محسوب عليها سبريد واقعي. النتائج السابقة مو وعد، وما في أرقام بتربح دايماً."))}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
