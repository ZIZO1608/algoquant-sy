import { l, type L } from "../lib/i18n";

// The Academy course: 5 units, 24 short lessons, each with a quiz. Written for beginners, in plain words.
// Arabic is the original text; English is a faithful translation.

export type Workshop = "margin" | "orders" | "pips" | "candles";
export type Lesson = {
  id: string; module: string; minutes: number; tags: string[]; workshop: Workshop;
  title: L; subtitle: L; definition: L; example: L; warning: L; takeaway: L;
  quiz: { question: L; options: [L, L, L]; answer: 0 | 1 | 2; explanation: L };
};
export type Unit = { id: string; number: string; title: L; short: L; description: L };

export const UNITS: Unit[] = [
  {
    id: "basics", number: "01",
    title: l("Forex basics", "أساسيات الفوركس"),
    short: l("Basics", "الأساسيات"),
    description: l("Learn the language of the market before the numbers", "افهم لغة السوق قبل الأرقام"),
  },
  {
    id: "margin", number: "02",
    title: l("Leverage and margin", "الرافعة والهامش"),
    short: l("Leverage and margin", "الرافعة والهامش"),
    description: l("Tell the difference between exposure and the money set aside", "ميّز بين التعرض والمال المحجوز"),
  },
  {
    id: "orders", number: "03",
    title: l("Orders and execution", "الأوامر والتنفيذ"),
    short: l("Orders", "الأوامر"),
    description: l("Choose the condition, and understand the limits of execution", "اختر الشرط، وافهم حدود التنفيذ"),
  },
  {
    id: "charts", number: "04",
    title: l("Reading the chart", "قراءة الرسم"),
    short: l("Charts and indicators", "الرسوم والمؤشرات"),
    description: l("Read the price without promises of prediction", "اقرأ السعر دون وعود بالتنبؤ"),
  },
  {
    id: "risk", number: "05",
    title: l("Risk management", "إدارة المخاطر"),
    short: l("Risk and mindset", "المخاطر والعقلية"),
    description: l("Test the idea and protect your capital", "اختبر الفكرة واحمِ رأس المال"),
  },
];

export const LESSONS: Lesson[] = [
  {
    id: "fx", module: "basics", minutes: 3, workshop: "pips",
    tags: ["فوركس", "عملات", "أساس", "forex", "currencies", "basics"],
    title: l("What is the currency market?", "ما هو سوق العملات؟"),
    subtitle: l("Two currencies, and one price that links them", "عملتان، وسعر يربط بينهما"),
    definition: l(
      "Forex means exchanging one currency for another. A currency pair shows the value of the first currency in units of the second. Trading on margin is different from buying currency for a trip: it may give you exposure to price moves without owning the currency, depending on the product and the broker.",
      "الفوركس هو تبادل عملة بأخرى. يعرض زوج العملات قيمة العملة الأولى بوحدات من الثانية. التداول بالهامش يختلف عن شراء عملة للسفر؛ فقد يمنحك تعرضًا سعريًا دون امتلاك العملة، بحسب المنتج والوسيط."
    ),
    example: l(
      "When EUR/USD = 1.1000, it means one euro equals 1.10 dollars in this example. It is not a live price. If the pair rises, the euro has gained value relative to the dollar.",
      "عندما يكون EUR/USD = 1.1000، يعني ذلك أن يورو واحدًا يساوي 1.10 دولار في هذا المثال، وليس سعرًا حيًا. ارتفاع الزوج يعني ارتفاع اليورو نسبيًا أمام الدولار."
    ),
    warning: l(
      "The market is not a guaranteed income. Leveraged products can cause fast losses, and client protections and rules differ between regulators and countries.",
      "السوق ليس دخلًا مضمونًا. المنتجات ذات الرافعة قد تسبب خسائر سريعة، وتختلف حمايات العميل والقواعد بين الجهات والبلدان."
    ),
    takeaway: l(
      "Read a pair as a relationship between two currencies, not as a number that moves on its own.",
      "اقرأ الزوج كعلاقة بين عملتين، لا كرقم يتحرك وحده."
    ),
    quiz: {
      question: l("What does EUR/USD = 1.1000 mean?", "ماذا يعني EUR/USD = 1.1000؟"),
      options: [
        l("One euro equals 1.10 dollars", "يورو واحد يساوي 1.10 دولار"),
        l("One dollar equals 1.10 euros", "دولار واحد يساوي 1.10 يورو"),
        l("Each pip is worth 1.10 dollars", "كل نقطة تساوي 1.10 دولار"),
      ],
      answer: 0,
      explanation: l(
        "The euro is the base currency. The price shows its value in dollars, the quote currency.",
        "اليورو هو عملة الأساس؛ السعر يعبّر عن قيمته بالدولار، عملة التسعير."
      ),
    },
  },
  {
    id: "pairs", module: "basics", minutes: 3, workshop: "orders",
    tags: ["أزواج", "شراء", "بيع", "base", "quote", "pairs", "buy", "sell"],
    title: l("Base, quote, and direction", "الأساس والتسعير والاتجاه"),
    subtitle: l("What are you buying when you buy a pair?", "ماذا تشتري عند شراء الزوج؟"),
    definition: l(
      "The first currency in a pair is the base currency, and the second is the quote currency. Buying the pair means buying the base against the quote; selling the pair is the opposite direction. Pairs differ in liquidity (how easy they are to trade), volatility, and cost.",
      "الأولى في الزوج هي عملة الأساس، والثانية عملة التسعير. شراء الزوج يعبر عن شراء الأساس مقابل التسعير؛ وبيع الزوج هو الاتجاه العكسي. الأزواج تختلف في السيولة والتقلب والتكلفة."
    ),
    example: l(
      "Buying EUR/USD at 1.1000 and closing it at 1.1050 means the price rose in favor of the buy direction, before the spread, commissions, and financing. Selling gains from a fall instead of a rise.",
      "شراء EUR/USD عند 1.1000 ثم إغلاقه عند 1.1050 يعني ارتفاع السعر لصالح اتجاه الشراء، قبل السبريد والعمولات والتمويل. البيع يستفيد من الانخفاض بدلًا من الارتفاع."
    ),
    warning: l(
      "Getting the direction right is not enough on its own: trade size, costs, and execution timing all affect the result. Do not assume all pairs carry the same risk.",
      "الاتجاه الصحيح وحده لا يكفي: حجم الصفقة وتكاليفها وتوقيت التنفيذ تؤثر في النتيجة. لا تفترض تساوي مخاطر كل الأزواج."
    ),
    takeaway: l(
      "Buying a pair: you expect the base to get relatively stronger. Selling a pair: you expect it to get relatively weaker.",
      "شراء الزوج: توقع قوة الأساس نسبيًا. بيع الزوج: توقع ضعفه نسبيًا."
    ),
    quiz: {
      question: l("In USD/JPY, which is the base currency?", "في USD/JPY، ما عملة الأساس؟"),
      options: [
        l("The Japanese yen", "الين الياباني"),
        l("The US dollar", "الدولار الأمريكي"),
        l("Both currencies together", "العملتان معًا"),
      ],
      answer: 1,
      explanation: l(
        "The base currency is written first; here it is USD, and the price shows how many yen there are per dollar.",
        "عملة الأساس مكتوبة أولًا؛ هنا هي USD، ويعبّر السعر عن عدد وحدات الين لكل دولار."
      ),
    },
  },
  {
    id: "pips", module: "basics", minutes: 4, workshop: "pips",
    tags: ["نقطة", "بيب", "pip", "jpy", "pips", "point"],
    title: l("The pip and the fractional pip", "النقطة Pip والجزء من النقطة"),
    subtitle: l("A small unit for measuring price movement", "وحدة صغيرة لقياس حركة السعر"),
    definition: l(
      "A pip is usually 0.0001 in pairs like EUR/USD, and 0.01 in yen pairs like USD/JPY. A broker may show one extra decimal place, called a fractional pip; check the symbol's specifications.",
      "النقطة Pip تساوي عادةً 0.0001 في أزواج مثل EUR/USD، و0.01 في أزواج الين مثل USD/JPY. قد يعرض الوسيط منزلة إضافية تُسمى جزء النقطة؛ راجع مواصفات الرمز."
    ),
    example: l(
      "From 1.1000 to 1.1025 in EUR/USD: the difference is 0.0025 ÷ 0.0001 = +25 pips. From 150.00 to 150.25 in USD/JPY: the difference is 0.25 ÷ 0.01 = +25 pips.",
      "من 1.1000 إلى 1.1025 في EUR/USD: الفرق 0.0025 ÷ 0.0001 = +25 نقطة. ومن 150.00 إلى 150.25 في USD/JPY: الفرق 0.25 ÷ 0.01 = +25 نقطة."
    ),
    warning: l(
      "The number of pips is not the amount of profit or loss. The money value depends on the trade size, the account currency, and any conversion needed.",
      "عدد النقاط ليس مبلغ الربح أو الخسارة. القيمة النقدية تعتمد على حجم الصفقة وعملة الحساب والتحويل المطلوب."
    ),
    takeaway: l(
      "Number of pips = price difference ÷ pip size. Then work out the effect of size and cost separately.",
      "عدد النقاط = فرق السعر ÷ حجم النقطة. ثم احسب أثر الحجم والتكلفة بشكل منفصل."
    ),
    quiz: {
      question: l("A move in EUR/USD from 1.1000 to 1.1010 equals…", "تحرك EUR/USD من 1.1000 إلى 1.1010 يساوي…"),
      options: [
        l("One pip", "نقطة واحدة"),
        l("100 pips", "100 نقطة"),
        l("10 pips", "10 نقاط"),
      ],
      answer: 2,
      explanation: l(
        "0.0010 ÷ 0.0001 = 10 pips. Seeing five decimal places on the platform does not change the usual definition of a pip.",
        "0.0010 ÷ 0.0001 = 10 نقاط. ظهور خمسة أرقام عشرية على المنصة لا يغير تعريف النقطة المعتاد."
      ),
    },
  },
  {
    id: "lots", module: "basics", minutes: 4, workshop: "pips",
    tags: ["عقد", "لوت", "حجم", "lot", "lots", "contract", "size"],
    title: l("Contract size and the lot", "حجم العقد واللوت"),
    subtitle: l("Size turns a price move into an amount of money", "الحجم يحوّل الحركة إلى مبلغ"),
    definition: l(
      "Trade size is the number of units of the base currency. In many forex contracts, a standard lot is 100,000 units, a mini lot is 10,000, and a micro lot is 1,000; but your broker's contract specifications are the final reference.",
      "حجم الصفقة هو عدد وحدات عملة الأساس. في كثير من عقود الفوركس، اللوت القياسي 100,000 وحدة، والميني 10,000، والمايكرو 1,000؛ لكن مواصفات العقد لدى الوسيط هي المرجع."
    ),
    example: l(
      "In EUR/USD with a dollar account, 10,000 units × 0.0001 = about 1 dollar per pip. A 20-pip move equals 20 dollars before costs; with 1,000 units it equals 2 dollars.",
      "في EUR/USD وبحساب دولاري، 10,000 وحدة × 0.0001 = 1 دولار تقريبًا لكل نقطة. حركة 20 نقطة تعادل 20 دولارًا قبل التكاليف؛ وبحجم 1,000 وحدة تعادل دولارين."
    ),
    warning: l(
      "Do not treat a forex \"lot\" as the same as gold or index contracts. The contract value and size step can be completely different.",
      "لا تساوِ بين «لوت» في الفوركس وعقود الذهب أو المؤشرات. قيمة العقد وخطوة الحجم قد تختلف تمامًا."
    ),
    takeaway: l(
      "Decide the units first, and do not pick a lot size just because your available margin allows it.",
      "حدد الوحدات أولًا، ولا تختَر اللوت لمجرد أن الهامش المتاح يسمح به."
    ),
    quiz: {
      question: l("With everything else the same, doubling the trade size…", "مع ثبات باقي العوامل، مضاعفة حجم الصفقة…"),
      options: [
        l("Doubles the money effect of the same move", "تضاعف الأثر النقدي لنفس الحركة"),
        l("Doubles the number of pips", "تضاعف عدد النقاط"),
        l("Removes the spread", "تلغي السبريد"),
      ],
      answer: 0,
      explanation: l(
        "The price move itself does not change, but your money exposure to profit and loss doubles with the size.",
        "حركة السعر نفسها لا تتغير، لكن التعرض النقدي للربح والخسارة يتضاعف مع الحجم."
      ),
    },
  },
  {
    id: "spread", module: "basics", minutes: 3, workshop: "orders",
    tags: ["سبريد", "bid", "ask", "تمويل", "تكلفة", "spread", "financing", "cost"],
    title: l("Buy price, sell price, and the spread", "سعر الشراء والبيع والسبريد"),
    subtitle: l("There are two prices, not one", "هناك سعران، لا سعر واحد"),
    definition: l(
      "You usually buy at the Ask and sell at the Bid. The difference between them is the spread. There may also be commissions and financing costs for keeping a trade open, and the details change with the product and the broker.",
      "عادةً تشتري عند Ask وتبيع عند Bid. الفرق بينهما هو السبريد. قد توجد عمولات وتكاليف تمويل عند إبقاء الصفقة مفتوحة، وتتغير التفاصيل حسب المنتج والوسيط."
    ),
    example: l(
      "If Bid = 1.1000 and Ask = 1.1002, the spread is 2 pips in EUR/USD. Buying and then closing right away at the same prices starts with a loss equal to the spread, before any commission.",
      "إذا كان Bid = 1.1000 وAsk = 1.1002، فالسبريد نقطتان في EUR/USD. شراء ثم إغلاق فوري عند نفس الأسعار يبدأ بخسارة تعادل السبريد، قبل أي عمولة."
    ),
    warning: l(
      "The spread is not always fixed; it can widen during news or when liquidity is low. The price shown on the chart may not be the price used to trigger your order.",
      "السبريد ليس ثابتًا دائمًا؛ قد يتسع عند الأخبار أو ضعف السيولة. السعر الظاهر على الرسم قد لا يكون السعر المستخدم لتفعيل أمرك."
    ),
    takeaway: l(
      "Always ask: which price am I seeing, which price fills my order, and what is the total cost?",
      "اسأل دائمًا: أي سعر أراه، وأي سعر ينفذ أمري، وما التكلفة الكلية؟"
    ),
    quiz: {
      question: l("If Bid = 1.1000 and Ask = 1.1003, the spread is…", "إذا كان Bid = 1.1000 وAsk = 1.1003، فالسبريد…"),
      options: [
        l("30 pips", "30 نقطة"),
        l("3 pips", "3 نقاط"),
        l("Zero", "صفر"),
      ],
      answer: 1,
      explanation: l(
        "A difference of 0.0003 in EUR/USD equals 3 pips. You usually buy at the Ask and sell at the Bid.",
        "فرق 0.0003 في EUR/USD يساوي 3 نقاط. الشراء عادةً على Ask والبيع على Bid."
      ),
    },
  },
  {
    id: "leverage", module: "margin", minutes: 4, workshop: "margin",
    tags: ["رافعة", "leverage", "تعرض", "exposure"],
    title: l("Leverage: bigger exposure, not free money", "الرافعة: تعرض أكبر، لا مال مجاني"),
    subtitle: l("Keep trade size separate from the money set aside", "افصل حجم الصفقة عن المال المحجوز"),
    definition: l(
      "Leverage lets you open a nominal exposure (the full trade value) larger than the margin required. At 1:30, an exposure worth 30,000 dollars may need 1,000 dollars of margin in a simplified model. Leverage does not guarantee a result, and it does not set your level of risk on its own.",
      "تتيح الرافعة فتح تعرض اسمي أكبر من الهامش المطلوب. عند 1:30، قد يحتاج تعرض قيمته 30,000 دولار إلى 1,000 دولار هامش وفق نموذج مبسط. الرافعة لا تضمن نتيجة ولا تحدد نسبة المخاطرة وحدها."
    ),
    example: l(
      "A 10,000-dollar exposure that moves 1% changes in value by about 100 dollars. Against 1,000 dollars of account equity, that is about 10% of the account before costs, even though the market moved only 1%.",
      "تعرض 10,000 دولار يتحرك 1% يعادل نحو 100 دولار تغيرًا في القيمة. مقابل حقوق حساب 1,000 دولار، يساوي ذلك نحو 10% من الحساب قبل التكاليف، رغم أن السوق تحرك 1% فقط."
    ),
    warning: l(
      "Raising the available leverage does not change the loss on a fixed-size trade for the same move, but it lowers the margin required and may tempt you into a bigger size and higher risk.",
      "رفع الرافعة المتاحة لا يغيّر خسارة صفقة ثابتة الحجم لنفس الحركة، لكنه يقلل الهامش المطلوب وقد يشجع على حجم أكبر وخطر أعلى."
    ),
    takeaway: l(
      "Control your size and your possible loss; do not make maximum leverage your goal.",
      "تحكم في الحجم والخسارة المحتملة؛ لا تجعل الحد الأقصى للرافعة هدفًا."
    ),
    quiz: {
      question: l("If trade size and the move stay the same, raising the available leverage…", "إذا بقي حجم الصفقة والحركة ثابتين، رفع الرافعة المتاحة…"),
      options: [
        l("Automatically increases profit", "يزيد الربح تلقائيًا"),
        l("Reduces the number of pips", "يقلل عدد النقاط"),
        l("May only lower the margin required", "قد يخفض الهامش المطلوب فقط"),
      ],
      answer: 2,
      explanation: l(
        "The money effect of a move depends on the exposure itself. Leverage affects margin requirements, not the result of this fixed exposure directly.",
        "الأثر النقدي للحركة يعتمد على التعرض نفسه. الرافعة تؤثر في متطلبات الهامش، وليس في نتيجة هذا التعرض الثابت مباشرةً."
      ),
    },
  },
  {
    id: "margin", module: "margin", minutes: 4, workshop: "margin",
    tags: ["هامش", "margin", "محجوز", "used margin", "collateral"],
    title: l("How do you calculate used margin?", "كيف تحسب الهامش المستخدم؟"),
    subtitle: l("Money set aside, not the cost of the trade", "مبلغ محجوز، وليس تكلفة الصفقة"),
    definition: l(
      "Margin is a deposit (collateral) required to support the trade. In a simplified model: margin = nominal value converted to the account currency ÷ leverage. The real figure may differ because of size tiers, the symbol, market volatility, and broker rules.",
      "الهامش ضمان مطلوب لدعم الصفقة. في نموذج مبسط: الهامش = القيمة الاسمية المحوّلة إلى عملة الحساب ÷ الرافعة. قد تختلف النتيجة الفعلية مع شرائح الحجم والرمز وتقلب السوق وقواعد الوسيط."
    ),
    example: l(
      "A nominal value of 10,000 dollars with 1:20 leverage: margin = 500 dollars. If the value were in euros and the account in dollars, you would need to convert the value to dollars first.",
      "قيمة اسمية 10,000 دولار ورافعة 1:20: الهامش = 500 دولار. لو كانت القيمة باليورو والحساب بالدولار، يلزم تحويل القيمة إلى الدولار أولًا."
    ),
    warning: l(
      "Margin is not your maximum loss, and it is not a fee paid to the broker. A loss can be bigger than the margin, and it can even be bigger than your deposit if negative balance protection does not apply.",
      "الهامش ليس الحد الأقصى للخسارة، ولا رسمًا مدفوعًا للوسيط. يمكن أن تتجاوز الخسارة الهامش، وقد تتجاوز الإيداع إذا لم تنطبق حماية الرصيد السالب."
    ),
    takeaway: l(
      "Calculate margin to understand how much room you have to operate, then calculate risk separately.",
      "احسب الهامش لفهم القدرة التشغيلية، ثم احسب الخطر بصورة مستقلة."
    ),
    quiz: {
      question: l("A 12,000-dollar exposure at 1:30 leverage needs, in the simplified model…", "تعرض 12,000 دولار برافعة 1:30 يحتاج في النموذج المبسط إلى…"),
      options: [
        l("400 dollars of margin", "400 دولار هامش"),
        l("4,000 dollars of margin", "4,000 دولار هامش"),
        l("30 dollars of margin", "30 دولارًا هامشًا"),
      ],
      answer: 0,
      explanation: l(
        "12,000 ÷ 30 = 400 dollars. This is a simplified deposit, not the maximum loss.",
        "12,000 ÷ 30 = 400 دولار. هذا ضمان مبسط وليس مبلغ الخسارة القصوى."
      ),
    },
  },
  {
    id: "equity", module: "margin", minutes: 4, workshop: "margin",
    tags: ["رصيد", "حقوق", "equity", "هامش حر", "balance", "free margin"],
    title: l("Balance, equity, and free margin", "الرصيد وحقوق الحساب والهامش الحر"),
    subtitle: l("Three numbers, three jobs", "ثلاثة أرقام، ثلاث وظائف"),
    definition: l(
      "Balance reflects closed (realized) results. Equity is roughly the balance plus the net floating profit or loss of open trades. Free margin = equity − used margin, taking into account the product rules and costs.",
      "الرصيد يعكس النتائج المحققة. حقوق الحساب Equity تساوي تقريبًا الرصيد مضافًا إليه صافي الربح أو الخسارة العائمة. الهامش الحر = حقوق الحساب − الهامش المستخدم، مع مراعاة قواعد المنتج والتكاليف."
    ),
    example: l(
      "A balance of 1,000 dollars and a floating loss of 100 dollars means equity of 900 dollars. If the used margin is 300 dollars, the free margin is 600 dollars.",
      "رصيد 1,000 دولار وخسارة عائمة 100 دولار يعني حقوقًا قدرها 900 دولار. إذا كان الهامش المستخدم 300 دولار، فالهامش الحر 600 دولار."
    ),
    warning: l(
      "Free margin is not a safe budget for risk. Floating losses and financing costs can shrink it even if you open no other trade.",
      "الهامش الحر ليس ميزانية آمنة للمخاطرة. الخسائر العائمة وتكاليف التمويل قد تقلله حتى دون فتح صفقة أخرى."
    ),
    takeaway: l(
      "Watch equity and free margin, not the balance alone.",
      "راقب حقوق الحساب والهامش الحر، لا الرصيد وحده."
    ),
    quiz: {
      question: l("Equity of 800 dollars and used margin of 250 dollars: what is the free margin?", "حقوق 800 دولار وهامش مستخدم 250 دولارًا: الهامش الحر؟"),
      options: [
        l("1,050 dollars", "1,050 دولارًا"),
        l("550 dollars", "550 دولارًا"),
        l("250 dollars", "250 دولارًا"),
      ],
      answer: 1,
      explanation: l(
        "Free margin = 800 − 250 = 550 dollars in this simplified example.",
        "الهامش الحر = 800 − 250 = 550 دولارًا في هذا المثال المبسط."
      ),
    },
  },
  {
    id: "margin-level", module: "margin", minutes: 4, workshop: "margin",
    tags: ["مستوى", "نسبة", "margin level", "ratio", "level"],
    title: l("Margin level", "مستوى الهامش"),
    subtitle: l("A ratio that shows how much room the account has", "نسبة تصف مساحة تحمل الحساب"),
    definition: l(
      "Margin level = equity ÷ used margin × 100%. The lower the equity or the higher the used margin, the lower this ratio. When there is no used margin, the ratio cannot be calculated (it is undefined).",
      "مستوى الهامش = حقوق الحساب ÷ الهامش المستخدم × 100%. كلما انخفضت الحقوق أو ارتفع الهامش المستخدم انخفضت هذه النسبة. عند عدم وجود هامش مستخدم، تكون النسبة غير معرّفة حسابيًا."
    ),
    example: l(
      "Equity of 900 dollars and used margin of 300 dollars: the level is 300%. If equity falls to 450 dollars while margin stays the same, the level becomes 150%.",
      "حقوق حساب 900 دولار وهامش مستخدم 300 دولار: المستوى 300%. إذا انخفضت الحقوق إلى 450 دولارًا مع ثبات الهامش، يصبح المستوى 150%."
    ),
    warning: l(
      "100% is not a universal safety line. The levels for alerts, blocking new trades, and forced closing differ by broker, regulator, and account type.",
      "100% ليس خط أمان عالميًا. مستويات التنبيه ومنع الصفقات والإغلاق الإجباري تختلف حسب الوسيط والجهة التنظيمية ونوع الحساب."
    ),
    takeaway: l(
      "Understand how the ratio is calculated and your broker's limits; do not memorize one threshold for every account.",
      "افهم طريقة حساب النسبة وحدود وسيطك؛ لا تحفظ عتبة واحدة لكل الحسابات."
    ),
    quiz: {
      question: l("Equity of 600 dollars and used margin of 300 dollars give a level of…", "حقوق 600 دولار وهامش مستخدم 300 دولار يعطيان مستوى…"),
      options: [
        l("50%", "50%"),
        l("300%", "300%"),
        l("200%", "200%"),
      ],
      answer: 2,
      explanation: l(
        "600 ÷ 300 × 100 = 200%. The ratio describes the relationship between equity and margin; it does not mean a 200% profit.",
        "600 ÷ 300 × 100 = 200%. النسبة تصف العلاقة بين الحقوق والهامش ولا تعني ربحًا قدره 200%."
      ),
    },
  },
  {
    id: "stop-out", module: "margin", minutes: 4, workshop: "margin",
    tags: ["ستوب اوت", "stop out", "تصفية", "margin call", "liquidation"],
    title: l("Margin call and forced closing", "تنبيه الهامش والإغلاق الإجباري"),
    subtitle: l("Do not wait for the system to manage your risk", "لا تنتظر من النظام إدارة مخاطرتك"),
    definition: l(
      "A broker may send a margin call (alert) or restrict new orders when the account's resources get low. At another limit, it may close trades automatically, which is called a Stop Out. The order of steps, the thresholds, and the way they are calculated are not the same everywhere.",
      "قد يصدر الوسيط تنبيه هامش أو يقيّد الأوامر الجديدة عندما تقل موارد الحساب. وعند حد آخر قد يغلق صفقات تلقائيًا، فيما يسمى Stop Out. الترتيب والعتبات وطريقة الحساب ليست موحّدة."
    ),
    example: l(
      "For illustration only: if a hypothetical contract says trades close at 50% and the margin is 400 dollars, the threshold may be reached at equity of 200 dollars. This is not a recommended limit, and it is not a rule for every broker.",
      "للتوضيح فقط: إذا نص عقد افتراضي على إغلاق عند 50% وكان الهامش 400 دولار، فقد تقع العتبة عند حقوق 200 دولار. هذا ليس حدًا موصى به ولا قاعدة لكل وسيط."
    ),
    warning: l(
      "Closing can happen without a call or a grace period, and it may fill at a worse price during a gap or a fast market. Forced closing is not a guaranteed stop loss.",
      "قد يحدث الإغلاق دون مكالمة أو مهلة، وقد ينفذ بسعر أسوأ في فجوة أو سوق سريع. الإغلاق الإجباري ليس وقف خسارة مضمونًا."
    ),
    takeaway: l(
      "Check the liquidation policy and negative balance protection before using any leveraged account.",
      "راجع سياسة التصفية والحماية من الرصيد السالب قبل استخدام أي حساب برافعة."
    ),
    quiz: {
      question: l("Which statement about Stop Out is true?", "أي عبارة صحيحة عن Stop Out؟"),
      options: [
        l("Its threshold and how it works differ by broker and account", "عتبته وآليته تختلفان حسب الوسيط والحساب"),
        l("It guarantees you exit at the price you want", "يضمن الخروج بالسعر الذي تريده"),
        l("It always gives you an extra day to deposit", "يسمح دائمًا بيوم إضافي للإيداع"),
      ],
      answer: 0,
      explanation: l(
        "The terms are set by contracts and regulators and can change, and execution in fast markets can be affected by liquidity and gaps.",
        "الشروط تعاقدية وتنظيمية ومتغيرة، والتنفيذ في الأسواق المتحركة قد يتأثر بالسيولة والفجوات."
      ),
    },
  },
  {
    id: "market", module: "orders", minutes: 3, workshop: "orders",
    tags: ["سوق", "market", "slippage", "انزلاق", "market order"],
    title: l("Market orders and slippage", "أمر السوق والانزلاق السعري"),
    subtitle: l("Priority is execution, not a guaranteed price", "أولوية التنفيذ، لا سعر مضمون"),
    definition: l(
      "A market order asks to buy or sell at the price available when it is executed. You usually buy at the Ask and sell at the Bid. Slippage is the difference between the expected price and the fill price, and it can be better or worse.",
      "أمر السوق يطلب الشراء أو البيع بالسعر المتاح عند التنفيذ. عادةً الشراء على Ask والبيع على Bid. الانزلاق هو الفرق بين السعر المتوقع وسعر التنفيذ، ويمكن أن يكون أفضل أو أسوأ."
    ),
    example: l(
      "You may see the Ask at 1.1000, and then your buy order fills at 1.1003 because of market movement or liquidity; that is 3 pips of slippage against the buyer.",
      "قد ترى Ask عند 1.1000 ثم ينفذ طلب الشراء عند 1.1003 بسبب حركة السوق أو السيولة؛ هذا انزلاق 3 نقاط في غير صالح الشراء."
    ),
    warning: l(
      "The price on the screen is not a promise of execution. News, gaps, and large sizes can widen the price difference or delay execution.",
      "السعر على الشاشة ليس وعدًا بالتنفيذ. الأخبار والفجوات والأحجام الكبيرة قد تزيد فرق السعر أو تؤخر التنفيذ."
    ),
    takeaway: l(
      "A market order is about getting executed first; it is not a tool for guaranteeing the price.",
      "أمر السوق مناسب لفهم أولوية التنفيذ، وليس أداة لضمان السعر."
    ),
    quiz: {
      question: l("What does a market order not guarantee?", "ما الذي لا يضمنه أمر السوق؟"),
      options: [
        l("Setting a buy or sell direction", "تحديد اتجاه شراء أو بيع"),
        l("Execution at exactly the price shown", "التنفيذ عند السعر الظاهر بالضبط"),
        l("Sending an execution request", "إرسال طلب تنفيذ"),
      ],
      answer: 1,
      explanation: l(
        "The final price depends on the prices and liquidity available at processing time; that is why slippage can happen.",
        "السعر النهائي يعتمد على الأسعار والسيولة المتاحة وقت المعالجة؛ لذلك قد يحدث انزلاق."
      ),
    },
  },
  {
    id: "buy-limit", module: "orders", minutes: 3, workshop: "orders",
    tags: ["buy limit", "شراء معلق", "حد", "pending order", "limit"],
    title: l("Buy Limit: buying below the price", "Buy Limit: الشراء أسفل السعر"),
    subtitle: l("Waiting for a lower price, without chasing", "انتظار سعر أقل، دون مطاردة"),
    definition: l(
      "A Buy Limit order is a request to buy at a set price below the current buy price, or better. It means you want to buy after the price drops, not after a breakout upward.",
      "أمر Buy Limit هو طلب شراء عند سعر محدد أدنى من سعر الشراء الحالي، أو أفضل منه. يعبر عن رغبة في الشراء بعد هبوط السعر، وليس بعد اختراق صاعد."
    ),
    example: l(
      "With a simplified current price of 1.1000, you place a Buy Limit at 1.0980. If the tradable price falls to the limit and the conditions and liquidity are there, the buy may be executed.",
      "مع سعر مبسط حالي 1.1000، تضع Buy Limit عند 1.0980. إذا هبط السعر القابل للتنفيذ إلى الحد وتوافرت الشروط والسيولة، قد ينفذ الشراء."
    ),
    warning: l(
      "Just touching a line on the chart does not guarantee a fill; the chart may show the Bid while buying uses the Ask, and there may not be enough liquidity.",
      "مجرد لمس خط على الرسم لا يضمن الامتلاء؛ الرسم قد يعرض Bid بينما الشراء يستخدم Ask، وقد لا تتوافر سيولة كافية."
    ),
    takeaway: l(
      "Buy Limit sits below the current price: it is a condition of a set price or better, not a guarantee of execution.",
      "Buy Limit تحت السعر الحالي: شرط سعر محدد أو أفضل، وليس ضمان تنفيذ."
    ),
    quiz: {
      question: l("The current price is 1.1000; which level suits a Buy Limit?", "السعر الحالي 1.1000؛ أي موضع يناسب Buy Limit؟"),
      options: [
        l("1.1020", "1.1020"),
        l("Any level, it makes no difference", "أي موضع بلا فرق"),
        l("1.0980", "1.0980"),
      ],
      answer: 2,
      explanation: l(
        "In this example, the buy limit order is placed below the current price to wait for it to drop to 1.0980.",
        "طلب الشراء المحدد يوضع في هذا المثال أسفل السعر الحالي لانتظار هبوطه إلى 1.0980."
      ),
    },
  },
  {
    id: "sell-limit", module: "orders", minutes: 3, workshop: "orders",
    tags: ["sell limit", "بيع معلق", "حد", "pending order", "limit"],
    title: l("Sell Limit: selling above the price", "Sell Limit: البيع أعلى السعر"),
    subtitle: l("Waiting for a rise before selling", "انتظار صعود قبل البيع"),
    definition: l(
      "A Sell Limit order is a request to sell at a set price above the current sell price, or better. It means you want to sell after the price rises to the level you chose.",
      "أمر Sell Limit هو طلب بيع عند سعر محدد أعلى من سعر البيع الحالي، أو أفضل منه. يعبر عن رغبة في البيع بعد ارتفاع السعر إلى المستوى المختار."
    ),
    example: l(
      "With a simplified price of 1.1000, you place a Sell Limit at 1.1020. A rise to that area makes the order eligible under the execution conditions, without assuming it will be filled in full.",
      "مع سعر مبسط 1.1000، تضع Sell Limit عند 1.1020. الصعود إلى المنطقة يجعل الأمر مؤهلًا وفق شروط التنفيذ، دون افتراض أنه سيملأ بالكامل."
    ),
    warning: l(
      "The price may rise without the order getting a full fill. And being filled does not mean the market will turn around afterward.",
      "قد يصعد السعر دون أن يحصل الأمر على تنفيذ كامل. كما أن التنفيذ لا يعني أن السوق سينعكس بعد ذلك."
    ),
    takeaway: l(
      "Sell Limit sits above the current price, but price limits do not predict the direction of the next move.",
      "Sell Limit فوق السعر الحالي، لكن حدود السعر لا تتنبأ باتجاه الحركة التالية."
    ),
    quiz: {
      question: l("Which order waits for the price to rise from 1.1000 to sell at 1.1020?", "أي أمر ينتظر صعود السعر من 1.1000 للبيع عند 1.1020؟"),
      options: [
        l("Sell Limit", "Sell Limit"),
        l("Buy Limit", "Buy Limit"),
        l("Sell Stop", "Sell Stop"),
      ],
      answer: 0,
      explanation: l(
        "Sell Limit sets a sell limit above the current market, unlike Sell Stop, which waits for a drop to a lower level.",
        "Sell Limit يضع حدًا للبيع أعلى السوق الحالي، بخلاف Sell Stop الذي ينتظر هبوطًا إلى مستوى أدنى."
      ),
    },
  },
  {
    id: "buy-stop", module: "orders", minutes: 3, workshop: "orders",
    tags: ["buy stop", "اختراق", "وقف شراء", "breakout", "stop order"],
    title: l("Buy Stop: buying above the price", "Buy Stop: الشراء فوق السعر"),
    subtitle: l("A rise condition that triggers the order", "شرط صعود لتفعيل الطلب"),
    definition: l(
      "A Buy Stop order is placed above the current buy price. When the trigger condition is reached, it becomes executable according to the order type and broker policy; a regular stop order often turns into a market order.",
      "أمر Buy Stop يوضع فوق سعر الشراء الحالي. عند بلوغ شرط التفعيل يصبح قابلًا للتنفيذ وفق نوع الأمر وسياسة الوسيط؛ كثيرًا ما يتحول أمر الوقف العادي إلى أمر سوق."
    ),
    example: l(
      "The simplified price is 1.1000, and the Buy Stop is at 1.1020. A rise to that level triggers the condition, and the fill may be at 1.1020 or a different price if the market moves fast.",
      "السعر المبسط 1.1000، وBuy Stop عند 1.1020. الصعود إلى المستوى يفعّل الشرط، وقد يكون التنفيذ عند 1.1020 أو سعر مختلف إذا تحرك السوق سريعًا."
    ),
    warning: l(
      "Triggering does not guarantee the breakout will continue, and there may be slippage or a false breakout. Do not confuse Stop with Stop Limit.",
      "التفعيل لا يضمن الاختراق المستمر، وقد يكون هناك انزلاق أو اختراق كاذب. لا تخلط بين Stop وStop Limit."
    ),
    takeaway: l(
      "Buy Stop sits above the market; the trigger price is not necessarily the fill price.",
      "Buy Stop أعلى السوق؛ سعر التفعيل ليس بالضرورة سعر التنفيذ."
    ),
    quiz: {
      question: l("A Buy Stop at 1.1020 with the market at 1.1000 is waiting for…", "Buy Stop عند 1.1020 والسوق 1.1000 ينتظر…"),
      options: [
        l("A drop to 1.0980", "هبوطًا إلى 1.0980"),
        l("A rise to the trigger condition", "صعودًا إلى شرط التفعيل"),
        l("Only the daily close", "إغلاق اليوم فقط"),
      ],
      answer: 1,
      explanation: l(
        "In this model, the buy stop order waits for the price to rise to the set level.",
        "أمر وقف الشراء في هذا النموذج ينتظر وصول السعر صعودًا إلى المستوى المحدد."
      ),
    },
  },
  {
    id: "sell-stop", module: "orders", minutes: 3, workshop: "orders",
    tags: ["sell stop", "كسر", "وقف بيع", "breakdown", "stop order"],
    title: l("Sell Stop: selling below the price", "Sell Stop: البيع أسفل السعر"),
    subtitle: l("A drop condition that triggers the order", "شرط هبوط لتفعيل الطلب"),
    definition: l(
      "A Sell Stop order is placed below the current sell price and waits for the price to drop to the trigger condition. Once triggered, execution depends on the order type and on market and broker conditions.",
      "أمر Sell Stop يوضع أسفل سعر البيع الحالي، وينتظر الهبوط إلى شرط التفعيل. بعد التفعيل يخضع التنفيذ لنوع الأمر وشروط السوق والوسيط."
    ),
    example: l(
      "The simplified price is 1.1000, and the Sell Stop is at 1.0980. When the price drops to that level or past it, the condition is triggered; in a gap, the sell may fill at a lower price.",
      "السعر المبسط 1.1000، وSell Stop عند 1.0980. عندما يهبط السعر إلى المستوى أو يتجاوزه، يتفعّل الشرط؛ في فجوة قد ينفذ البيع بسعر أدنى."
    ),
    warning: l(
      "Falling through a line does not guarantee the trend will continue. The market may bounce back quickly, and slippage may increase when liquidity is weak.",
      "الهبوط عبر خط لا يضمن استمرار الاتجاه. قد يعود السوق سريعًا، كما قد يزيد الانزلاق في ظروف السيولة الضعيفة."
    ),
    takeaway: l(
      "Sell Stop sits below the market, while Sell Limit sits above it.",
      "Sell Stop تحت السوق، مقابل Sell Limit فوقه."
    ),
    quiz: {
      question: l("Which sell order suits a condition of the price falling from 1.1000 to 1.0980?", "أي طلب بيع يناسب شرط هبوط السعر من 1.1000 إلى 1.0980؟"),
      options: [
        l("Sell Limit", "Sell Limit"),
        l("Buy Stop", "Buy Stop"),
        l("Sell Stop", "Sell Stop"),
      ],
      answer: 2,
      explanation: l(
        "Sell Stop waits for the price to fall to a lower level. Sell Limit waits for it to rise to a higher limit.",
        "Sell Stop ينتظر انخفاض السعر إلى مستوى أدنى. Sell Limit ينتظر ارتفاعه إلى حد أعلى."
      ),
    },
  },
  {
    id: "sl-tp", module: "orders", minutes: 4, workshop: "orders",
    tags: ["وقف خسارة", "جني ربح", "sl", "tp", "stop loss", "take profit"],
    title: l("Stop Loss and Take Profit", "وقف الخسارة وجني الربح"),
    subtitle: l("A plan for exiting, not a shield against every loss", "خطة للخروج، لا درع ضد كل خسارة"),
    definition: l(
      "A Stop Loss (SL) sets a condition for exiting when the price moves against you, and a Take Profit (TP) sets an exit target when it moves in your favor. In a typical buy, the stop is below the entry and the target is above it; the opposite is true for a sell.",
      "وقف الخسارة SL يحدد شرطًا للخروج عند حركة عكس الاتجاه، وجني الربح TP يحدد هدف خروج عند حركة لصالحه. في شراء نموذجي يكون الوقف أدنى الدخول والهدف أعلاه؛ والعكس في البيع."
    ),
    example: l(
      "A hypothetical EUR/USD buy at 1.1000, with a stop at 1.0980 and a target at 1.1040: the distance to the stop is 20 pips and to the target 40 pips, a planned reward-to-risk ratio of 2:1 before costs.",
      "شراء افتراضي EUR/USD عند 1.1000، وقف 1.0980 وهدف 1.1040: المسافة إلى الوقف 20 نقطة وإلى الهدف 40 نقطة، بنسبة عائد إلى مخاطرة مخططة 2:1 قبل التكاليف."
    ),
    warning: l(
      "A regular Stop Loss does not guarantee the price; gaps and slippage can affect it. And a 2:1 ratio does not mean a strategy is profitable unless you know how often each result happens and what the costs are.",
      "وقف الخسارة العادي لا يضمن السعر؛ قد يتأثر بالفجوات والانزلاق. ونسبة 2:1 لا تعني أن الاستراتيجية مربحة دون معرفة تكرار النتائج والتكاليف."
    ),
    takeaway: l(
      "Decide your exit logic and size before entering, and know whether your stop is regular or guaranteed under special terms.",
      "حدد منطق الخروج والحجم قبل الدخول، وافهم هل الوقف عادي أم مضمون بشروط خاصة."
    ),
    quiz: {
      question: l("Does a regular Stop Loss guarantee the money limit of your loss?", "هل وقف الخسارة العادي يضمن الحد النقدي للخسارة؟"),
      options: [
        l("No; slippage, gaps, and costs can affect it", "لا؛ قد يتأثر بالانزلاق والفجوات والتكاليف"),
        l("Yes, in every market", "نعم في كل الأسواق"),
        l("Yes, as soon as you set a profit target", "نعم بمجرد وضع هدف ربح"),
      ],
      answer: 0,
      explanation: l(
        "A regular stop sets an execution condition, not a guaranteed price. In a fast market, the loss can be bigger than planned.",
        "الوقف العادي يحدد شرط تنفيذ لا ضمان سعر. قد تتجاوز الخسارة القيمة المخططة في سوق سريع."
      ),
    },
  },
  {
    id: "candles", module: "charts", minutes: 4, workshop: "candles",
    tags: ["شموع", "افتتاح", "إغلاق", "candlestick", "ohlc", "candles", "open", "close"],
    title: l("Read the candle from the inside", "اقرأ الشمعة من الداخل"),
    subtitle: l("Open, close, high, and low", "الافتتاح والإغلاق والأعلى والأدنى"),
    definition: l(
      "Each candle sums up one period of time with four prices: Open, High, Low, and Close. The body runs between the open and the close, and the wicks (shadows) stretch to the high and the low.",
      "كل شمعة تلخص فترة زمنية واحدة بأربعة أسعار: الافتتاح Open، الأعلى High، الأدنى Low، والإغلاق Close. الجسم بين الافتتاح والإغلاق، والظلال تمتد إلى الأعلى والأدنى."
    ),
    example: l(
      "Open 1.1000, high 1.1030, low 1.0990, close 1.1020: a bullish (rising) candle, because the close is above the open. The full range is 40 pips, and the body is 20 pips.",
      "افتتاح 1.1000، أعلى 1.1030، أدنى 1.0990، إغلاق 1.1020: شمعة صاعدة لأن الإغلاق أعلى من الافتتاح. المدى الكامل 40 نقطة، والجسم 20 نقطة."
    ),
    warning: l(
      "A candle's color does not guarantee the next candle. The timeframe and the price source affect how candles look, and OHLC does not show the order of every move inside the candle.",
      "لون الشمعة لا يضمن الشمعة التالية. الإطار الزمني ومصدر الأسعار يؤثران في شكل الشموع، ولا يكشف OHLC ترتيب كل الحركات داخلها."
    ),
    takeaway: l(
      "Understand the four data points first, before memorizing the names of candle patterns.",
      "افهم البيانات الأربعة أولًا، قبل حفظ أسماء أنماط الشموع."
    ),
    quiz: {
      question: l("What does the body of a candle show?", "ماذا يصف جسم الشمعة؟"),
      options: [
        l("The distance between the highest and lowest price", "المسافة بين أعلى وأدنى سعر"),
        l("The distance between the open and the close", "المسافة بين الافتتاح والإغلاق"),
        l("Always the trading volume", "حجم التداول دائمًا"),
      ],
      answer: 1,
      explanation: l(
        "The body connects the open to the close, while the range between the high and the low includes the body and the wicks.",
        "الجسم يربط الافتتاح بالإغلاق، بينما المدى بين أعلى وأدنى سعر يشمل الجسم والظلال."
      ),
    },
  },
  {
    id: "regimes", module: "charts", minutes: 4, workshop: "candles",
    tags: ["اتجاه", "نطاق", "تذبذب", "تقلب", "trend", "range", "volatility"],
    title: l("Trend, range, or volatility?", "اتجاه أم نطاق أم تقلب؟"),
    subtitle: l("Context before the signal", "السياق قبل الإشارة"),
    definition: l(
      "Price may move in an uptrend or a downtrend, or back and forth inside a repeating range. Volatility is how much and how fast the price changes, not its direction. These are rough descriptions that change over time and with the timeframe you use.",
      "قد يتحرك السعر في اتجاه صاعد أو هابط، أو داخل نطاق متكرر. التقلب هو مقدار وسرعة تغير السعر، وليس اتجاهه. هذه أوصاف تقريبية تتغير عبر الزمن والإطار المستخدم."
    ),
    example: l(
      "A series of higher highs and higher lows may describe an uptrend. Price moving back and forth between 1.0950 and 1.1050 may describe a range, until the price breaks out of it or the behavior changes.",
      "قمم وقيعان أعلى متتالية قد تصف اتجاهًا صاعدًا. تكرار الحركة بين 1.0950 و1.1050 قد يصف نطاقًا، إلى أن يخرج السعر منه أو يتغير السلوك."
    ),
    warning: l(
      "Labeling the market looking back is easier than labeling it live. What looks like a trend on the hourly chart may be a small move inside a daily range.",
      "التصنيف بأثر رجعي أسهل من التصنيف الحي. ما يبدو اتجاهًا على الساعة قد يكون حركة صغيرة داخل نطاق يومي."
    ),
    takeaway: l(
      "Ask about the timeframe, the context, and volatility before relying on any signal.",
      "اسأل عن الإطار والسياق والتقلب قبل الاعتماد على أي إشارة."
    ),
    quiz: {
      question: l("Does high volatility mean an uptrend?", "هل التقلب المرتفع يعني اتجاهًا صاعدًا؟"),
      options: [
        l("Yes, always", "نعم دائمًا"),
        l("Yes, with every green candle", "نعم مع كل شمعة خضراء"),
        l("No; it describes the size of the move, not its direction", "لا؛ يصف حجم الحركة لا اتجاهها"),
      ],
      answer: 2,
      explanation: l(
        "Volatility can be high during a rise, a fall, or back-and-forth movement inside a range.",
        "قد يكون التقلب مرتفعًا أثناء صعود أو هبوط أو حركة متناوبة داخل نطاق."
      ),
    },
  },
  {
    id: "moving-average", module: "charts", minutes: 4, workshop: "candles",
    tags: ["متوسط", "sma", "ema", "مؤشر", "moving average", "indicator"],
    title: l("The moving average", "المتوسط المتحرك"),
    subtitle: l("A summary of price, not knowledge of the future", "تلخيص للسعر، لا معرفة للمستقبل"),
    definition: l(
      "A moving average smooths a series of prices over a time window. SMA is the simple average of the last few prices, and EMA gives more weight to recent data. Both are based on the past and lag behind the move.",
      "المتوسط المتحرك ينعّم سلسلة الأسعار عبر نافذة زمنية. SMA هو المتوسط الحسابي لآخر عدد من الأسعار، وEMA يعطي وزنًا أكبر للبيانات الحديثة. كلاهما يعتمد على الماضي ويتأخر عن الحركة."
    ),
    example: l(
      "Closes of 1.1000, 1.1010, and 1.1020 give a 3-period simple average of 1.1010. When a new close arrives, the oldest one drops out of the calculation window.",
      "إغلاقات 1.1000 و1.1010 و1.1020 تعطي متوسطًا بسيطًا لثلاث فترات = 1.1010. عند وصول إغلاق جديد، يخرج الأقدم من نافذة الحساب."
    ),
    warning: l(
      "A moving average crossover does not guarantee a trend. Sideways markets can produce repeated losing signals, and the settings you pick may not work on new data.",
      "تقاطع المتوسطات ليس ضمان اتجاه. الأسواق العرضية قد تنتج إشارات متكررة وخاسرة، والمعلمات المختارة قد لا تعمم على بيانات جديدة."
    ),
    takeaway: l(
      "Use the average to understand context, and test clear rules instead of explaining the line after the move.",
      "استخدم المتوسط لفهم السياق، واختبر قواعد واضحة بدل تفسير الخط بعد الحركة."
    ),
    quiz: {
      question: l("Why does the moving average lag behind the price?", "لماذا يتأخر المتوسط المتحرك عن السعر؟"),
      options: [
        l("Because it is calculated from past data", "لأنه يحسب من بيانات سابقة"),
        l("Because it knows the next close", "لأنه يعرف الإغلاق القادم"),
        l("Because it prevents volatility", "لأنه يمنع التقلب"),
      ],
      answer: 0,
      explanation: l(
        "The indicator sums up prices that have already happened. Smoothing the move reduces noise, but it comes with a delay.",
        "المؤشر يلخص أسعارًا حدثت بالفعل. تنعيم الحركة يقلل الضوضاء لكنه يأتي بتأخر."
      ),
    },
  },
  {
    id: "rsi", module: "charts", minutes: 4, workshop: "candles",
    tags: ["rsi", "مؤشر", "زخم", "تشبع", "indicator", "momentum", "overbought"],
    title: l("RSI: reading momentum carefully", "RSI: قراءة الزخم بحذر"),
    subtitle: l("A relative measure, not a buy or sell button", "مقياس نسبي، لا زر شراء أو بيع"),
    definition: l(
      "The Relative Strength Index (RSI) sums up the momentum (strength) of price changes on a scale from 0 to 100. Levels like 70 and 30 are commonly used to describe high or low momentum, but they are not laws of reversal.",
      "مؤشر القوة النسبية RSI يلخص زخم التغيرات في مقياس من 0 إلى 100. مستويات مثل 70 و30 شائعة لوصف زخم مرتفع أو منخفض، لكنها ليست قوانين للانعكاس."
    ),
    example: l(
      "An RSI at 75 may come with a strong uptrend and stay high for a while. The number alone is not enough to conclude that the price will fall in the next candle.",
      "RSI عند 75 قد يصاحب اتجاهًا صاعدًا قويًا ويظل مرتفعًا فترة. لا يكفي الرقم وحده لاستنتاج أن السعر سينخفض في الشمعة القادمة."
    ),
    warning: l(
      "Stacking several similar indicators does not create independent evidence; many of them come from the same price. Many signals can raise your confidence without raising the quality.",
      "تكديس عدة مؤشرات متشابهة لا يصنع دليلًا مستقلًا؛ كثير منها مشتق من السعر نفسه. الإشارات الكثيرة قد تزيد الثقة دون زيادة الجودة."
    ),
    takeaway: l(
      "Read RSI together with the context, and do not treat \"overbought\" as meaning you must sell.",
      "اقرأ RSI مع السياق، ولا تساوِ «تشبع شراء» بوجوب البيع."
    ),
    quiz: {
      question: l("RSI above 70 means…", "RSI فوق 70 يعني…"),
      options: [
        l("A certain crash", "انهيارًا مؤكدًا"),
        l("High momentum depending on the settings, not a guaranteed reversal", "زخمًا مرتفعًا حسب الإعداد، لا انعكاسًا مضمونًا"),
        l("Guaranteed profit from selling", "ربحًا مضمونًا للبيع"),
      ],
      answer: 1,
      explanation: l(
        "The indicator can stay high in a strong trend. The reading describes momentum and is not a guarantee of what will happen.",
        "يمكن للمؤشر أن يبقى مرتفعًا في اتجاه قوي. القراءة وصف للزخم وليست ضمانًا لما سيحدث."
      ),
    },
  },
  {
    id: "position-risk", module: "risk", minutes: 4, workshop: "pips",
    tags: ["مخاطرة", "حجم", "وقف", "نسبة", "risk", "position size", "stop", "percent"],
    title: l("Risk starts with the trade size", "المخاطرة تبدأ من حجم الصفقة"),
    subtitle: l("Start with a planned loss, not a hoped-for profit", "ابدأ بخسارة مخططة، لا ربح مرغوب"),
    definition: l(
      "In a simplified model, risk budget = account equity × a chosen percentage, then size = risk budget ÷ (stop distance in pips × pip value per unit of size). Add costs and the chance of slippage to your plan.",
      "في نموذج مبسط، ميزانية الخطر = حقوق الحساب × نسبة مختارة، ثم الحجم = ميزانية الخطر ÷ (مسافة الوقف بالنقاط × قيمة النقطة لكل وحدة حجم). أضف التكاليف واحتمال الانزلاق إلى التخطيط."
    ),
    example: l(
      "Equity of 1,000 dollars and a learning budget of 1% means 10 dollars. With a 20-pip stop, the planned pip value is 0.50 dollars; that is about 5,000 units of EUR/USD with a dollar account, before costs.",
      "حقوق 1,000 دولار وميزانية تعليمية 1% تعني 10 دولارات. مع وقف 20 نقطة، تكون قيمة النقطة المخططة 0.50 دولار؛ نحو 5,000 وحدة EUR/USD بحساب دولاري قبل التكاليف."
    ),
    warning: l(
      "1% is an example, not a recommendation, and the stop does not guarantee your maximum loss. Several trades tied to the dollar can add up to one single risk, even if they look like different pairs.",
      "1% مثال لا توصية، والوقف لا يضمن الخسارة القصوى. عدة صفقات مرتبطة بالدولار قد تجمع خطرًا واحدًا حتى لو بدت أزواجًا مختلفة."
    ),
    takeaway: l(
      "Trade size follows your risk and stop distance, not the limit that leverage allows.",
      "حجم الصفقة يتبع الخطر ومسافة الوقف، لا الحد الذي تتيحه الرافعة."
    ),
    quiz: {
      question: l("Equity of 2,000 dollars and a learning risk budget of 0.5% means…", "حقوق 2,000 دولار وميزانية خطر تعليمية 0.5% تعني…"),
      options: [
        l("100 dollars", "100 دولار"),
        l("50 dollars", "50 دولارًا"),
        l("10 dollars", "10 دولارات"),
      ],
      answer: 2,
      explanation: l(
        "2,000 × 0.005 = 10 dollars as a planned budget; the actual loss may differ because of execution and costs.",
        "2,000 × 0.005 = 10 دولارات كميزانية مخططة؛ وقد تختلف الخسارة الفعلية مع التنفيذ والتكاليف."
      ),
    },
  },
  {
    id: "backtesting", module: "risk", minutes: 4, workshop: "candles",
    tags: ["اختبار", "باك تست", "backtest", "تجريبي", "backtesting", "demo", "testing"],
    title: l("Historical and demo testing", "الاختبار التاريخي والتجريبي"),
    subtitle: l("Test the rule, not the story", "اختبر القاعدة لا القصة"),
    definition: l(
      "Historical testing (backtesting) applies set rules to past data. Keep the data you used to build the idea separate from the data you use to judge it, include the spread, commissions, financing, and realistic slippage as much as possible, and then try running it on a demo account.",
      "الاختبار التاريخي يطبق قواعد محددة على بيانات ماضية. افصل بيانات بناء الفكرة عن بيانات تقييمها، وأدخل السبريد والعمولات والتمويل والانزلاق الواقعي قدر الإمكان، ثم اختبر تشغيلها تجريبيًا."
    ),
    example: l(
      "Instead of tweaking the moving average until the results look nice over one year, fix the rule and then test it on a period you did not use for development, while recording the number of trades, the drawdown (the drop from a peak), and the costs.",
      "بدل تعديل المتوسط حتى تبدو النتائج جميلة على سنة واحدة، ثبت القاعدة ثم اختبرها على فترة لم تستخدمها للتطوير، مع تسجيل عدد الصفقات والتراجع والتكاليف."
    ),
    warning: l(
      "Past performance does not guarantee the future. A demo account may differ from a real one in execution, liquidity, and how you behave emotionally, and a poor test can give false confidence.",
      "الأداء الماضي لا يضمن المستقبل. الحساب التجريبي قد يختلف عن الحقيقي في التنفيذ والسيولة والسلوك النفسي، والاختبار الرديء قد يعطي ثقة زائفة."
    ),
    takeaway: l(
      "A clear rule + separate data + realistic costs is better than a hand-picked winning chart.",
      "قاعدة واضحة + بيانات منفصلة + تكاليف واقعية أفضل من رسم ناجح مختار."
    ),
    quiz: {
      question: l("Which step reduces overfitting to the past?", "ما الخطوة التي تقلل المبالغة في ملاءمة الماضي؟"),
      options: [
        l("Judging on data that was not used to build the rule", "التقييم على بيانات لم تُستخدم لبناء القاعدة"),
        l("Deleting all losing trades", "حذف كل الصفقات الخاسرة"),
        l("Ignoring the spread", "تجاهل السبريد"),
      ],
      answer: 0,
      explanation: l(
        "Separate data helps test whether the rule holds up more generally, but it does not guarantee future performance.",
        "البيانات المنفصلة تساعد في اختبار قابلية التعميم، لكنها لا تمنح ضمانًا للأداء المستقبلي."
      ),
    },
  },
  {
    id: "bias", module: "risk", minutes: 4, workshop: "candles",
    tags: ["تحيز", "تسرب", "انتقاء", "overfitting", "bias", "look-ahead", "cherry-picking"],
    title: l("Biases that spoil a test", "التحيزات التي تفسد الاختبار"),
    subtitle: l("Do not give the past knowledge of the future", "لا تمنح الماضي معرفة المستقبل"),
    definition: l(
      "Look-ahead bias happens when you use information that was not available at the time of the decision. Cherry-picking shows the successful examples and hides the rest. Trying many settings until one works can be overfitting.",
      "تحيز النظر للمستقبل يحدث عندما تستخدم معلومات لم تكن متاحة وقت القرار. وانتقاء النتائج يعرض الأمثلة الناجحة ويخفي غيرها. كثرة تجربة الإعدادات حتى ينجح أحدها قد تكون إفراطًا في الملاءمة."
    ),
    example: l(
      "Using the day's high to decide on a trade at the start of the day leaks future information. In the same way, testing dozens of rules and then showing only the winner hides the effect of all those tries.",
      "استخدام أعلى سعر لليوم لتحديد صفقة عند بداية اليوم يسرّب معلومة مستقبلية. وكذلك تقييم عشرات القواعد ثم عرض الفائزة فقط يخفي أثر التجارب المتعددة."
    ),
    warning: l(
      "A very high result may be a sign of an error in the data or the logic, not an exceptional discovery. Check the timing of the signals and how they are executed.",
      "نتيجة مرتفعة جدًا قد تكون علامة خطأ في البيانات أو المنطق، لا اكتشافًا استثنائيًا. راجع توقيت الإشارات وطريقة التنفيذ."
    ),
    takeaway: l(
      "Always ask: was this information really available at the moment of the decision?",
      "اسأل دائمًا: هل كانت هذه المعلومة متاحة فعلًا لحظة اتخاذ القرار؟"
    ),
    quiz: {
      question: l("Knowing the day's close to make a decision at the start of the day is…", "معرفة إغلاق اليوم لاتخاذ قرار في بدايته هي…"),
      options: [
        l("Risk management", "إدارة مخاطر"),
        l("Look-ahead bias", "تحيز نظر للمستقبل"),
        l("Independent confirmation", "تأكيد مستقل"),
      ],
      answer: 1,
      explanation: l(
        "The close was not known at the start of the day; using it makes the test unrepresentative of the decision that was possible at the time.",
        "الإغلاق لم يكن معروفًا في بداية اليوم؛ استخدامه يجعل الاختبار غير ممثل للقرار الممكن في وقته."
      ),
    },
  },
  {
    id: "psychology", module: "risk", minutes: 4, workshop: "margin",
    tags: ["نفسية", "انضباط", "خطة", "انتقام", "fomo", "psychology", "discipline", "plan", "revenge trading"],
    title: l("A plan, a journal, and a calm decision", "خطة وسجل وقرار هادئ"),
    subtitle: l("Discipline does not remove the chance of a loss", "الانضباط لا يلغي احتمال الخسارة"),
    definition: l(
      "A plan sets when you make a decision and when you hold back, how much exposure you take, and your limits for stopping and reviewing. Record each decision, its reasons, the result, and the cost, then review whether you followed the rules, not just the profit.",
      "الخطة تحدد متى تتخذ قرارًا ومتى تمتنع، وحجم التعرض وحدود التوقف والمراجعة. سجل القرار وأسبابه والنتيجة والتكلفة، ثم راجع الالتزام بالقواعد، لا الربح وحده."
    ),
    example: l(
      "After two losses, a hypothetical plan says to stop and review instead of doubling the size to win the loss back. A good journal entry might say: I followed the plan and lost, instead of treating every loss as a mistake.",
      "بعد خسارتين، تنص خطة افتراضية على التوقف والمراجعة بدل مضاعفة الحجم لتعويض الخسارة. سجل جيد قد يقول: التزمت بالخطة وخسرت، بدل اعتبار كل خسارة خطأ."
    ),
    warning: l(
      "Chasing opportunities or trying to win losses back quickly can push you past your planned risk. If trading affects your sleep or money you need to live on, stop and seek suitable support.",
      "مطاردة الفرص أو محاولة التعويض بسرعة قد تدفع إلى تجاوز الخطر المخطط. إذا أثّر التداول في النوم أو المال الضروري للحياة، توقف واطلب دعمًا مناسبًا."
    ),
    takeaway: l(
      "Good learning may end with a decision not to trade. Do not risk money meant for basic needs.",
      "التعلم الجيد قد ينتهي بقرار عدم التداول. لا تخاطر بأموال الاحتياجات الأساسية."
    ),
    quiz: {
      question: l("After a loss, which behavior best fits a plan made in advance?", "بعد خسارة، ما السلوك الأكثر اتساقًا مع خطة مسبقة؟"),
      options: [
        l("Doubling the size right away", "مضاعفة الحجم فورًا"),
        l("Changing all the rules without reviewing", "تغيير كل القواعد دون مراجعة"),
        l("Reviewing whether you followed the plan and your stop limits before any decision", "مراجعة الالتزام وحدود التوقف قبل أي قرار"),
      ],
      answer: 2,
      explanation: l(
        "An organized review separates normal ups and downs in results from mistakes in the process, and it prevents emotional attempts to win losses back.",
        "المراجعة المنظمة تفصل بين تقلب النتائج وخطأ العملية، وتمنع محاولة التعويض الانفعالية."
      ),
    },
  },
];
