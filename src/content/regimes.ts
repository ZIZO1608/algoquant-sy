import { l, type L } from "../lib/i18n";

// Words for the market regimes (server/regime.mjs decides them) and for the checks every signal must pass
// (gate() in server/signals.mjs).

export type RegimeId = "up" | "down" | "range" | "volatile" | "unclear";
export type Regime = { id: RegimeId; since: number; bars: number; adx: number | null; pdi: number | null; mdi: number | null; aboveEma: boolean; volRank: number; share: Partial<Record<RegimeId, number>> };

export const REGIME_IDS: RegimeId[] = ["up", "down", "range", "volatile", "unclear"];

export const REGIME: Record<RegimeId, { name: L; short: L; rule: L; tip: L; chip: string; bar: string }> = {
  up: {
    name: l("Steady rise", "صعود ثابت"),
    short: l("A clear trend up", "اتجاه واضح لفوق"),
    rule: l("ADX 25 or more, buyers stronger (+DI above -DI) and the price above its 50 average.", "ADX فوق 25، والشراء أقوى (+DI فوق -DI)، والسعر فوق متوسط 50."),
    tip: l("Trend-following tools (moving averages, MACD) usually do better here than tools that bet on a turn.", "أدوات تتبّع الاتجاه (المتوسطات وMACD) عادةً أحسن هون من الأدوات اللي بتراهن على انعكاس."),
    chip: "border-emerald-400/40 bg-emerald-400/10 text-emerald-300",
    bar: "bg-emerald-400",
  },
  down: {
    name: l("Steady fall", "هبوط ثابت"),
    short: l("A clear trend down", "اتجاه واضح لتحت"),
    rule: l("ADX 25 or more, sellers stronger (-DI above +DI) and the price below its 50 average.", "ADX فوق 25، والبيع أقوى (-DI فوق +DI)، والسعر تحت متوسط 50."),
    tip: l("Same as a rise, the other way: follow the trend, don't try to catch the bottom.", "متل الصعود بس بالعكس: امشي مع الاتجاه، لا تحاول تلقط القاع."),
    chip: "border-rose-400/40 bg-rose-400/10 text-rose-300",
    bar: "bg-rose-400",
  },
  range: {
    name: l("Sideways", "عرضي"),
    short: l("No trend, a quiet back and forth", "بلا اتجاه، طلوع ونزول هادي"),
    rule: l("ADX under 20 and movement not unusually large.", "ADX تحت 20، والحركة مو أكبر من العادة."),
    tip: l("Tools that buy low and sell high inside a range (RSI, Bollinger, Stochastic) tend to fit; trend signals often fail.", "الأدوات اللي بتشتري من تحت وبتبيع من فوق جوّا النطاق (RSI، بولينجر، ستوكاستيك) بتناسب أكتر، وإشارات الاتجاه غالباً بتفشل."),
    chip: "border-sky-400/40 bg-sky-400/10 text-sky-300",
    bar: "bg-sky-400",
  },
  volatile: {
    name: l("High volatility", "تقلّب عالي"),
    short: l("Moving much more than usual", "عم يتحرك أكتر من العادة بكتير"),
    rule: l("No clear trend, and the bar size is in the top 20% of the last 250 bars.", "بلا اتجاه واضح، وحجم الحركة من أعلى 20% بآخر 250 شمعة."),
    tip: l("False breakouts are common and stops get hit more. Smaller size, or waiting, is often the better choice.", "الاختراقات الكاذبة كتيرة والوقف بينضرب أكتر. حجم أصغر، أو الانتظار، غالباً أحسن."),
    chip: "border-amber-400/40 bg-amber-400/10 text-amber-300",
    bar: "bg-amber-400",
  },
  unclear: {
    name: l("Unclear", "غير واضح"),
    short: l("Between states", "بين حالتين"),
    rule: l("ADX between 20 and 25, or the signs disagree. Markets often pass through this on the way from one state to another.", "ADX بين 20 و25، أو الإشارات مو متفقة. السوق غالباً بيمرق فيها وهو عم ينتقل من حالة لحالة."),
    tip: l("Waiting is a decision too.", "الانتظار كمان قرار."),
    chip: "border-white/20 bg-white/5 text-[#c4d4ea]",
    bar: "bg-white/40",
  },
};

/** Why a market shows no buy or sell right now: a few words for the board. */
export const WHY_SHORT: Record<string, L> = {
  quiet: l("No new signal", "ما في إشارة جديدة"),
  closed: l("Market closed", "السوق مسكّر"),
  oos: l("Held back: didn't work twice", "انحجبت: ما ربحت مرتين"),
  regime: l("Held back: wrong regime", "انحجبت: ما بتناسب الحالة"),
  enough: l("Held back: too few trades", "انحجبت: صفقات قليلة"),
  scalp_none: l("No scalping setting passed", "ولا إعداد سكالبينغ نجح"),
  costs: l("Held back: the spread is too big", "انحجبت: السبريد كبير"),
  news: l("Held back: important news", "انحجبت: خبر مهم"),
  study: l("Test being redone", "عم نعيد الاختبار"),
  nothing: l("No tested setting", "ما في إعداد ناجح"),
  stale: l("Prices late", "الأسعار متأخرة"),
  unavailable: l("No prices", "ما في أسعار"),
};

/**
 * Orbex stops crypto at weekends and on holidays while the rest of the world keeps trading it, so "closed" alone looks wrong there.
 * `trade`: an open trade is shown, which shouldn't be entered now.
 */
export const closedNote = (symbol: string, trade = false): L => {
  const crypto = symbol === "BTCUSD" || symbol === "ETHUSD";
  const what = crypto
    ? l("Orbex has stopped crypto trading for now (weekend or holiday). The world price keeps moving, so the chart here ends at Orbex's last price.", "Orbex موقّف تداول الكريبتو هلق (عطلة). السعر العالمي لسا عم يتحرّك، فالشارت هون واقف عند آخر سعر من Orbex.")
    : l("The market is closed now (weekend or holiday).", "السوق مسكّر هلق (عطلة).");
  const then = trade ? l("Wait for it to open: the price can jump past these levels.", "استنى لحتى يفتح: السعر ممكن ينطّ فوق هالمستويات.") : l("Nothing opens until it trades again.", "ما بتنفتح فرص لحتى يرجع يشتغل.");
  return l(`${what.en} ${then.en}`, `${what.ar} ${then.ar}`);
};

/** The same, explained. */
export const WHY: Record<string, L> = {
  quiet: l("No tested indicator has just changed its signal. Nothing new to act on.", "ما في مؤشر مختبر غيّر إشارته هلق. ما في شي جديد."),
  closed: l("The market is closed now (weekend or holiday). Nothing opens until it trades again.", "السوق مسكّر هلق (عطلة). ما بتنفتح فرص لحتى يرجع يشتغل."),
  oos: l("A signal came, but its settings didn't also make money in the older 9 months. Held back.", "إجت إشارة، بس إعداداتها ما ربحت كمان بالـ 9 أشهر الأقدم. انحجبت."),
  regime: l("A signal came, but its settings lost money in this kind of market (the current regime). Held back.", "إجت إشارة، بس إعداداتها خسرت بهالنوع من السوق (الحالة الحالية). انحجبت."),
  enough: l("A signal came, but on too few past trades to judge. Held back.", "إجت إشارة، بس على عدد صفقات قليل ما بيكفي للحكم. انحجبت."),
  scalp_none: l(
    "On the last 2–3 months of this market, no indicator setting made money on trades of an hour at most once the spread was paid, both on the older prices and on the ones it had never seen. So we wait. The test runs again every day.",
    "بآخر شهرين تلاتة على هالسوق، ما في إعداد مؤشر ربح بصفقات مدتها ساعة بالكتير بعد دفع السبريد، بالأسعار الأقدم وبالأسعار اللي ما شافها سوا. لهيك منستنى. والاختبار بينعاد كل يوم.",
  ),
  costs: l("A signal came, but the spread is too big next to the move to the target. Held back.", "إجت إشارة، بس السبريد كبير قدام المسافة للهدف. انحجبت."),
  news: l("A signal came, but an important US release is less than half an hour away. The price can jump past the stop, so we hold it back.", "إجت إشارة، بس في خبر أمريكي مهم بأقل من نص ساعة. السعر ممكن ينطّ فوق الوقف، لهيك انحجبت."),
  study: l("The test is being redone. Signals wait until it's ready.", "عم نعيد الاختبار. الإشارات بتستنى لحتى يخلص."),
  nothing: l("No indicator setting passed the test on this market for this style. We show nothing rather than guess.", "ولا إعداد مؤشر نجح بالاختبار على هالسوق لهالنمط. منفضّل ما نعرض شي على إننا نخمّن."),
  stale: l("The latest prices are late. Levels are hidden until fresh data comes in.", "آخر الأسعار متأخرة. المستويات مخفية لحتى توصل بيانات جديدة."),
  unavailable: l("We couldn't get this market's prices. Levels are hidden.", "ما قدرنا نجيب أسعار هالسوق. المستويات مخفية."),
};

/** The five checks, in the order they are shown. */
export const CHECKS: { k: "fresh" | "enough" | "outOfSample" | "costs" | "suitable"; name: L; text: L }[] = [
  { k: "fresh", name: l("Fresh data", "بيانات حديثة"), text: l("The last price is from the last few hours, and the market is open.", "آخر سعر من آخر كم ساعة، والسوق مفتوح.") },
  { k: "enough", name: l("Enough trades", "صفقات كافية"), text: l("Each indicator setting behind it traded at least 12 times last year.", "كل إعداد مؤشر ورا الفرصة عمل 12 صفقة على الأقل بآخر سنة.") },
  { k: "outOfSample", name: l("Worked twice", "ربح مرتين"), text: l("It made money in the older 9 months and again in the last 3: not just a lucky stretch.", "ربح بالـ 9 أشهر الأقدم، ورجع ربح بآخر 3 أشهر: مو بس فترة حظ.") },
  { k: "costs", name: l("After costs", "بعد التكاليف"), text: l("Every past trade paid the market's typical spread.", "كل صفقة سابقة انحسب عليها السبريد المعتاد للسوق.") },
  { k: "suitable", name: l("Fits the regime", "بتناسب الحالة"), text: l("Its settings made money in the same kind of market as now.", "إعداداتها ربحت بنفس نوع السوق اللي نحن فيه هلق.") },
];
/** A scalp has the same five, measured its own way (server/scalp.mjs). */
const SCALP_TEXT: Partial<Record<(typeof CHECKS)[number]["k"], L>> = {
  fresh: l("The signal's candle closed minutes ago, and the market is open.", "شمعة الإشارة سكّرت من دقايق، والسوق مفتوح."),
  enough: l("Each setting behind it has at least 30 trades on the older prices and 12 on the newer ones.", "كل إعداد وراها عنده 30 صفقة على الأقل بالأسعار الأقدم، و12 بالأحدث."),
  outOfSample: l("It made money on the older 70% of the last 2–3 months and again on the last 30%, by more than luck usually gives.", "ربح بأول 70% من آخر شهرين تلاتة، ورجع ربح بآخر 30%، وأكتر من اللي بيجي بالحظ عادةً."),
  costs: l("The spread takes at most a third of the way to the target, and every past trade paid it.", "السبريد بياخد تلت المسافة للهدف بالكتير، وكل صفقة سابقة انحسب عليها."),
};
export const checksOf = (scalp?: boolean) => (scalp ? CHECKS.map((c) => ({ ...c, text: SCALP_TEXT[c.k] ?? c.text })) : CHECKS);
