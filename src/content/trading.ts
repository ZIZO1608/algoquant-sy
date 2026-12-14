import { BarChart3, Bot, FlaskConical, GraduationCap, LineChart, ShieldCheck, UserPlus, Wallet, type LucideIcon } from "lucide-react";
import { l, type L } from "../lib/i18n";

// Text shared by the trading pages and the HTML that search engines and AI crawlers read (src/seo).

export const journey: { to: string; icon: LucideIcon; title: L; desc: L }[] = [
  { to: "/markets", icon: LineChart, title: l("Watch the markets", "تابع الأسواق"), desc: l("Live charts, heatmaps and the calendar of big events.", "شارتات مباشرة، خريطة حرارية، ومواعيد الأحداث الكبيرة.") },
  { to: "/indicators", icon: FlaskConical, title: l("Check the indicators", "شوف المؤشرات"), desc: l("The best tested setting of each indicator for your market.", "أفضل إعداد مدروس لكل مؤشر على السوق تبعك.") },
  { to: "/bots", icon: Bot, title: l("Pick a bot", "اختار بوت"), desc: l("MetaTrader bots for MT4 and MT5, ready to install.", "بوتات MetaTrader لـ MT4 و MT5، جاهزة للتركيب.") },
  { to: "/orbex", icon: UserPlus, title: l("Open your Orbex account", "افتح حسابك على Orbex"), desc: l("Register, verify and fund through our partner link.", "سجّل، وثّق، وموّل عن طريق رابط الشراكة.") },
  { to: "/risk", icon: ShieldCheck, title: l("Trade with care", "تداول بوعي"), desc: l("Know the risks and only trade what you can afford to lose.", "اعرف المخاطر وتداول بس بالمال اللي بتتحمّل خسارته.") },
];

export const partnerPoints: { icon: LucideIcon; v: L; d: L }[] = [
  { icon: ShieldCheck, v: l("Multi-regulated", "مرخّصة من عدة جهات"), d: l("A transparent trading environment since 2011.", "بيئة تداول شفافة من 2011.") },
  { icon: BarChart3, v: l("300+ markets", "+300 سوق"), d: l("Forex, indices, stocks, metals, energies and crypto CFDs.", "عملات، مؤشرات، أسهم، معادن، طاقة وكريبتو.") },
  { icon: GraduationCap, v: l("Education & research", "تعليم وأبحاث"), d: l("Learning resources and market research for traders.", "مصادر تعليمية وأبحاث سوق للمتداولين.") },
];

export const orbexSteps: { icon: LucideIcon; title: L; desc: L }[] = [
  { icon: UserPlus, title: l("Register", "سجّل"), desc: l("Press the button below and fill in your details on Orbex.", "اضغط الزر تحت وعبّي معلوماتك على Orbex.") },
  { icon: ShieldCheck, title: l("Verify", "وثّق حسابك"), desc: l("Upload your ID and proof of address as Orbex asks.", "ارفع هويتك وإثبات السكن متل ما بتطلب Orbex.") },
  { icon: Wallet, title: l("Fund", "موّل"), desc: l("Deposit using one of the payment methods Orbex offers.", "اعمل إيداع بإحدى طرق الدفع اللي بتقدّمها Orbex.") },
  { icon: BarChart3, title: l("Trade", "تداول"), desc: l("Log in to MT4 / MT5 and add bots from the Bot Vault.", "ادخل على MT4 / MT5 وضيف بوتات من Bot Vault.") },
];

export const faq: { q: L; a: L }[] = [
  { q: l("Do the bots guarantee profit?", "البوتات بتضمن ربح؟"), a: l("No bot or strategy can guarantee profit. Past results do not predict future results. Always test on a demo account first.", "ما في بوت أو استراتيجية بتضمن الربح. النتائج السابقة ما بتتنبأ بالمستقبل. جرّب دايماً على حساب تجريبي أول.") },
  {
    q: l("How are the indicator settings tested?", "كيف بتنفحص إعدادات المؤشرات؟"),
    a: l(
      "Every day we run each common setting of each indicator on real price history: buy on its buy signal, sell on its sell signal, hold until the opposite signal, with a typical spread on every trade. You see how many trades won and lost over the last week, month, 3 months, 6 months and year. It is a statistical study of the past, not a promise or a trade recommendation.",
      "كل يوم منشغّل كل إعداد معروف لكل مؤشر على تاريخ أسعار حقيقي: شراء على إشارة الشراء، بيع على إشارة البيع، والصفقة مفتوحة لحد الإشارة المعاكسة، مع سبريد واقعي على كل صفقة. بتشوف كم صفقة ربحت وكم خسرت بآخر أسبوع وشهر و3 و6 شهور وسنة. هي دراسة إحصائية للماضي، مو وعد ولا توصية.",
    ),
  },
  { q: l("Which platforms do the bots run on?", "على أي منصّات بتشتغل البوتات؟"), a: l("MQL4 bots run on MetaTrader 4 and MQL5 bots run on MetaTrader 5.", "بوتات MQL4 بتشتغل على MetaTrader 4 وبوتات MQL5 على MetaTrader 5.") },
  { q: l("Who holds my money?", "مين بيمسك مصاري؟"), a: l("Your funds are held by Orbex in your own trading account. AlgoQuant never holds client money.", "أموالك عند Orbex بحساب التداول تبعك. AlgoQuant ما بتمسك أموال العملاء أبداً.") },
  { q: l("Is AlgoQuant giving financial advice?", "AlgoQuant بتعطي نصيحة مالية؟"), a: l("No. We provide tools, technology and education. Every trading decision is yours.", "لا. منقدّم أدوات وتكنولوجيا وتعليم. كل قرار تداول هو قرارك.") },
];

/** Market groups for the Bot Vault filter, matched against each bot's Market field (e.g. XAUUSD, BTCUSD, EURUSD, US30). */
export const MARKET_GROUPS: { id: string; label: L; match: RegExp }[] = [
  { id: "gold", label: l("Gold", "الذهب"), match: /XAU|GOLD|ذهب/i },
  { id: "crypto", label: l("Crypto", "كريبتو"), match: /BTC|\bETH|CRYPTO|بيتكوين|كريبتو/i },
  { id: "indices", label: l("Indices", "مؤشرات"), match: /US30|US100|US500|NAS|SPX|S&P|DAX|GER|DOW|INDEX|مؤشر/i },
  { id: "forex", label: l("Forex", "عملات"), match: /(EUR|GBP|USD|JPY|CHF|AUD|CAD|NZD){2}|FOREX|FX|عملات/i },
];
export const marketGroup = (market: string) => MARKET_GROUPS.find((g) => g.match.test(market || ""))?.id ?? "other";

export const riskLine = l(
  "Trading CFDs involves a high risk of losing money. Only trade with money you can afford to lose.",
  "تداول عقود الفروقات فيه مخاطرة عالية بخسارة المال. تداول بس بالمال اللي بتقدر تتحمّل خسارته.",
);
