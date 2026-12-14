import { l, type L } from "../lib/i18n";

// Labels for the indicator study (server/indicators.mjs runs it). The settings themselves come from the server,
// in the same order as its SETTINGS, so only their wording lives here.

export type Instrument = { id: string; name: L; group: L };

const METALS = l("Metals", "معادن");
const FOREX = l("Forex", "عملات");
const ENERGY = l("Energy", "طاقة");
const INDICES = l("Indices", "مؤشرات");
const CRYPTO = l("Crypto", "كريبتو");

export const INSTRUMENTS: Instrument[] = [
  { id: "XAUUSD", name: l("Gold", "الذهب"), group: METALS },
  { id: "XAGUSD", name: l("Silver", "الفضة"), group: METALS },
  { id: "EURUSD", name: l("EUR/USD", "يورو/دولار"), group: FOREX },
  { id: "GBPUSD", name: l("GBP/USD", "باوند/دولار"), group: FOREX },
  { id: "USDJPY", name: l("USD/JPY", "دولار/ين"), group: FOREX },
  { id: "USOIL", name: l("Oil (WTI)", "النفط (WTI)"), group: ENERGY },
  { id: "US500", name: l("S&P 500", "S&P 500"), group: INDICES },
  { id: "NAS100", name: l("Nasdaq 100", "ناسداك 100"), group: INDICES },
  { id: "US30", name: l("Dow Jones 30", "داو جونز 30"), group: INDICES },
  { id: "BTCUSD", name: l("Bitcoin", "بيتكوين"), group: CRYPTO },
  { id: "ETHUSD", name: l("Ethereum", "إيثيريوم"), group: CRYPTO },
];

export type IndicatorId = "sma" | "ema" | "cross" | "macd" | "rsi" | "bb" | "stoch" | "fib";

export const INDICATORS: { id: IndicatorId; name: L; rule: L; label: (p: number[]) => string }[] = [
  {
    id: "sma",
    name: l("Moving Average (SMA)", "الموفينج أفريج (SMA)"),
    rule: l("Buy when the price closes above the average, sell when it closes below.", "شراء لما السعر يسكّر فوق الأفريج، بيع لما يسكّر تحته."),
    label: (p) => `SMA ${p[0]}`,
  },
  {
    id: "ema",
    name: l("Exponential MA (EMA)", "الموفينج الأسّي (EMA)"),
    rule: l("Buy when the price closes above the EMA, sell when it closes below.", "شراء لما السعر يسكّر فوق الـEMA، بيع لما يسكّر تحته."),
    label: (p) => `EMA ${p[0]}`,
  },
  {
    id: "cross",
    name: l("MA crossover", "تقاطع الموفينجات"),
    rule: l("Buy when the fast EMA crosses above the slow one, sell when it crosses below.", "شراء لما الـEMA السريع يقطع البطيء لفوق، بيع لما يقطعه لتحت."),
    label: (p) => `EMA ${p[0]} / ${p[1]}`,
  },
  {
    id: "macd",
    name: l("MACD", "الماكدي (MACD)"),
    rule: l("Buy when the MACD line crosses above its signal line, sell when it crosses below.", "شراء لما خط الماكدي يقطع خط الإشارة لفوق، بيع لما يقطعه لتحت."),
    label: (p) => `MACD ${p[0]}, ${p[1]}, ${p[2]}`,
  },
  {
    id: "rsi",
    name: l("RSI", "مؤشر القوة النسبية (RSI)"),
    rule: l("Buy when RSI climbs back out of oversold, sell when it falls back out of overbought.", "شراء لما الـRSI يطلع من منطقة التشبّع البيعي، بيع لما ينزل من منطقة التشبّع الشرائي."),
    label: (p) => `RSI ${p[0]} · ${p[1]}/${p[2]}`,
  },
  {
    id: "bb",
    name: l("Bollinger Bands", "البولينجر باند"),
    rule: l("Buy when the price closes back inside after breaking the lower band, sell after the upper band.", "شراء لما السعر يرجع يسكّر جوّا بعد ما كسر الحد السفلي، بيع بعد الحد العلوي."),
    label: (p) => `BB ${p[0]} · ${p[1]}σ`,
  },
  {
    id: "stoch",
    name: l("Stochastic", "الستوكاستيك"),
    rule: l("Buy when %K crosses above %D in oversold, sell when it crosses below in overbought.", "شراء لما %K يقطع %D لفوق بمنطقة التشبّع البيعي، بيع لما يقطعه لتحت بمنطقة التشبّع الشرائي."),
    label: (p) => `Stoch ${p[0]}, ${p[1]}, ${p[2]} · ${p[3]}/${p[4]}`,
  },
  {
    id: "fib",
    name: l("Fibonacci retracement", "فيبوناتشي (الارتداد)"),
    rule: l(
      "Takes the swing of the last N bars. After a move up, buy a bounce off the level; after a move down, sell a rejection at it.",
      "بياخد آخر موجة بآخر N شمعة. بعد صعود: شراء لما السعر يرتد من المستوى؛ بعد هبوط: بيع لما يرفضه.",
    ),
    label: (p) => `Fib ${(p[1] * 100).toFixed(1)}% · ${p[0]} bars`,
  },
];

export const TFS = ["H1", "H4", "D1"] as const;
export type Tf = (typeof TFS)[number];
export const TF_LABEL: Record<Tf, L> = { H1: l("1 hour", "ساعة"), H4: l("4 hours", "4 ساعات"), D1: l("Daily", "يومي") };

export const PERIODS = ["1W", "1M", "3M", "6M", "1Y"] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABEL: Record<Period, L> = {
  "1W": l("Week", "أسبوع"),
  "1M": l("Month", "شهر"),
  "3M": l("3 months", "3 شهور"),
  "6M": l("6 months", "6 شهور"),
  "1Y": l("Year", "سنة"),
};
/** A setting needs at least this many trades in the period to be called the best: fewer is luck, not a result. */
export const MIN_TRADES: Record<Period, number> = { "1W": 3, "1M": 5, "3M": 8, "6M": 10, "1Y": 12 };

export const studyNote = l(
  "Each setting is tested as a strategy: buy on the indicator's buy signal, sell on its sell signal, and hold until the opposite signal. Trades open and close at the next candle's open and pay a typical spread. Results are recalculated every day on real price history (Yahoo Finance; gold, silver and oil use futures prices). Past results are not a promise.",
  "كل إعداد بينفحص كاستراتيجية: شراء على إشارة الشراء، بيع على إشارة البيع، والصفقة بتضل مفتوحة لحد الإشارة المعاكسة. الدخول والخروج على افتتاح الشمعة اللي بعدها مع سبريد واقعي. النتائج بتنحسب من جديد كل يوم على بيانات أسعار حقيقية (Yahoo Finance؛ الذهب والفضة والنفط بأسعار العقود الآجلة). النتائج السابقة مو وعد.",
);
