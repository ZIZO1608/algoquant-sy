// Tours for the public sites. Text only: edit freely, keep each `text` to one or two short sentences.
// Arabic follows the site's own Levantine wording («اطلب عرض سعر»، «شوف»).
// Targets are the data-tour="…" attributes in the components. Nothing here clicks Save, Send or anything that changes data.
import { detectSite } from "../lib/site";
import type { TourDefinition } from "./site-tour";

const onAi = () => detectSite() === "ai";
const onTrading = () => detectSite() === "trading";
const menu = '[data-tour="menu-button"]'; // phone menu: opened only when the target is inside it

export const publicTours: TourDefinition[] = [
  /* ---------------- AI site ---------------- */
  {
    id: "ai-intro",
    when: onAi,
    path: "/",
    title: { en: "Quick look at AlgoQuant", ar: "جولة سريعة على AlgoQuant" },
    description: { en: "What we build, and how to get a price", ar: "شو منبني، وكيف بتاخد سعر" },
    steps: [
      {
        title: { en: "AI, systems and websites for your business", ar: "ذكاء اصطناعي وأنظمة ومواقع لشغلك" },
        text: {
          en: "We build agents that answer your customers, systems that run your work, and websites that sell. One minute.",
          ar: "منبني وكلاء بيردّوا على زباينك، أنظمة بتدير شغلك، ومواقع بتبيع. دقيقة وحدة.",
        },
      },
      {
        target: '[data-tour="ai-demo"]',
        title: { en: "Talk to a real agent", ar: "جرّب وكيل حقيقي" },
        text: {
          en: "Pick a restaurant, clinic, shop or hotel and write anything. It replies the way it would reply to your customers.",
          ar: "اختار مطعم أو عيادة أو متجر أو فندق واكتب أي شي. بيردّ عليك متل ما رح يردّ على زباينك.",
        },
      },
      {
        target: '[data-tour="ai-services"]',
        title: { en: "Four things we build", ar: "أربع شغلات منبنيها" },
        text: {
          en: "AI agents, business systems, websites and automations. Each card opens its page, with a quote button on every service.",
          ar: "وكلاء ذكاء اصطناعي، أنظمة أعمال، مواقع، وأتمتة. كل بطاقة بتفتح صفحتها، وعلى كل خدمة زر لطلب السعر.",
        },
      },
      {
        target: '[data-tour="ai-process"]',
        title: { en: "How a project runs", ar: "كيف بيمشي المشروع" },
        text: {
          en: "Five clear steps from the first call to launch, so you always know what comes next.",
          ar: "خمس خطوات واضحة من أول اتصال للإطلاق، لتعرف دايماً شو الخطوة الجاية.",
        },
      },
      {
        target: '[data-tour="algo-chat"]',
        optional: true, // shows after the cookie choice
        title: { en: "Ask Algo anything", ar: "اسأل Algo أي شي" },
        text: {
          en: "Our assistant in the corner knows every service. Ask it which agent fits your business.",
          ar: "مساعدنا بالزاوية بيعرف كل الخدمات. اسأله أي وكيل بيناسب شغلك.",
        },
      },
      {
        target: '[data-tour="site-cta"]',
        reveal: menu,
        title: { en: "Get a price", ar: "اطلب عرض سعر" },
        text: {
          en: "A few quick questions about your business. We reply within 24 to 48 hours with a plan and a price.",
          ar: "كم سؤال سريع عن شغلك، ومنردّ خلال 24 لـ 48 ساعة بخطة وسعر.",
        },
      },
    ],
  },
  {
    id: "ai-quote",
    when: onAi,
    title: { en: "Find a service and get a price", ar: "لاقي الخدمة واطلب سعر" },
    description: { en: "From a service page to the quote form", ar: "من صفحة الخدمة لطلب عرض السعر" },
    steps: [
      {
        path: "/agents",
        target: '[data-tour="ai-service-card"]',
        title: { en: "Every service has a card", ar: "لكل خدمة بطاقة" },
        text: {
          en: "Read what it does, see the price when one is listed, then press Get a quote. Systems, Websites and Automations work the same way.",
          ar: "اقرا شو بتعمل، وشوف السعر إذا موجود، وبعدين اضغط «اطلب عرض سعر». صفحات الأنظمة والمواقع والأتمتة نفس الشي.",
        },
      },
      {
        path: "/contact",
        target: '[data-tour="quote-form"]',
        title: { en: "Answer a few questions", ar: "جاوب على كم سؤال" },
        text: {
          en: "Pick the service, answer a few short questions, then leave your WhatsApp or email. We reply within 24 to 48 hours.",
          ar: "اختار الخدمة، جاوب على كم سؤال قصير، وبعدين اترك رقم الواتساب أو الإيميل. منردّ خلال 24 لـ 48 ساعة.",
        },
      },
      {
        path: "/contact",
        target: '[data-tour="contact-direct"]',
        title: { en: "Prefer to talk?", ar: "بتفضّل تحكي مباشرة؟" },
        text: {
          en: "Message us on WhatsApp or by email, whichever is easier for you.",
          ar: "راسلنا عالواتساب أو بالإيميل، متل ما بيريحك.",
        },
      },
    ],
  },

  /* ---------------- Trading site ---------------- */
  {
    id: "trading-intro",
    when: onTrading,
    path: "/",
    title: { en: "Quick look at the trading site", ar: "جولة سريعة على موقع التداول" },
    description: { en: "Live prices, our tools, and opening an account", ar: "أسعار مباشرة، أدواتنا، وفتح حساب" },
    steps: [
      {
        title: { en: "Watch first, trade when you're ready", ar: "راقب أول، وتداول لما تكون جاهز" },
        text: {
          en: "Live markets, tested indicators and ready-made MetaTrader bots, with our partner broker Orbex.",
          ar: "أسواق مباشرة، مؤشرات مُختبرة، وبوتات MetaTrader جاهزة، مع الوسيط الشريك Orbex.",
        },
      },
      {
        target: '[data-tour="trade-style"]',
        title: { en: "Scalping, day or long-term?", ar: "سكالبينغ، يومي، ولا طويل الأمد؟" },
        text: {
          en: "Choose this first. The opportunities, the indicators and the bots all follow it, and you can change it any time.",
          ar: "اختار هاد أول شي. الفرص والمؤشرات والبوتات كلها بتمشي عليه، وفيك تغيّره بأي وقت.",
        },
      },
      {
        target: '[data-tour="trade-price-panel"]',
        title: { en: "Prices, live", ar: "الأسعار مباشرة" },
        text: {
          en: "Pick a market to see its price, its change over 24 hours, and its high and low. The chart behind it switches too.",
          ar: "اختار سوق لتشوف سعره وتغيّره خلال 24 ساعة وأعلى وأدنى سعر. والشارت ورا بيتبدّل معه.",
        },
      },
      {
        target: '[data-tour="hero-alert"]',
        optional: true,
        title: { en: "Get told when it moves", ar: "خلّينا نخبرك لما يتحرّك" },
        text: {
          en: "Choose an indicator or new opportunities, then up, down or both. We send you a message when it happens.",
          ar: "اختار مؤشر أو الفرص الجديدة، وبعدين طلوع أو نزول أو التنين. ومنبعتلك رسالة لما يصير.",
        },
      },
      {
        target: '[data-tour="summary-row"]',
        optional: true, // only once the board has loaded
        title: { en: "The short answer", ar: "الخلاصة" },
        text: {
          en: "Every market has buy or sell next to it. Tap one for its entry, stop, target and what the indicators say.",
          ar: "كل سوق جنبه شراء أو بيع. اضغط عليه بيطلعلك الدخول والوقف والهدف وشو بتقول المؤشرات.",
        },
      },
      {
        target: '[data-tour="trade-sections"]',
        title: { en: "Two tools to trade smarter", ar: "أداتين لتتداول أذكى" },
        text: {
          en: "Indicators shows which setting made money on real prices. Bots are ready robots for MetaTrader 4 and 5.",
          ar: "المؤشرات بتوريك أي إعداد ربح على أسعار حقيقية. والبوتات روبوتات جاهزة لـ MetaTrader 4 و 5.",
        },
      },
      {
        target: '[data-tour="algo-chat"]',
        optional: true, // shows after the cookie choice
        title: { en: "Ask Algo", ar: "اسأل Algo" },
        text: {
          en: "Not sure where to start? Ask our assistant about the bots, the indicators or opening an account.",
          ar: "مو عارف من وين تبلّش؟ اسأل مساعدنا عن البوتات أو المؤشرات أو فتح الحساب.",
        },
      },
      {
        path: "/orbex",
        target: '[data-tour="orbex-steps"]',
        title: { en: "Your Orbex account in 4 steps", ar: "حسابك على Orbex بـ 4 خطوات" },
        text: {
          en: "Your money stays with Orbex, in your own account. Orbex checks whether your country is eligible when you sign up.",
          ar: "مصاريك بتضل عند Orbex، بحسابك الشخصي. وOrbex بتتأكّد إذا بلدك مسموح وقت التسجيل.",
        },
      },
      {
        path: "/risk",
        target: '[data-tour="risk-faq"]',
        title: { en: "Read the risks first", ar: "اقرا المخاطر أول" },
        text: {
          en: "Trading with leverage can lose money fast, and no bot guarantees profit. The answers here explain why.",
          ar: "التداول بالرافعة ممكن يخسّرك بسرعة، وما في بوت بيضمن ربح. هون الأجوبة بتشرح ليش.",
        },
      },
    ],
  },
  {
    id: "trading-academy",
    when: onTrading,
    path: "/academy",
    title: { en: "Learn trading from zero", ar: "تعلّم التداول من الصفر" },
    description: { en: "24 short free lessons, with practice", ar: "24 درس قصير ببلاش، مع تجربة بإيدك" },
    steps: [
      {
        target: '[data-tour="aca-units"]',
        title: { en: "Five units, in order", ar: "خمس وحدات بالترتيب" },
        text: {
          en: "Start with Forex basics and go up to risk management. Press a unit to open its next lesson.",
          ar: "ابدا بأساسيات الفوركس ووصولاً لإدارة المخاطر. اضغط على أي وحدة بتفتحلك درسها الجاي.",
        },
      },
      {
        target: '[data-tour="aca-try"]',
        title: { en: "Try it yourself", ar: "جرّب بإيدك" },
        text: {
          en: "Every lesson has a small simulator with example numbers, then a quick question. No money involved.",
          ar: "كل درس معه محاكاة صغيرة بأرقام تجريبية، وبعدها سؤال سريع. وبدون أي مصاري.",
        },
      },
      {
        target: '[data-tour="aca-lessons"]',
        title: { en: "Find any lesson", ar: "لاقي أي درس" },
        text: {
          en: "Search for an idea like margin or stop loss. The lessons you finish are ticked on this device.",
          ar: "دوّر على أي فكرة متل الهامش أو وقف الخسارة. والدروس اللي بتخلّصها بتتعلّم على هالجهاز.",
        },
      },
    ],
  },
  {
    id: "trading-tools",
    when: onTrading,
    path: "/opportunities",
    title: { en: "Opportunities and my desk", ar: "الفرص ومساحتي" },
    description: { en: "Find a setup, understand it and follow it", ar: "لاقي فرصة، افهمها، وتابعها" },
    steps: [
      {
        target: '[data-tour="opp-style"]',
        title: { en: "Your trading style", ar: "نمط تداولك" },
        text: {
          en: "Scalping, day trades or long-term. The list below shows only the one you choose.",
          ar: "سكالبينغ، يومي، أو طويل الأمد. واللستة تحت بتعرض بس اللي بتختاره.",
        },
      },
      {
        target: '[data-tour="deal-row"]',
        optional: true, // only once the list has loaded
        title: { en: "One line for each market", ar: "سطر لكل سوق" },
        text: {
          en: "Buy, sell or wait, with the entry, stop and target when there is a trade. Tap it for the chart. A lock means your free days are over, and a code from us opens it.",
          ar: "شراء أو بيع أو انتظار، ومع الصفقة الدخول والوقف والهدف. اضغط عليه بيطلع الشارت. وإذا في قفل، يعني خلصت أيامك المجانية وكود من عنا بيفتحه.",
        },
      },
      {
        target: '[data-tour="deal-why"]',
        reveal: '[data-tour="deal-row"] > button', // it's inside the opened row
        optional: true, // only once the list has loaded
        title: { en: "Only if you want to know why", ar: "بس إذا حابب تعرف ليش" },
        text: {
          en: "The reasons, the indicators and how we worked out the prices are all in here.",
          ar: "الأسباب والمؤشرات وكيف حسبنا الأسعار، كلها هون جوّا.",
        },
      },
      {
        target: '[data-tour="opp-record"]',
        optional: true, // a style without a closed trade yet has no record
        title: { en: "How the old ones ended", ar: "كيف خلصت القديمة" },
        text: {
          en: "Every closed trade stays here, the winners and the losers.",
          ar: "كل صفقة تسكّرت بتضل هون، الرابحة والخاسرة.",
        },
      },
      {
        path: "/submit",
        target: '[data-tour="submit-kind"]',
        title: { en: "Suggest a bot, or sell yours", ar: "اقترح بوت، أو بيع تبعك" },
        text: {
          en: "Anyone can send an idea. Developers get a private page with our test, their share, the agreement and every sale.",
          ar: "أي حدا فيه يبعت فكرة. والمطوّر بياخد صفحة خاصة فيها اختبارنا وحصته والاتفاقية وكل بيعة.",
        },
      },
      {
        path: "/my",
        target: '[data-tour="desk-saved"]',
        optional: true,
        title: { en: "Your desk", ar: "مساحتك" },
        text: {
          en: "Everything you star, your alerts and your messages are here. Saving them needs a free account; looking around doesn't.",
          ar: "كل شي حطيتله نجمة، وتنبيهاتك ورسائلك هون. الحفظ بدو حساب ببلاش، والتصفح مفتوح.",
        },
      },
    ],
  },
  {
    id: "trading-indicators",
    when: onTrading,
    path: "/indicators",
    title: { en: "Find the best indicator setting", ar: "لاقي أفضل إعداد للمؤشر" },
    description: { en: "Pick a market and see what really made money", ar: "اختار سوق وشوف شو ربح فعلاً" },
    steps: [
      {
        target: '[data-tour="lab-list"]',
        title: { en: "Every indicator has its page", ar: "كل مؤشر إله صفحته" },
        text: {
          en: "Open the one you use. We'll take RSI as an example.",
          ar: "افتح اللي بتستعمله. رح ناخد الـRSI كمثال.",
        },
      },
      {
        path: "/indicators/rsi",
        target: '[data-tour="lab-market"]',
        title: { en: "Pick a market", ar: "اختار السوق" },
        text: {
          en: "Gold, currencies, oil, indices or crypto. That is all we ask you for.",
          ar: "ذهب، عملات، نفط، مؤشرات أو كريبتو. هاد كل اللي بدنا ياه منك.",
        },
      },
      {
        path: "/indicators/rsi",
        target: '[data-tour="lab-test"]',
        title: { en: "Then press Test", ar: "وبعدها اضغط اختبار" },
        text: {
          en: "We try many settings on real prices and show you the best one. If none passed, we say so. The details are one tap under the result.",
          ar: "منجرّب إعدادات كتير على أسعار حقيقية ومنعرضلك الأفضل. وإذا ما نجح ولا واحد، منقلك. والتفاصيل بكبسة تحت النتيجة.",
        },
      },
      {
        path: "/indicators",
        target: '[data-tour="lab-compare"]',
        title: { en: "All of them on one market", ar: "كلهم على سوق واحد" },
        text: {
          en: "Open this to see the indicators side by side, with every number.",
          ar: "افتح هاد لتشوف المؤشرات جنب بعض، مع كل الأرقام.",
        },
      },
    ],
  },
  {
    id: "trading-calculator",
    when: onTrading,
    path: "/calculator",
    title: { en: "How big should my trade be?", ar: "قديش لازم يكون حجم صفقتي؟" },
    description: { en: "The risk calculator in three steps", ar: "حاسبة المخاطرة بتلات خطوات" },
    steps: [
      {
        target: '[data-tour="calc-account"]',
        title: { en: "Your account", ar: "حسابك" },
        text: {
          en: "Your balance and how much you accept to lose. We keep them on this device only.",
          ar: "رصيدك وقديش بتقبل تخسر. منحفظهم على جهازك بس.",
        },
      },
      {
        target: '[data-tour="calc-trade"]',
        title: { en: "The trade", ar: "الصفقة" },
        text: {
          en: "The entry, the stop and the target. From an opportunity they come filled in.",
          ar: "الدخول والوقف والهدف. وإذا جيت من فرصة بيجوا جاهزين.",
        },
      },
      {
        target: '[data-tour="calc-answer"]',
        title: { en: "The answer", ar: "الجواب" },
        text: {
          en: "The lot size, and what you lose or win with it. Compare the contract size with your broker's first.",
          ar: "حجم اللوت، وقديش بتخسر أو بتربح فيه. وقارن حجم العقد مع الوسيط تبعك أول.",
        },
      },
    ],
  },
  {
    id: "trading-calendar",
    when: onTrading,
    path: "/calendar",
    title: { en: "US news and market hours", ar: "الأخبار الأمريكية وساعات الأسواق" },
    description: { en: "What is coming, and who is open now", ar: "شو جاية، ومين فاتح هلق" },
    steps: [
      {
        target: '[data-tour="cal-zone"]',
        title: { en: "Your country's time", ar: "توقيت بلدك" },
        text: {
          en: "Everything on the page follows this choice.",
          ar: "كل شي بالصفحة بيمشي على هالاختيار.",
        },
      },
      {
        target: '[data-tour="cal-news"]',
        optional: true, // only once the calendar has loaded
        title: { en: "Only the news that moves the market", ar: "بس الأخبار اللي بتحرّك السوق" },
        text: {
          en: "Each card says when, why it matters and which markets it touches.",
          ar: "كل بطاقة بتقول إيمتى، وليش مهم، وأي أسواق بيأثر عليها.",
        },
      },
      {
        target: '[data-tour="cal-exchanges"]',
        title: { en: "Who is open now", ar: "مين فاتح هلق" },
        text: {
          en: "The big exchanges, with the time left and their holidays.",
          ar: "البورصات الكبيرة، مع الوقت الباقي وعطلها.",
        },
      },
      {
        target: '[data-tour="cal-forex"]',
        title: { en: "The forex sessions", ar: "جلسات الفوركس" },
        text: {
          en: "Where two sessions overlap, the market usually moves the most.",
          ar: "وين ما جلستين بيتداخلوا، عادةً السوق بيتحرّك أكتر.",
        },
      },
    ],
  },
  {
    id: "trading-regimes",
    when: onTrading,
    path: "/regimes",
    title: { en: "Trend, range or volatility?", ar: "اتجاه، نطاق، أو تقلّب؟" },
    description: { en: "What state each market is in, and what works in it", ar: "بأي حالة كل سوق، وشو بينفع فيها" },
    steps: [
      {
        // side by side on a wide screen; stacked on a phone, where the first one is enough
        target: () => document.querySelector(innerWidth >= 1024 ? '[data-tour="reg-states"]' : '[data-tour="reg-state"]'),
        title: { en: "Five market states", ar: "خمس حالات للسوق" },
        text: {
          en: "Each card explains one state: how we recognise it, and how to trade when you see it.",
          ar: "كل بطاقة بتشرح حالة: كيف منعرفها، وكيف تتعامل معها لما تشوفها.",
        },
      },
      {
        target: '[data-tour="reg-now"]',
        optional: true, // only once the board has loaded
        title: { en: "Where each market is now", ar: "وين كل سوق هلق" },
        text: {
          en: "You see the charts of your own trading style. The switch above the table shows the other one.",
          ar: "بتشوف شارتات نمطك بس. والزر فوق الجدول بيبدّل للنمط التاني.",
        },
      },
      {
        target: '[data-tour="reg-pick"]',
        title: { en: "See what worked in each state", ar: "شوف شو نجح بكل حالة" },
        text: {
          en: "Pick a market and a timeframe. The table below shows how each indicator did over the last year, after the spread.",
          ar: "اختار سوق وفريم. الجدول تحت بيوريك كيف كان كل مؤشر بآخر سنة، بعد السبريد.",
        },
      },
      {
        target: '[data-tour="reg-decisions"]',
        title: { en: "Next: today's decisions", ar: "بعدها: قرارات اليوم" },
        text: {
          en: "This button takes you to what we decided on each market today, and why.",
          ar: "هالزر بياخدك على قرارنا لكل سوق اليوم، وليش.",
        },
      },
    ],
  },
  {
    id: "trading-research", // offered only while Tested models has something to show (PublicTour.tsx)
    when: onTrading,
    path: "/research",
    title: { en: "How to read a tested model", ar: "كيف تقرا نموذج مدروس" },
    description: { en: "Pick a market, and see what passed every check", ar: "اختار سوق، وشوف شو نجح بكل الفحوصات" },
    steps: [
      {
        target: '[data-tour="model-pick"]',
        title: { en: "Pick a market and an indicator", ar: "اختار السوق والمؤشر" },
        text: {
          en: "Above them you can switch your trading style.",
          ar: "وفوقهم فيك تبدّل نمط تداولك.",
        },
      },
      {
        target: '[data-tour="model-result"]',
        optional: true,
        title: { en: "One result, or none", ar: "نتيجة وحدة، أو ولا شي" },
        text: {
          en: "You only see the timeframe that passed every check. When nothing passed, the page says so instead of showing a weak result.",
          ar: "بتشوف بس الفريم اللي نجح بكل الفحوصات. وإذا ما نجح شي، الصفحة بتقلك بدل ما تعرض نتيجة ضعيفة.",
        },
      },
      {
        target: '[data-tour="model-stats"]',
        optional: true, // only when a model passed
        wait: 1500,
        title: { en: "How it did in the test", ar: "كيف كانت نتيجته بالاختبار" },
        text: {
          en: "R is the amount you risk on a trade, so 0.10 R is a tenth of it. Look at the largest drop too. Past results are not a promise.",
          ar: "الـ R هو المبلغ اللي بتخاطر فيه بالصفقة، يعني 0.10 R هو عُشره. وشوف كمان أكبر تراجع. النتيجة السابقة مو وعد.",
        },
      },
      {
        target: '[data-tour="model-how"]',
        title: { en: "Why so few get here", ar: "ليش قليل اللي بيوصل لهون" },
        text: {
          en: "A model is chosen on old prices, compared on later ones, then checked once more on prices nobody has used.",
          ar: "النموذج بينختار على أسعار قديمة، وبيتقارن على أسعار بعدها، وبعدين بينفحص مرة أخيرة على أسعار ما استعملها حدا.",
        },
      },
    ],
  },
  {
    id: "trading-bots",
    when: onTrading,
    title: { en: "Bots and live markets", ar: "البوتات والأسواق المباشرة" },
    description: { en: "Choose a bot, then watch its market live", ar: "اختار بوت، وراقب سوقه مباشرة" },
    steps: [
      {
        path: "/bots",
        target: '[data-tour="bots-filters"]',
        title: { en: "Match your MetaTrader", ar: "حسب الـ MetaTrader تبعك" },
        text: {
          en: "You see the bots of your trading style. Here, keep only MT4 or MT5, whichever you use.",
          ar: "بتشوف بوتات نمطك. ومن هون اعرض بس MT4 أو MT5، حسب اللي بتستخدمه.",
        },
      },
      {
        path: "/bots",
        target: '[data-tour="bots-card"]',
        optional: true, // only when bots are listed
        title: { en: "Read the card before you run it", ar: "اقرا البطاقة قبل ما تشغّله" },
        text: {
          en: "Platform, market and past results when we have them. Past results are not a promise. Run it on your Orbex account.",
          ar: "المنصة والسوق والنتائج السابقة إذا موجودة. النتائج السابقة مو وعد. وشغّله على حسابك على Orbex.",
        },
      },
      {
        path: "/bots",
        target: '[data-tour="bots-empty"]',
        optional: true, // only while the vault is empty
        title: { en: "New bots are on the way", ar: "بوتات جديدة جايّة" },
        text: {
          en: "Open your Orbex account now, so you're ready the day they launch.",
          ar: "افتح حسابك على Orbex هلق، لتكون جاهز يوم بينزلوا.",
        },
      },
      {
        path: "/account",
        target: '[data-tour="account-form"]',
        optional: true, // gone once signed in
        title: { en: "Your bots live in your account", ar: "بوتاتك بحسابك" },
        text: {
          en: "Make a free account, download the bot, then add the number of the MetaTrader account it will run on.",
          ar: "اعمل حساب ببلاش، نزّل البوت، وبعدين ضيف رقم حساب MetaTrader اللي رح يشتغل عليه.",
        },
      },
      {
        path: "/markets",
        target: '[data-tour="markets-board"]',
        title: { en: "Every market on one board", ar: "كل الأسواق بلوحة وحدة" },
        text: {
          en: "Prices and the change over 24 hours, updated live. Tap a market to open it on the big chart.",
          ar: "الأسعار والتغيّر خلال 24 ساعة، بتتحدّث مباشرة. اضغط على سوق ليفتح عالشارت الكبير.",
        },
      },
      {
        path: "/markets",
        target: '[data-tour="markets-chart"]',
        title: { en: "The full chart", ar: "الشارت الكامل" },
        text: {
          en: "Change the timeframe, drag to go back in time, or open it full screen. Below it are the currency heatmap and the economic calendar.",
          ar: "غيّر الفريم، اسحب لترجع بالوقت، أو افتحه ملء الشاشة. وتحته خريطة العملات والتقويم الاقتصادي.",
        },
      },
    ],
  },
];
