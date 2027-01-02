// Tours for the admin, in English and Arabic. Loaded only after sign-in.
// Button and page names in the Arabic text are the ones on the Arabic screens (src/pages/admin/ar.ts).
// Text only: edit freely, keep each `text` to one or two short sentences.
// Nothing here presses Save, Send or Delete: the tours only point and explain.
import type { TourDefinition, TourStep } from "./site-tour";

const tab = (id: string) => `/admin?tab=${id}`;

/** On phones the sidebar is a drawer: open it for the step, close it with its X afterwards. */
const inSidebar: Pick<TourStep, "reveal" | "conceal"> = {
  reveal: '[data-tour="admin-menu-button"]',
  conceal: '[data-tour="admin-menu-close"]',
};

export const adminTours: TourDefinition[] = [
  {
    id: "admin-start",
    path: tab("overview"),
    title: { en: "Admin in 2 minutes", ar: "الأساسيات في دقيقتين" },
    description: {
      en: "Where everything is, and what to check each day",
      ar: "أين تجد كل شيء، وماذا تراجع كل يوم",
    },
    steps: [
      {
        roles: ["owner"],
        title: { en: "Both sites, one place", ar: "الموقعان في مكان واحد" },
        text: {
          en: "Leads, content and notifications for the AI site and the trading site. Each site can also have an admin of its own.",
          ar: "العملاء والمحتوى والإشعارات لموقع الذكاء الاصطناعي وموقع التداول. ويمكن أن يكون لكل موقع مدير خاص به.",
        },
      },
      {
        roles: ["trading"],
        title: { en: "Welcome to the trading admin", ar: "أهلاً بك في إدارة موقع التداول" },
        text: {
          en: "You look after the trading site: its bots, customers, opportunities and leads. This takes about two minutes.",
          ar: "أنت مسؤول عن موقع التداول: البوتات والزبائن والفرص والعملاء الجدد. تستغرق الجولة نحو دقيقتين.",
        },
      },
      {
        roles: ["ai"],
        title: { en: "Welcome to the AI admin", ar: "أهلاً بك في إدارة موقع الذكاء الاصطناعي" },
        text: {
          en: "You look after the AI site: its services, prices, Instagram chats and leads. This takes about two minutes.",
          ar: "أنت مسؤول عن الموقع: الخدمات والأسعار ومحادثات إنستغرام والعملاء الجدد. تستغرق الجولة نحو دقيقتين.",
        },
      },
      {
        target: '[data-tour="admin-nav"]',
        ...inSidebar,
        title: { en: "Every job has its page", ar: "لكل عمل صفحته" },
        text: {
          en: "Sales holds leads and chats, and the site's group holds its content. Engage is email and notifications. System is settings and the log.",
          ar: "في «المبيعات» العملاء والمحادثات، وفي قسم الموقع محتواه. وفي «التواصل مع الناس» الإيميل والإشعارات، وفي «النظام» الإعدادات وسجل النشاط.",
        },
      },
      {
        target: '[data-tour="overview-stats"]',
        title: { en: "How the sites are doing", ar: "كيف حال الموقع؟" },
        text: {
          en: "Views, visitors, leads, chats, Orbex clicks and practice trades, each compared with the period before.",
          ar: "المشاهدات والزوار والعملاء والمحادثات وضغطات Orbex والصفقات التجريبية، وكل رقم مقارن بالفترة السابقة.",
        },
      },
      {
        target: '[data-tour="overview-conversion"]',
        title: { en: "Are visits turning into business?", ar: "هل تتحول الزيارات إلى عمل؟" },
        text: {
          en: "The share of visitors who sent a lead or clicked through to Orbex, and how many leads you've won.",
          ar: "نسبة الزوار الذين أرسلوا طلباً أو انتقلوا إلى Orbex، وعدد العملاء الذين كسبتهم.",
        },
      },
      {
        target: '[data-tour="overview-retention"]',
        title: { en: "Do people come back?", ar: "هل يعود الناس؟" },
        text: {
          en: "How many new visitors came again on another day, and how many came once and left. Paid ads have their own line.",
          ar: "كم زائراً جديداً عاد في يوم آخر، وكم جاء مرة وغادر. وللإعلانات الممولة سطر وحدها.",
        },
      },
      {
        target: '[data-tour="overview-latest-leads"]',
        title: { en: "Newest leads first", ar: "أحدث العملاء أولاً" },
        text: {
          en: "Click one to open it. A lead still marked New after a day also sends a reminder to your phone.",
          ar: "اضغط على أي عميل لفتحه. وإذا بقي في حالة «جديد» أكثر من يوم، يصلك تذكير على هاتفك.",
        },
      },
      {
        target: '[data-tour="admin-bell"]',
        title: { en: "Every alert lands here", ar: "كل التنبيهات هنا" },
        text: {
          en: "New leads, new chats and reminders. The number is how many you haven't read yet.",
          ar: "العملاء الجدد والمحادثات الجديدة والتذكيرات. والرقم هو عدد ما لم تقرأه بعد.",
        },
      },
      {
        target: '[data-tour="nav-leads"]',
        ...inSidebar,
        title: { en: "Start your day in Leads", ar: "ابدأ يومك من «العملاء»" },
        text: {
          en: "The number next to Leads is how many are still waiting for a reply.",
          ar: "هنا تجد العملاء الجدد. والرقم بجانب «العملاء» هو عدد من ينتظرون ردك.",
        },
      },
      {
        target: '[data-tour-start]',
        title: { en: "Every page has its own tour", ar: "لكل صفحة جولتها" },
        text: {
          en: "Press Tour whenever you need it: pick a job, or choose to have the page you are on explained.",
          ar: "اضغط «جولة» متى احتجت إليها: اختر عملاً، أو اطلب شرح الصفحة المفتوحة أمامك.",
        },
      },
    ],
  },
  {
    id: "admin-leads",
    path: tab("leads"),
    title: { en: "Leads and Algo chats", ar: "العملاء ومحادثات Algo" },
    description: {
      en: "Find a lead, follow it up, export the list",
      ar: "ابحث عن عميل، تابعه، ونزّل القائمة",
    },
    steps: [
      {
        target: '[data-tour="leads-search"]',
        title: { en: "Find any lead", ar: "ابحث عن أي عميل" },
        text: {
          en: "Search by name, phone, email, service or your own notes. Next to it, show only the AI or the trading site.",
          ar: "ابحث بالاسم أو الهاتف أو الإيميل أو الخدمة أو ملاحظاتك. وبجانب البحث، اعرض موقعاً واحداً فقط.",
        },
      },
      {
        target: '[data-tour="leads-status"]',
        title: { en: "Work through them by status", ar: "رتّب عملك حسب الحالة" },
        text: {
          en: "New, Contacted, Qualified, Won, Lost. Start with New; each tab shows how many leads it holds.",
          ar: "جديد، ثم تم التواصل، ثم مؤهل أي جدّي، ثم مكسوب أو خاسر. ابدأ بحالة «جديد»، وعلى كل حالة عدد عملائها.",
        },
      },
      {
        target: '[data-tour="leads-list"]',
        title: { en: "Open a lead to act on it", ar: "افتح العميل لتتابعه" },
        text: {
          en: "Change its status, keep private notes, or reach them by email, WhatsApp or phone in one click.",
          ar: "غيّر حالته، واكتب ملاحظات خاصة، وتواصل معه بالإيميل أو واتساب أو الهاتف بضغطة واحدة.",
        },
      },
      {
        target: '[data-tour="leads-export"]',
        title: { en: "Export to Excel", ar: "نزّل القائمة إلى Excel" },
        text: {
          en: "Downloads the leads you're looking at, with totals by status, site and service. Arabic stays intact.",
          ar: "ينزل ملف بالعملاء المعروضين أمامك، مع مجموعهم حسب الحالة والموقع والخدمة. والنص العربي يظهر سليماً.",
        },
      },
      {
        path: tab("chats"),
        target: '[data-tour="chats-search"]',
        title: { en: "Read what visitors asked Algo", ar: "اقرأ ما يسأله الزوار" },
        text: {
          en: "Search every conversation to spot common questions and hot leads, then open one to read it.",
          ar: "ابحث في كل محادثات Algo لتعرف الأسئلة المتكررة والعملاء المهتمين، ثم افتح أي محادثة لقراءتها.",
        },
      },
    ],
  },
  {
    id: "admin-instagram",
    path: tab("instagram"),
    title: { en: "The Instagram agent", ar: "وكيل إنستغرام" },
    description: {
      en: "Replies, approvals and connecting ManyChat",
      ar: "الردود والموافقة عليها وربط ManyChat",
    },
    steps: [
      {
        target: '[data-tour="ig-mode"]',
        title: { en: "Choose who presses send", ar: "من يضغط زر الإرسال؟" },
        text: {
          en: "Off: it stays quiet. Drafts: it writes and you approve each reply. Automatic: it answers by itself and calls you when a person is needed.",
          ar: "متوقف: الوكيل ساكت. مسودات: يكتب وأنت توافق على كل رد. تلقائي: يرد وحده، ويناديك عندما يحتاج الزبون إلى شخص.",
        },
      },
      {
        target: '[data-tour="ig-view"]',
        title: { en: "Chats, a test, and the setup", ar: "المحادثات والتجربة والإعداد" },
        text: {
          en: "Try it lets you talk to the agent like a customer; nothing reaches Instagram. Setup connects ManyChat and holds the facts the agent may use.",
          ar: "في «جرّبه» تحادث الوكيل كأنك زبون، ولا يصل شيء إلى إنستغرام. وفي «الإعداد» تربط ManyChat وتكتب المعلومات المسموح له باستخدامها.",
        },
      },
      {
        target: '[data-tour="ig-list"]',
        optional: true,
        title: { en: "Who needs you is at the top", ar: "من يحتاجك يظهر في الأعلى" },
        text: {
          en: "Drafts to approve and customers asking for a person come first. If you write a reply yourself, the agent pauses for that chat.",
          ar: "أولاً الردود التي تنتظر موافقتك والزبائن الذين طلبوا شخصاً. وإذا كتبت الرد بنفسك، يتوقف الوكيل في تلك المحادثة.",
        },
      },
    ],
  },
  {
    id: "admin-market",
    path: tab("opportunities"),
    title: { en: "Opportunities and market view", ar: "الفرص ونظرة السوق" },
    description: {
      en: "What the trading site says about the markets",
      ar: "ما يقوله موقع التداول عن الأسواق",
    },
    steps: [
      {
        target: '[data-tour="opps-check"]',
        title: { en: "The site looks for setups itself", ar: "الموقع يبحث عن الفرص وحده" },
        text: {
          en: "It checks 11 markets every hour and adds an opportunity when several profitable indicators agree. Check now runs it straight away.",
          ar: "يفحص 11 سوقاً كل ساعة، ويضيف فرصة عندما تتفق عدة مؤشرات رابحة. وزر «افحص الآن» يبدأ الفحص فوراً.",
        },
      },
      {
        target: '[data-tour="opps-list"]',
        optional: true,
        title: { en: "How each one ended", ar: "كيف انتهت كل فرصة" },
        text: {
          en: "Target, stop or time ran out: the result stays on the site either way. On an open one you can add a note, or close it at the last price.",
          ar: "وصلت إلى الهدف أو الوقف أو انتهى وقتها: تبقى النتيجة على الموقع في كل الأحوال. والفرصة المفتوحة يمكنك إضافة ملاحظة إليها أو إغلاقها بآخر سعر.",
        },
      },
      {
        target: '[data-tour="opps-add"]',
        title: { en: "Add your own setup", ar: "أضف فرصة من عندك" },
        text: {
          en: "Choose the market and side, write the entry, stop and target, and add a note in both languages. It goes on the site when you add it.",
          ar: "اختر السوق والاتجاه، واكتب سعر الدخول والوقف والهدف، وملاحظة باللغتين. تظهر على الموقع فور إضافتها.",
        },
      },
      {
        path: tab("market"),
        target: '[data-tour="brief-write"]',
        title: { en: "The daily market text", ar: "نص السوق اليومي" },
        text: {
          en: "Written twice a day from real prices. Press this for a fresh one. Below, you can edit any text or hide it from the site.",
          ar: "يُكتب مرتين في اليوم من أسعار حقيقية. اضغط هنا لنص جديد. وتحته يمكنك تعديل أي نص أو إخفاؤه عن الموقع.",
        },
      },
      {
        path: tab("market"),
        target: '[data-tour="brief-notes"]',
        title: { en: "Tell the AI what you know", ar: "أخبر الذكاء الاصطناعي بما تعرفه" },
        text: {
          en: "Write news or your opinion in any language, with an end date. The next market view and the Algo chat use it.",
          ar: "اكتب خبراً أو رأيك بأي لغة، مع تاريخ انتهاء. يستخدمه نص السوق القادم ومحادثة Algo.",
        },
      },
      {
        path: tab("catalog"),
        target: '[data-tour="catalog-add"]',
        title: { en: "Extra indicators", ar: "مؤشرات إضافية" },
        text: {
          en: "Add one from Orbex or your own, with a picture and a link. The tested indicators are on the site already.",
          ar: "أضف مؤشراً من Orbex أو من عندك، مع صورة ورابط. أما المؤشرات المختبرة فهي على الموقع أصلاً.",
        },
      },
      {
        path: tab("settings"),
        target: '[data-tour="settings-sections"]',
        title: { en: "By itself, or after your approval", ar: "وحده، أو بعد موافقتك" },
        text: {
          en: "Switch sections of the trading site on or off, and decide if new opportunities and market views wait for you.",
          ar: "شغّل أقسام موقع التداول أو أوقفها، وقرر هل تنتظر الفرص ونصوص السوق الجديدة موافقتك.",
        },
      },
    ],
  },
  {
    id: "admin-bots",
    path: tab("bots"),
    title: { en: "Bots, developers and customers", ar: "البوتات والمطورون والزبائن" },
    description: {
      en: "The Bot Vault, and who may use what",
      ar: "خزنة البوتات، ومن يحق له استخدام ماذا",
    },
    steps: [
      {
        target: '[data-tour="bots-add"]',
        title: { en: "Add a bot to the Bot Vault", ar: "أضف بوتاً إلى الموقع" },
        text: {
          en: "Fill in the name, platform and market and save. Then upload its file or its whole folder, and lock it to Orbex if you want.",
          ar: "اكتب الاسم والمنصة والسوق ثم احفظ. بعدها ارفع ملفه أو مجلده كاملاً، واقفله على Orbex إذا أردت.",
        },
      },
      {
        path: tab("customers"),
        target: '[data-tour="customers-search"]',
        title: { en: "Who has an account", ar: "من لديه حساب" },
        text: {
          en: "Open a person to give them a paid bot, take one back, or make a link for a new password.",
          ar: "افتح أي شخص لتعطيه بوتاً مدفوعاً، أو تسترجع بوتاً منه، أو تنشئ له رابطاً لكلمة مرور جديدة.",
        },
      },
      {
        path: tab("submissions"),
        target: '[data-tour="subs-kind"]',
        title: { en: "Bots and ideas people send", ar: "البوتات والأفكار التي تصلك" },
        text: {
          en: "Open a developer's bot to test it, send an offer, sign the agreement and record sales. Ideas you mark as Planned show on the site for votes.",
          ar: "افتح بوت المطوّر لتختبره وترسل عرضاً وتوقّع الاتفاقية وتسجّل المبيعات. والأفكار التي تضعها في حالة «مخطط لها» تظهر على الموقع للتصويت.",
        },
      },
      {
        path: tab("settings"),
        target: '[data-tour="settings-access"]',
        title: { en: "Codes for after the free days", ar: "رموز لما بعد الأيام المجانية" },
        text: {
          en: "Make a code when a client's free days are over. It opens the entry, stop and target in their browser for good. Each code is for one person.",
          ar: "أنشئ رمزاً عندما تنتهي أيام العميل المجانية. يفتح له الدخول والوقف والهدف في متصفحه دائماً. وكل رمز لشخص واحد.",
        },
      },
    ],
  },
  {
    id: "admin-research",
    path: tab("research"),
    title: { en: "Research: tested models", ar: "الدراسات: النماذج المختبرة" },
    description: {
      en: "Studies, private trials and your rules",
      ar: "الدراسات والتجارب الخاصة وقواعدك",
    },
    steps: [
      {
        target: '[data-tour="research-studies"]',
        optional: true,
        title: { en: "What was studied, and the verdict", ar: "ما الذي دُرس، وما النتيجة" },
        text: {
          en: "Each line is one indicator on one market. Details shows every timeframe and why it was refused. Most are refused, and that is normal.",
          ar: "كل سطر مؤشر واحد على سوق واحد. وفي «التفاصيل» ترى كل إطار زمني وسبب رفضه. معظمها يُرفض، وهذا طبيعي.",
        },
      },
      {
        // the buttons themselves, when a model is waiting
        target: () => document.querySelector('[data-tour="research-try"]') ?? document.querySelector('[data-tour="research-studies"]'),
        optional: true,
        title: { en: "Test it privately before you publish", ar: "جرّبه بشكل خاص قبل نشره" },
        text: {
          en: "A model that passed waits here. A private trial follows it on new prices that only the admin sees. Publish puts it on the visitors' page.",
          ar: "النموذج الناجح ينتظر هنا. التجربة الخاصة تتابعه على أسعار جديدة لا يراها إلا المدير. أما «نشر» فيضعه في صفحة الزوار.",
        },
      },
      {
        target: '[data-tour="research-trial"]',
        optional: true,
        wait: 1500,
        title: { en: "How the trials are doing", ar: "كيف تسير التجارب" },
        text: {
          en: "Finished trades, the total, and the average next to what the study expected. Signals lists each one. A handful of trades proves nothing yet.",
          ar: "الصفقات المنتهية ومجموعها، والمتوسط بجانب ما توقعته الدراسة. وفي «الإشارات» كل صفقة وحدها. وبضع صفقات لا تثبت شيئاً بعد.",
        },
      },
      {
        target: '[data-tour="research-hours"]',
        optional: true,
        title: { en: "Choose when it studies", ar: "اختر أوقات الدراسة" },
        text: {
          en: "Studies run by themselves. Let the engine decide, or give your own hours. The switch below it limits them to a part of the day.",
          ar: "الدراسات تعمل وحدها. اترك القرار للمحرك، أو حدد كل كم ساعة. والمفتاح الذي تحته يحصرها في جزء من اليوم.",
        },
      },
      {
        target: '[data-tour="research-auto"]',
        optional: true,
        title: { en: "Let trials start by themselves", ar: "دع التجارب تبدأ وحدها" },
        text: {
          en: "When this is on, a model that passes starts its private trial at once and you get a notification. Visitors still see nothing.",
          ar: "عندما يكون هذا المفتاح مفعّلاً، يبدأ النموذج الناجح تجربته الخاصة فوراً ويصلك تنبيه. ولا يرى الزوار شيئاً.",
        },
      },
      {
        target: '[data-tour="research-decisions"]',
        optional: true,
        title: { en: "Your rules decide what may pass", ar: "قواعدك تقرر ما ينجح" },
        text: {
          en: "Saving a change here studies everything again. Loosening a rule only to let a model pass makes the test worthless.",
          ar: "حفظ أي تغيير هنا يعيد دراسة كل شيء. وتخفيف قاعدة فقط لكي ينجح نموذج يجعل الاختبار بلا قيمة.",
        },
      },
    ],
  },
  {
    id: "admin-content",
    path: tab("services"),
    title: { en: "AI services and prices", ar: "خدمات الذكاء الاصطناعي وأسعارها" },
    description: {
      en: "Change what visitors see on the AI site",
      ar: "غيّر ما يراه الزوار على الموقع",
    },
    steps: [
      {
        path: tab("services"),
        target: '[data-tour="services-add"]',
        title: { en: "Add a new AI service", ar: "أضف خدمة جديدة" },
        text: {
          en: "It appears on its page after the built-in services, with a New tag for 30 days.",
          ar: "تظهر في صفحتها بعد الخدمات الأساسية، وعليها علامة New لمدة 30 يوماً.",
        },
      },
      {
        path: tab("prices"),
        target: '[data-tour="prices-group"]',
        title: { en: "Prices on the service cards", ar: "الأسعار على بطاقات الخدمات" },
        text: {
          en: "Write each price in English and Arabic. Nothing changes on the site until you press Save prices in the bar below.",
          ar: "اكتب كل سعر بالإنكليزية والعربية. لا يتغير شيء على الموقع حتى تضغط «حفظ الأسعار» في الشريط السفلي.",
        },
      },
      {
        path: tab("prices"),
        title: { en: "You decide what visitors hear", ar: "أنت تقرر ماذا يصل إلى الزوار" },
        text: {
          en: "After a new bot, service or price, a Tell your visitors? window offers a ready message. Nothing goes out unless you press Send.",
          ar: "بعد إضافة بوت أو خدمة أو سعر، تظهر نافذة فيها رسالة جاهزة لزوارك. ولا يُرسل شيء إلا إذا ضغطت «إرسال».",
        },
      },
    ],
  },
  {
    id: "admin-email",
    path: tab("email"),
    title: { en: "Email leads and clients", ar: "راسل العملاء بالإيميل" },
    description: {
      en: "Write, preview, test, send",
      ar: "اكتب، شاهد الشكل، جرّب، ثم أرسل",
    },
    steps: [
      {
        target: '[data-tour="email-tabs"]',
        title: { en: "Compose, or check History", ar: "اكتب، أو راجع ما أُرسل" },
        text: {
          en: "History lists every email sent and whether it went through.",
          ar: "في «كتابة» تكتب إيميلاً جديداً. وفي «السجل» كل إيميل أرسلته، وهل أُرسل بنجاح.",
        },
      },
      {
        target: '[data-tour="email-to"]',
        title: { en: "Choose who gets it", ar: "اختر من يستلمه" },
        text: {
          en: "Type addresses, or Pick from Leads. Each person gets their own copy.",
          ar: "اكتب العناوين، أو اخترها من العملاء بزر «اختر من العملاء». ويستلم كل شخص نسخته الخاصة.",
        },
      },
      {
        target: '[data-tour="email-preview"]',
        title: { en: "See it before they do", ar: "شاهده قبلهم" },
        text: {
          en: "The branded email, exactly as the first person on the list will see it.",
          ar: "هذا هو الإيميل بشكله النهائي، تماماً كما سيراه أول شخص في القائمة.",
        },
      },
      {
        target: '[data-tour="email-actions"]',
        title: { en: "Test first, then send", ar: "جرّب أولاً، ثم أرسل" },
        text: {
          en: "Send test to me puts one copy in the team inbox. Sending to the list asks you to confirm first.",
          ar: "زر «أرسل لي تجربة» يرسل نسخة واحدة إلى بريد الفريق. والإرسال إلى القائمة يطلب منك التأكيد أولاً.",
        },
      },
    ],
  },
  {
    id: "admin-notifications",
    path: tab("notifications"),
    title: { en: "Phone alerts and push messages", ar: "تنبيهات الهاتف ورسائل الزوار" },
    description: {
      en: "Alerts for you, messages for visitors",
      ar: "تنبيهات لك، ورسائل لزوار الموقع",
    },
    steps: [
      {
        target: '[data-tour="notif-device"]',
        title: { en: "Alerts on your phone", ar: "التنبيهات على هاتفك" },
        text: {
          en: "Turn them on once on each phone you use. On iPhone, add the admin to the Home Screen first.",
          ar: "شغّلها مرة واحدة على كل هاتف تستخدمه. وعلى iPhone أضف لوحة الإدارة إلى الشاشة الرئيسية أولاً.",
        },
      },
      {
        target: '[data-tour="notif-inbox"]',
        title: { en: "The inbox", ar: "صندوق التنبيهات" },
        text: {
          en: "Every alert is also kept here, even on devices where phone alerts are off.",
          ar: "كل تنبيه محفوظ هنا أيضاً، حتى على الأجهزة التي أوقفت فيها تنبيهات الهاتف.",
        },
      },
      {
        target: '[data-tour="notif-market"]',
        title: { en: "Market alerts run by themselves", ar: "تنبيهات السوق تعمل وحدها" },
        text: {
          en: "When bitcoin, ether or gold moves past its level, visitors who follow market moves get an alert. Set the levels or switch it off here.",
          ar: "عندما يتحرك بيتكوين أو إيثر أو الذهب أكثر من حدّه، يصل تنبيه إلى الزوار الذين يتابعون السوق. اضبط الحدود أو أوقفها من هنا.",
        },
      },
      {
        target: '[data-tour="notif-broadcast"]',
        title: { en: "Send a message to visitors", ar: "أرسل رسالة إلى الزوار" },
        text: {
          en: "Write it in English and Arabic, then pick the site and the page it opens. Each visitor gets their own language.",
          ar: "اكتبها بالإنكليزية والعربية، ثم اختر الموقع والصفحة التي تفتحها. ويستلمها كل زائر بلغته.",
        },
      },
    ],
  },
  {
    id: "admin-settings",
    path: tab("settings"),
    title: { en: "Settings, backups and activity", ar: "الإعدادات والنسخ الاحتياطي والسجل" },
    description: {
      en: "Links, contact details, AI limits, safety",
      ar: "الروابط ومعلومات التواصل وحدود الذكاء الاصطناعي والأمان",
    },
    steps: [
      {
        target: '[data-tour="settings-orbex"]',
        title: { en: "Your Orbex link", ar: "رابط Orbex الخاص بك" },
        text: {
          en: "Every Orbex button and logo on the site uses it. Leave it empty to use AlgoQuant's own link.",
          ar: "يستخدمه كل زر وشعار Orbex على الموقع. اتركه فارغاً لاستخدام رابط AlgoQuant نفسه.",
        },
      },
      {
        target: '[data-tour="settings-contact"]',
        title: { en: "Contact details", ar: "معلومات التواصل" },
        text: {
          en: "The WhatsApp number, email and Instagram that visitors see on both sites.",
          ar: "رقم واتساب والإيميل وإنستغرام كما يراها الزوار على الموقعين.",
        },
      },
      {
        target: '[data-tour="settings-ai"]',
        title: { en: "Keep AI costs in check", ar: "تحكّم بتكلفة الذكاء الاصطناعي" },
        text: {
          en: "Choose the model, the free questions per visitor, and the daily limit for AI replies.",
          ar: "اختر النموذج، وعدد الأسئلة المجانية لكل زائر، والحد اليومي لردود الذكاء الاصطناعي.",
        },
      },
      {
        target: '[data-tour="settings-save"]',
        title: { en: "Nothing changes until you save", ar: "لا يتغير شيء قبل الحفظ" },
        text: {
          en: "This bar tells you when there are unsaved changes. Press Save settings when you're done.",
          ar: "هذا الشريط يخبرك بوجود تغييرات غير محفوظة. اضغط «حفظ الإعدادات» عندما تنتهي.",
        },
      },
      {
        target: '[data-tour="settings-admins"]',
        roles: ["owner"],
        optional: true,
        title: { en: "One admin for each site", ar: "مدير لكل موقع" },
        text: {
          en: "Give the trading admin and the AI admin a username and password. Each signs in on their own site's address and sees only that site.",
          ar: "أعطِ مدير التداول ومدير موقع الذكاء الاصطناعي اسم مستخدم وكلمة مرور. كل واحد يدخل من عنوان موقعه ولا يرى غيره.",
        },
      },
      {
        target: '[data-tour="settings-backup"]',
        title: { en: "Keep a backup", ar: "احتفظ بنسخة احتياطية" },
        text: {
          en: "Download a full copy of the database before any big change.",
          ar: "نزّل نسخة كاملة من البيانات قبل أي تغيير كبير.",
        },
      },
      {
        target: '[data-tour="settings-security"]',
        title: { en: "Lost a phone?", ar: "ضاع هاتفك؟" },
        text: {
          en: "Sign out of all devices ends every admin session at once, this one included.",
          ar: "زر «تسجيل الخروج من كل الأجهزة» يُنهي كل جلسات الإدارة فوراً، ومنها هذه الجلسة.",
        },
      },
      {
        path: tab("activity"),
        target: '[data-tour="activity-list"]',
        title: { en: "Who did what", ar: "من فعل ماذا" },
        text: {
          en: "Sign-ins, failed sign-in attempts, and every change made in the admin.",
          ar: "عمليات تسجيل الدخول، والمحاولات الفاشلة، وكل تغيير حدث في لوحة الإدارة.",
        },
      },
    ],
  },
];
