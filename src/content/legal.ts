import { l, type L } from "../lib/i18n";

// Terms and Privacy Policy of the trading site. Every statement about data describes what the code really does:
// when a feature starts or stops storing something, change it here too.
// A working draft in plain language. Have a lawyer in the governing country read it.
// Changing the meaning of the terms: update LEGAL_UPDATED here and TERMS_VERSION in server/submissions.mjs.
export const LEGAL_UPDATED = "2026-12-25";
export type LegalSection = { h: L; p: L[] };
type Who = { entity: string; law: string; email: string };

export function termsSections({ entity, law, email }: Who): LegalSection[] {
  const we = entity ? l(`${entity} (“AlgoQuant”, “we”)`, `${entity} («AlgoQuant» أو «نحن»)`) : l("AlgoQuant (“we”)", "AlgoQuant («نحن»)");
  return [
    {
      h: l("1. Accepting these terms", "1. قبول الشروط"),
      p: [
        l(`These terms are an agreement between you and ${we.en}. They cover the AlgoQuant trading website and everything on it. If you don't agree with them, please don't use the site.`, `هذه الشروط اتفاق بينك وبين ${we.ar}، وتشمل موقع AlgoQuant للتداول وكل ما فيه. إذا كنت لا توافق عليها، يُرجى عدم استخدام الموقع.`),
        l("You must be at least 18 years old and allowed to use trading services where you live.", "يجب أن يكون عمرك 18 سنة على الأقل وأن يكون مسموحاً لك باستخدام خدمات التداول في مكان إقامتك."),
      ],
    },
    {
      h: l("2. Not investment advice", "2. ليست نصيحة استثمارية"),
      p: [
        l("Opportunities, indicator results, the market view, alerts, bots and answers from the Algo assistant are general information produced by software. They don't take your situation into account and are not a personal recommendation to buy or sell.", "الفرص ونتائج المؤشرات وفهم السوق والتنبيهات والبوتات وإجابات المساعد Algo معلومات عامة ينتجها برنامج. وهي لا تراعي وضعك الشخصي وليست توصية شخصية بالشراء أو البيع."),
        l("Every trading decision is yours, and so is its result.", "كل قرار تداول هو قرارك، ونتيجته عليك."),
      ],
    },
    {
      h: l("3. Risk of loss", "3. مخاطر الخسارة"),
      p: [
        l("CFDs, forex and crypto are complex and can lose money quickly because of leverage. You can lose all the money you put in. Only trade with money you can afford to lose.", "عقود الفروقات والعملات والكريبتو أدوات معقدة وقد تسبب خسارة سريعة بسبب الرافعة المالية. قد تخسر كل المال الذي وضعته. تداول فقط بمال تستطيع تحمّل خسارته."),
        l("Past or tested results don't guarantee future results. Prices can be late or wrong, and a bot or a connection can stop.", "النتائج السابقة أو المُختبرة لا تضمن النتائج المستقبلية. وقد تتأخر الأسعار أو تخطئ، وقد يتوقف بوت أو اتصال."),
      ],
    },
    {
      h: l("4. Orbex and other companies", "4. Orbex والشركات الأخرى"),
      p: [
        l("Orbex is a separate company with its own terms. Your account and your money are with Orbex, never with us. We may earn a commission when you open an account through our link, at no extra cost to you.", "Orbex شركة مستقلة لها شروطها الخاصة. حسابك وأموالك لدى Orbex وليس لدينا أبداً. وقد نحصل على عمولة عند فتح حساب عبر رابطنا، دون أي تكلفة إضافية عليك."),
        l("Charts and prices come from third parties such as TradingView, Binance, Yahoo Finance and gold-api.com. We don't guarantee that they are complete or always available.", "تأتي الشارتات والأسعار من جهات أخرى مثل TradingView وBinance وYahoo Finance وgold-api.com، ولا نضمن اكتمالها أو توفرها الدائم."),
      ],
    },
    {
      h: l("5. Bots and downloads", "5. البوتات والتنزيلات"),
      p: [
        l("A bot is licensed to you for your own use. Don't resell, share, decompile or republish it without written permission from its owner.", "يُرخَّص لك البوت لاستخدامك الشخصي. لا تُعِد بيعه أو مشاركته أو تفكيك شيفرته أو نشره دون إذن خطي من مالكه."),
        l("Some bots are locked: they open trades only on an account at Orbex, or at another broker we name on the bot's page, and only on the MetaTrader account numbers you add under your account here. To check this, the bot contacts our website every few hours while it runs. Don't try to remove or get around the lock.", "بعض البوتات مقفلة: لا تفتح صفقات إلا على حساب لدى Orbex أو لدى وسيط آخر نذكره في صفحة البوت، وعلى أرقام حسابات MetaTrader التي تضيفها في حسابك هنا فقط. وللتحقق من ذلك يتصل البوت بموقعنا كل بضع ساعات أثناء عمله. لا تحاول إزالة هذا القفل أو الالتفاف عليه."),
        l("Your right to use a bot can have an end date, and we can withdraw it if you break these terms. When it ends, or when our website can't be reached for a day, the bot stops opening new trades. Trades that are already open remain yours to manage.", "قد يكون لحقك في استخدام البوت تاريخ انتهاء، ويمكننا سحبه إذا خالفت هذه الشروط. وعند انتهائه، أو إذا تعذّر الوصول إلى موقعنا لمدة يوم، يتوقف البوت عن فتح صفقات جديدة. أما الصفقات المفتوحة فتبقى إدارتها مسؤوليتك."),
        l("Test every bot on a demo account first. Some bots are made by outside developers, and their page names them.", "جرّب كل بوت على حساب تجريبي أولاً. بعض البوتات من تطوير مطوّرين خارجيين، وتُذكر أسماؤهم في صفحتها."),
      ],
    },
    {
      h: l("6. Connecting MetaTrader 5", "6. ربط MetaTrader 5"),
      p: [
        l("If you connect your account, accepting an opportunity on the site sends an order to the connector running on your own computer. You are responsible for that account, for the limits you choose and for keeping your link key private. Disconnect at any time.", "إذا ربطت حسابك، فإن قبول فرصة على الموقع يرسل أمراً إلى برنامج الربط الذي يعمل على جهازك. أنت مسؤول عن هذا الحساب وعن الحدود التي تختارها وعن سرية مفتاح الربط. ويمكنك إلغاء الربط في أي وقت."),
        l("We never ask for your trading password. Don't give it to anyone who says they are from AlgoQuant.", "لا نطلب كلمة مرور حساب التداول أبداً. لا تعطها لأي شخص يقول إنه من AlgoQuant."),
      ],
    },
    {
      h: l("7. Ideas and bots you send us", "7. الأفكار والبوتات التي ترسلها"),
      p: [
        l("You keep what you own. By sending an idea, you let us use, build and publish it without payment. Don't send anything you want to keep secret.", "تحتفظ بملكية ما تملكه. وبإرسال فكرة فإنك تسمح لنا باستخدامها وبنائها ونشرها دون مقابل. لا ترسل ما تريد إبقاءه سراً."),
        l("By sending a bot for review, you confirm that it is yours or that you may offer it, that it holds no malicious code, and that its results are real. You let us test it, and nothing more: it is listed or sold only after both sides sign the Developer Agreement.", "بإرسال بوت للمراجعة فإنك تؤكد أنه ملكك أو يحق لك عرضه، وأنه خالٍ من الشيفرات الضارة، وأن نتائجه حقيقية. وتسمح لنا باختباره فقط: ولا يُعرض أو يُباع إلا بعد توقيع الطرفين على اتفاقية المطوّرين."),
        l("The Developer Agreement sets the share of each side, how sales are recorded and paid, and what happens when a customer introduced by AlgoQuant buys from the developer directly. If it differs from these terms, the Developer Agreement counts.", "تحدد اتفاقية المطوّرين حصة كل طرف، وطريقة تسجيل المبيعات ودفعها، وما يحدث إذا اشترى زبون عرّفته AlgoQuant على المطوّر منه مباشرة. وإذا اختلفت عن هذه الشروط فالمعتمد هو اتفاقية المطوّرين."),
      ],
    },
    {
      h: l("8. Electronic signatures", "8. التوقيع الإلكتروني"),
      p: [l("Where the site asks you to sign, you agree that an electronic signature has the same effect as a handwritten one, as far as the law allows, and that the signing record (text, fingerprint, time, IP address, device confirmation) can be used as evidence.", "عندما يطلب الموقع توقيعك، فإنك توافق على أن للتوقيع الإلكتروني أثر التوقيع بخط اليد بالقدر الذي يسمح به القانون، وعلى إمكان استخدام سجل التوقيع (النص وبصمته والوقت وعنوان IP وتأكيد الجهاز) كدليل.")],
    },
    {
      h: l("9. Fair use", "9. الاستخدام المقبول"),
      p: [l("Don't break or overload the site, copy its data in bulk, try to reach other people's data, upload malicious files, send false results, or use the site for anything illegal. We can block access or remove content when this happens.", "لا تعطّل الموقع أو تُثقل عليه، ولا تنسخ بياناته بكميات كبيرة، ولا تحاول الوصول إلى بيانات الآخرين، ولا ترفع ملفات ضارة، ولا ترسل نتائج كاذبة، ولا تستخدم الموقع لأي أمر غير قانوني. ويحق لنا عند ذلك حجب الوصول أو إزالة المحتوى.")],
    },
    {
      h: l("10. Our responsibility", "10. مسؤوليتنا"),
      p: [l("The site is offered as it is. As far as the law allows, we are not responsible for trading losses, missed profit, late or wrong data, or services run by others. Nothing here removes responsibility that the law doesn't allow us to remove, such as for fraud.", "يُقدَّم الموقع كما هو. وبالقدر الذي يسمح به القانون، لسنا مسؤولين عن خسائر التداول أو الأرباح الفائتة أو البيانات المتأخرة أو الخاطئة أو الخدمات التي يديرها غيرنا. ولا يُلغي أي بند هنا مسؤولية لا يسمح القانون بإلغائها، مثل المسؤولية عن الاحتيال.")],
    },
    {
      h: l("11. Your account", "11. حسابك"),
      p: [
        l("You need an account to get bots, save favourites and set alerts. Browsing the site doesn't need one. Give a real email address that is yours, keep your password private, and tell us if you think someone else is using your account.", "تحتاج إلى حساب للحصول على البوتات وحفظ المفضلة وضبط التنبيهات، ولا تحتاج إليه لتصفح الموقع. استخدم بريداً إلكترونياً حقيقياً يخصك، وحافظ على سرية كلمة مرورك، وأخبرنا إذا ظننت أن شخصاً آخر يستخدم حسابك."),
        l("You can delete your account at any time on its page. Its favourites, alerts and access to bots end with it. We can block an account that breaks these terms.", "يمكنك حذف حسابك في أي وقت من صفحته، وتنتهي معه المفضلة والتنبيهات وإمكانية استخدام البوتات. ويحق لنا حظر الحساب الذي يخالف هذه الشروط."),
      ],
    },
    {
      h: l("12. Changes, law and contact", "12. التعديلات والقانون والتواصل"),
      p: [
        l("We may update these terms. The date at the top shows the latest version, and using the site after that means you accept it. If you have an account, we ask you to accept the new version there. Signed agreements don't change.", "قد نحدّث هذه الشروط. ويبيّن التاريخ في الأعلى آخر نسخة، واستخدام الموقع بعدها يعني قبولها. وإذا كان لديك حساب فسنطلب منك قبول النسخة الجديدة فيه. أما الاتفاقيات الموقّعة فلا تتغير."),
        ...(law ? [l(`These terms are governed by the laws of ${law}. Rules that protect you as a consumer where you live still apply.`, `تخضع هذه الشروط لقوانين ${law}، مع بقاء القواعد التي تحميك كمستهلك في مكان إقامتك سارية.`)] : []),
        l(`Questions or a complaint: ${email}.`, `للأسئلة أو الشكاوى: ${email}.`),
      ],
    },
  ];
}

export function privacySections({ entity, email }: Who): LegalSection[] {
  const who = entity || "AlgoQuant";
  return [
    {
      h: l("The short version", "باختصار"),
      p: [
        l("You can look around the site without an account. You need one only for bots, favourites and alerts. We don't sell your data. We never ask for or store trading passwords. Visitor statistics that can be linked to you are only collected if you press Accept.", "يمكنك تصفح الموقع دون حساب، ولا تحتاج إليه إلا للبوتات والمفضلة والتنبيهات. لا نبيع بياناتك. ولا نطلب كلمات مرور التداول ولا نخزنها أبداً. ولا نجمع إحصاءات زيارة يمكن ربطها بك إلا إذا ضغطت «موافق»."),
        l(`${who} is responsible for the data described here. Contact: ${email}.`, `${who} هي الجهة المسؤولة عن البيانات المذكورة هنا. للتواصل: ${email}.`),
      ],
    },
    {
      h: l("What we store, and why", "ماذا نخزّن ولماذا"),
      p: [
        l("Statistics: pages viewed and language. Only if you accept: a random visitor number, device type, country and the page you came from.", "الإحصاءات: الصفحات التي شوهدت واللغة. وعند موافقتك فقط: رقم زائر عشوائي، ونوع الجهاز، والبلد، والصفحة التي جئت منها."),
        l("Your account: name, email, language, when you joined and last visited, and which version of the terms you accepted, with the time and IP address. Your password is stored only in a scrambled form that we can't read back.", "حسابك: الاسم والبريد الإلكتروني واللغة وتاريخ الانضمام وآخر زيارة، ونسخة الشروط التي قبلتها مع الوقت وعنوان IP. ولا تُخزَّن كلمة مرورك إلا بصيغة مشفّرة لا يمكننا قراءتها."),
        l("My desk: your favourites, alerts and alert messages, tied to your account. A desk made before accounts existed is tied to a random cookie until you sign in.", "مساحتي: المفضلة والتنبيهات ورسائلها، مرتبطة بحسابك. أما المساحة التي أُنشئت قبل إضافة الحسابات فتبقى مرتبطة بملف كوكيز عشوائي حتى تسجّل الدخول."),
        l("Your bots: which bots you have, how often you downloaded them, and the MetaTrader account numbers you add. A locked bot sends us the account number, the broker and server name and whether the account is demo, so we can tell it whether it may run. It doesn't send your balance or your trades.", "بوتاتك: البوتات التي لديك وعدد مرات تنزيلها وأرقام حسابات MetaTrader التي تضيفها. ويرسل إلينا البوت المقفل رقم الحساب واسم الوسيط والسيرفر وما إذا كان الحساب تجريبياً، لنخبره هل يُسمح له بالعمل. ولا يرسل رصيدك ولا صفقاتك."),
        l("Notifications: the address your browser gives us for sending them, the language and the topics you follow.", "الإشعارات: العنوان الذي يعطينا إياه متصفحك لإرسالها، واللغة، والمواضيع التي تتابعها."),
        l("Algo chat: your messages and the answers, so the conversation makes sense and we can improve it. Please don't write passwords or card numbers there. To limit misuse, we count questions per IP address for 24 hours.", "محادثة Algo: رسائلك والإجابات، ليبقى للمحادثة سياق ولنتمكن من تحسينها. يُرجى عدم كتابة كلمات مرور أو أرقام بطاقات فيها. ولمنع إساءة الاستخدام نعدّ الأسئلة لكل عنوان IP خلال 24 ساعة."),
        l("Ideas and bots you send: your name, contact details, description, files, our conversation, test results and sales, together with the IP address and time when you accepted the terms.", "الأفكار والبوتات التي ترسلها: اسمك ووسائل تواصلك والوصف والملفات ومحادثتنا ونتائج الاختبار والمبيعات، مع عنوان IP ووقت قبولك الشروط."),
        l("Signed agreements: the text, your name and signature, the time, IP address, browser, confirmed email and the device confirmation. Face ID and fingerprint data never leave your device and never reach us.", "الاتفاقيات الموقّعة: النص واسمك وتوقيعك والوقت وعنوان IP والمتصفح والبريد المؤكَّد وتأكيد الجهاز. ولا تغادر بيانات Face ID أو البصمة جهازك ولا تصل إلينا أبداً."),
        l("MetaTrader link, if you use it: account number, server name, demo or real, balance, equity, and the orders you accepted with their results.", "ربط MetaTrader عند استخدامه: رقم الحساب واسم السيرفر ونوعه (تجريبي أو حقيقي) والرصيد والإكويتي، والأوامر التي قبلتها ونتائجها."),
      ],
    },
    {
      h: l("Cookies and browser storage", "الكوكيز وتخزين المتصفح"),
      p: [l("Needed for what you asked for: staying signed in (aq_a, up to 60 days), your desk (aq_p), the free question limit (aq_v), and your language, sound and cookie choices. Statistics use a visitor number only after you accept. TradingView charts are loaded from TradingView, which may set its own cookies.", "ضرورية لما طلبته: بقاؤك مسجّل الدخول (aq_a، حتى 60 يوماً)، ومساحتك (aq_p)، وحد الأسئلة المجانية (aq_v)، واختياراتك للغة والصوت والكوكيز. ولا تستخدم الإحصاءات رقم زائر إلا بعد موافقتك. وتُحمَّل شارتات TradingView من TradingView التي قد تضع كوكيز خاصة بها.")],
    },
    {
      h: l("Who else handles data", "من يعالج البيانات غيرنا"),
      p: [
        l("Our hosting and email providers; OpenRouter and the AI model behind it, for Algo chat messages; your browser's notification service (Google, Apple, Mozilla or Microsoft); TradingView, for charts. Orbex gets nothing from us about you: pressing an Orbex button opens their site with our partner number.", "مزوّدو الاستضافة والبريد لدينا؛ وOpenRouter ونموذج الذكاء الاصطناعي الذي يعمل خلفه لرسائل محادثة Algo؛ وخدمة الإشعارات في متصفحك (Google أو Apple أو Mozilla أو Microsoft)؛ وTradingView للشارتات. ولا نرسل إلى Orbex أي معلومات عنك: الضغط على زر Orbex يفتح موقعهم مع رقم الشراكة الخاص بنا."),
        l("These companies can be in other countries. We give data to authorities only when the law requires it.", "قد تكون هذه الشركات في بلدان أخرى. ولا نعطي البيانات للسلطات إلا عندما يفرض القانون ذلك."),
      ],
    },
    {
      h: l("How long we keep it", "مدة الاحتفاظ"),
      p: [
        l("Statistics: about 13 months. Your account, its desk and its bots: until you delete the account. A desk without an account: until you delete it, or 14 months after your last visit. Notifications: until you turn them off.", "الإحصاءات: نحو 13 شهراً. حسابك ومساحته وبوتاته: حتى تحذف الحساب. المساحة دون حساب: حتى تحذفها، أو 14 شهراً بعد آخر زيارة. الإشعارات: حتى توقفها."),
        l("Chats, ideas and submitted bots: until they are no longer needed or you ask us to delete them. Signed agreements and sales records: as long as they can matter legally. Backups can hold deleted data for a while longer.", "المحادثات والأفكار والبوتات المرسلة: حتى تنتفي الحاجة إليها أو تطلب حذفها. الاتفاقيات الموقّعة وسجلات المبيعات: ما دامت لها أهمية قانونية. وقد تبقى البيانات المحذوفة في النسخ الاحتياطية فترة إضافية."),
      ],
    },
    {
      h: l("Your choices", "خياراتك"),
      p: [l(`Delete your account yourself on the account page, or only your desk with one button on the My desk page. To see, correct, copy or delete anything else, or to object to how we use it, write to ${email}. We may ask for something that shows the data is yours.`, `يمكنك حذف حسابك بنفسك من صفحة الحساب، أو حذف مساحتك فقط بزر واحد في صفحة «مساحتي». وللاطلاع على أي بيانات أخرى أو تصحيحها أو نسخها أو حذفها أو الاعتراض على استخدامها، راسلنا على ${email}. وقد نطلب ما يثبت أن البيانات لك.`)],
    },
    {
      h: l("Security and changes", "الأمان والتعديلات"),
      p: [l("Connections are encrypted, access to the admin is restricted, and link keys are stored only as fingerprints. No system is perfectly safe; if something happens that puts you at risk, we will tell you where we can. If this policy changes, the date at the top changes too. The site is not meant for anyone under 18.", "الاتصالات مشفّرة، والوصول إلى لوحة الإدارة مقيّد، ولا تُخزَّن مفاتيح الربط إلا كبصمات رقمية. لا يوجد نظام آمن تماماً؛ وإذا حدث ما يعرّضك للخطر فسنخبرك حيثما أمكن. وإذا تغيّرت هذه السياسة يتغيّر التاريخ في الأعلى. والموقع غير موجّه لمن هم دون 18 سنة.")],
    },
  ];
}
