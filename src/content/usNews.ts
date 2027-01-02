import { l, type L } from "../lib/i18n";

// The US news that moves the markets, in plain words. Events come from MetaTrader's calendar (server/uscalendar.mjs) under
// its own English names; each is matched to one of these, and events of one kind at one time share a card.
// What we say about a market is that it may move, never which way.

export type UsEvent = { id: string; t: number; impact: 2 | 3; actual: string; forecast: string; previous: string; name: string };
export type NewsKind = "rate" | "press" | "minutes" | "speech" | "cpi" | "pce" | "ppi" | "jobs" | "gdp" | "retail" | "ism";

const MAJORS = ["XAUUSD", "EURUSD", "US500"];
export const NEWS: Record<NewsKind, { name: L; why: L; /** moves the market whatever MetaTrader's own mark says */ high: boolean; markets: string[] }> = {
  rate: { name: l("US interest rate decision", "قرار الفائدة الأمريكية"), high: true, markets: [...MAJORS, "BTCUSD"], why: l("The interest rate sets the price of the dollar, so everything priced in dollars can move hard.", "الفائدة هي سعر الدولار، فكل شي مسعّر بالدولار ممكن يتحرك بقوة.") },
  press: { name: l("The Fed's press conference", "مؤتمر رئيس الفيدرالي"), high: true, markets: MAJORS, why: l("The Fed explains its decision and hints at the next one. Prices often turn more than once.", "الفيدرالي بيشرح قراره وبيلمّح للجاي. الأسعار كتير بتغيّر اتجاهها أكتر من مرة.") },
  minutes: { name: l("The Fed's meeting minutes", "محضر اجتماع الفيدرالي"), high: true, markets: MAJORS, why: l("The details of the last meeting: who wanted what on interest rates.", "تفاصيل آخر اجتماع: مين كان بده شو بموضوع الفائدة.") },
  speech: { name: l("Fed speech", "تصريح من الفيدرالي"), high: false, markets: ["XAUUSD", "EURUSD"], why: l("Only matters when something new is said about interest rates.", "بيأثر بس إذا انحكى شي جديد عن الفائدة.") },
  cpi: { name: l("Inflation (CPI)", "التضخم (CPI)"), high: true, markets: MAJORS, why: l("How fast prices rise for people. The Fed looks at it before it changes interest rates.", "قديش عم تغلى الأسعار عالناس. الفيدرالي بيطلّع عليه قبل ما يغيّر الفائدة.") },
  pce: { name: l("Inflation (PCE)", "التضخم (PCE)"), high: true, markets: MAJORS, why: l("The inflation number the Fed itself follows most.", "رقم التضخم اللي الفيدرالي نفسه بيعتمد عليه أكتر شي.") },
  ppi: { name: l("Producer prices (PPI)", "أسعار المنتجين (PPI)"), high: false, markets: MAJORS, why: l("What companies pay. It can show inflation before it reaches people.", "قديش عم تدفع الشركات. ممكن يبيّن التضخم قبل ما يوصل للناس.") },
  jobs: { name: l("Jobs report (NFP)", "تقرير الوظائف (NFP)"), high: true, markets: [...MAJORS, "USDJPY"], why: l("The biggest news of the month for many traders: new jobs, unemployment and wages together.", "أهم خبر بالشهر عند كتير متداولين: الوظائف الجديدة والبطالة والأجور سوا.") },
  gdp: { name: l("Economic growth (GDP)", "نمو الاقتصاد (GDP)"), high: true, markets: ["EURUSD", "US500", "USOIL"], why: l("How much the US economy grew or shrank.", "قديش كبر أو صغر الاقتصاد الأمريكي.") },
  retail: { name: l("Retail sales", "مبيعات التجزئة"), high: false, markets: ["EURUSD", "US500", "XAUUSD"], why: l("How much people are spending, and spending is most of the US economy.", "قديش الناس عم تصرف، والصرف هو أغلب الاقتصاد الأمريكي.") },
  ism: { name: l("Business activity (ISM)", "نشاط الشركات (ISM)"), high: false, markets: ["EURUSD", "US500", "XAUUSD"], why: l("A survey of company managers. Above 50 the sector is growing, below 50 it is shrinking.", "استطلاع لمدراء الشركات. فوق 50 القطاع عم يكبر، وتحت 50 عم يصغر.") },
};

/** MetaTrader's name -> the kind, and what this exact figure is when a card has several. Anything else isn't shown. */
const RULES: [RegExp, NewsKind, L?][] = [
  [/^Fed Interest Rate Decision/i, "rate", l("The rate", "الفائدة")],
  [/^(FOMC Statement|FOMC Economic Projections|Fed Monetary Policy Statement)/i, "rate"],
  [/^(FOMC|Fed) Press Conference/i, "press"],
  [/^FOMC (Meeting )?Minutes/i, "minutes"],
  [/^(Fed|FOMC)\b.*(Speech|Testimony|Testifies|Speaks|Report)/i, "speech"],
  [/^Core CPI/i, "cpi", l("Without food and energy", "بدون الأكل والطاقة")],
  [/^CPI/i, "cpi", l("All prices", "كل الأسعار")],
  [/^Core PCE/i, "pce", l("Without food and energy", "بدون الأكل والطاقة")],
  [/^PCE/i, "pce", l("All prices", "كل الأسعار")],
  [/^Core PPI/i, "ppi", l("Without food and energy", "بدون الأكل والطاقة")],
  [/^PPI/i, "ppi", l("All prices", "كل الأسعار")],
  [/^Nonfarm Payrolls/i, "jobs", l("New jobs", "الوظائف الجديدة")],
  [/^Unemployment Rate/i, "jobs", l("Unemployment", "معدل البطالة")],
  [/^Average Hourly Earnings/i, "jobs", l("Wages", "الأجور")],
  [/^GDP (Price|Sales|Deflator)/i, "gdp", l("Prices", "الأسعار")],
  [/^(Real )?GDP/i, "gdp", l("Growth", "النمو")],
  [/^Core Retail Sales/i, "retail", l("Without cars", "بدون السيارات")],
  [/^Retail Sales/i, "retail", l("All sales", "كل المبيعات")],
  [/^ISM .*(Non-Manufacturing|Services) (PMI|Index)/i, "ism", l("Services", "الخدمات")],
  [/^ISM Manufacturing PMI/i, "ism", l("Factories", "المصانع")],
];
const SPAN: Record<string, L> = { m: l("in a month", "بشهر"), q: l("in a quarter", "بربع سنة"), y: l("in a year", "بسنة") };

export type Figure = UsEvent & { label: L | null; span: L | null };
export type NewsCard = { key: string; t: number; kind: NewsKind; high: boolean; figures: Figure[]; /** who speaks, as MetaTrader writes it */ who: string | null };

/** The cards, in order of time. Six figures of one report are one piece of news, not six. */
export function newsCards(events: UsEvent[]): NewsCard[] {
  const cards = new Map<string, NewsCard>();
  for (const e of events) {
    const rule = RULES.find(([re]) => re.test(e.name));
    if (!rule) continue;
    const [, kind, label = null] = rule;
    const speech = kind === "speech";
    const key = `${kind}-${e.t}${speech ? `-${e.id}` : ""}`;
    // the Chair's words weigh like a report; a governor's rarely do
    const high = NEWS[kind].high || e.impact === 3 || (speech && /\bChair(man|woman)?\b/i.test(e.name) && !/Vice/i.test(e.name));
    if (!cards.has(key)) cards.set(key, { key, t: e.t, kind, high, figures: [], who: speech ? e.name.replace(/^(Fed|FOMC)\s+|\s+(Speech|Testimony|Testifies|Speaks)$/gi, "") : null });
    const card = cards.get(key)!;
    card.high ||= high;
    if (label || e.actual || e.forecast || e.previous) card.figures.push({ ...e, label, span: SPAN[e.name.match(/\b([mqy])\/[mqy]\b/i)?.[1].toLowerCase() ?? ""] ?? null });
  }
  return [...cards.values()].sort((a, b) => a.t - b.t || Number(b.high) - Number(a.high));
}
