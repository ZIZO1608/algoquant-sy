import { Bot, HelpCircle, MessagesSquare, Monitor, Warehouse, type LucideIcon } from "lucide-react";
import { l, type L } from "../lib/i18n";
import { agents, core, launch, reach } from "./ai";

export type Choice = { value: string; label: L };
export type Question = {
  id: string;
  label: L;
  hint?: L;
  kind: "one" | "many" | "text";
  choices?: Choice[];
  /** text questions are optional; choice questions must be answered */
  optional?: boolean;
  /** only ask when another answer matches, e.g. product count only for a store */
  when?: { id: string; value: string };
};
export type QuoteGroup = { key: string; icon: LucideIcon; label: L; desc: L; questions: Question[] };

const opt = (value: string, en: string, ar: string): Choice => ({ value, label: l(en, ar) });
const fromItems = (items: { key: string; name: L }[]): Choice[] => items.map((i) => ({ value: i.key, label: i.name }));

const timeline: Question = {
  id: "timeline",
  label: l("When do you want it live?", "إيمتى بدك ياه يشتغل؟"),
  kind: "one",
  choices: [
    opt("asap", "As soon as possible", "بأسرع وقت"),
    opt("month", "Within a month", "خلال شهر"),
    opt("quarter", "In 1 to 3 months", "خلال شهر لـ 3 شهور"),
    opt("exploring", "Just exploring prices", "عم شوف الأسعار بس"),
  ],
};

const languages: Question = {
  id: "languages",
  label: l("Which languages?", "بأي لغات؟"),
  kind: "many",
  choices: [opt("ar", "Arabic", "عربي"), opt("en", "English", "إنكليزي"), opt("other", "Another language", "لغة تانية")],
};

export const quoteGroups: QuoteGroup[] = [
  {
    key: "agents",
    icon: Bot,
    label: l("AI Agent", "وكيل ذكاء اصطناعي"),
    desc: l("Answers your customers day and night", "بيرد على زباينك ليل نهار"),
    questions: [
      { id: "item", label: l("Which agent fits your business?", "أي وكيل بيناسب شغلك؟"), kind: "one", choices: [...fromItems(agents), opt("unsure", "Not sure, help me pick", "مو متأكد، ساعدوني")] },
      {
        id: "channels",
        label: l("Where do customers message you?", "وين بيراسلوك الزباين؟"),
        hint: l("Pick all that apply", "اختار كل اللي بينطبق"),
        kind: "many",
        choices: [
          opt("whatsapp", "WhatsApp", "واتساب"),
          opt("instagram", "Instagram", "إنستغرام"),
          opt("facebook", "Facebook Messenger", "ماسنجر فيسبوك"),
          opt("website", "Chat on my website", "شات عالموقع"),
          opt("telegram", "Telegram", "تلغرام"),
        ],
      },
      {
        id: "volume",
        label: l("About how many messages a day?", "تقريباً كم رسالة باليوم؟"),
        kind: "one",
        choices: [opt("lt20", "Under 20", "أقل من 20"), opt("20-100", "20 to 100", "من 20 لـ 100"), opt("100-500", "100 to 500", "من 100 لـ 500"), opt("500+", "More than 500", "أكتر من 500")],
      },
      languages,
      {
        id: "connect",
        label: l("Should it work with something you already use?", "لازم يشتغل مع شي عندك أصلاً؟"),
        hint: l("A booking system, Google Sheet, POS, your menu file…", "نظام حجوزات، Google Sheet، كاشير، ملف المنيو…"),
        kind: "text",
        optional: true,
      },
      timeline,
    ],
  },
  {
    key: "systems",
    icon: Warehouse,
    label: l("CRM / ERP / POS", "CRM / ERP / POS"),
    desc: l("Run sales, stock and checkout", "دير المبيعات والمخزون والبيع"),
    questions: [
      { id: "item", label: l("Which system do you need?", "أي نظام بتحتاج؟"), hint: l("Pick all that apply", "اختار كل اللي بينطبق"), kind: "many", choices: fromItems(core) },
      {
        id: "users",
        label: l("How many people will use it?", "كم شخص رح يستخدمه؟"),
        kind: "one",
        choices: [opt("1-3", "1 to 3", "1 لـ 3"), opt("4-10", "4 to 10", "4 لـ 10"), opt("11-50", "11 to 50", "11 لـ 50"), opt("50+", "More than 50", "أكتر من 50")],
      },
      {
        id: "branches",
        label: l("How many branches or locations?", "كم فرع أو موقع عندك؟"),
        kind: "one",
        choices: [opt("1", "Just one", "واحد بس"), opt("2-5", "2 to 5", "2 لـ 5"), opt("6+", "6 or more", "6 أو أكتر")],
      },
      {
        id: "today",
        label: l("What do you use today?", "شو عم تستخدم هلق؟"),
        kind: "one",
        choices: [
          opt("paper", "Paper and notebooks", "ورق ودفاتر"),
          opt("sheets", "Excel or Google Sheets", "Excel أو Google Sheets"),
          opt("software", "Another program", "برنامج تاني"),
          opt("nothing", "Nothing yet", "ولا شي لسا"),
        ],
      },
      {
        id: "must",
        label: l("Anything it must do?", "في شي لازم يعمله أكيد؟"),
        hint: l("e.g. print receipts, track expiry dates, pay staff by shift", "مثلاً طباعة فواتير، تتبّع تواريخ الانتهاء، رواتب حسب الوردية"),
        kind: "text",
        optional: true,
      },
      timeline,
    ],
  },
  {
    key: "websites",
    icon: Monitor,
    label: l("Website", "موقع"),
    desc: l("Landing page, company site or store", "صفحة هبوط، موقع شركة أو متجر"),
    questions: [
      { id: "item", label: l("What kind of website?", "أي نوع موقع؟"), kind: "one", choices: fromItems(launch) },
      {
        id: "products",
        label: l("How many products will you sell?", "كم منتج رح تبيع؟"),
        kind: "one",
        when: { id: "item", value: "launch_store" },
        choices: [opt("lt50", "Under 50", "أقل من 50"), opt("50-500", "50 to 500", "من 50 لـ 500"), opt("500+", "More than 500", "أكتر من 500")],
      },
      {
        id: "domain",
        label: l("Do you have a domain name?", "عندك دومين (اسم موقع)؟"),
        kind: "one",
        choices: [opt("yes", "Yes", "إي"), opt("no", "No, I need one", "لا، بدي واحد"), opt("unsure", "Not sure", "مو متأكد")],
      },
      {
        id: "content",
        label: l("Are your texts and photos ready?", "النصوص والصور جاهزين؟"),
        kind: "one",
        choices: [opt("ready", "Yes, all ready", "إي، كلّن جاهزين"), opt("some", "Some of them", "قسم منن"), opt("help", "I need help with them", "بدي مساعدة فيهن")],
      },
      languages,
      {
        id: "refs",
        label: l("Any websites you like the look of?", "في مواقع بيعجبك شكلها؟"),
        hint: l("Paste links, one per line", "حط الروابط، كل رابط بسطر"),
        kind: "text",
        optional: true,
      },
      timeline,
    ],
  },
  {
    key: "automations",
    icon: MessagesSquare,
    label: l("Automations / Social Agent", "أتمتة / Social Agent"),
    desc: l("Instagram, Facebook & WhatsApp replies", "ردود إنستغرام وفيسبوك وواتساب"),
    questions: [
      {
        id: "item",
        label: l("What do you want to automate?", "شو بدك تأتمت؟"),
        hint: l("Pick all that apply", "اختار كل اللي بينطبق"),
        kind: "many",
        choices: [...fromItems(reach), opt("social_agent", "Social Agent (monthly plan)", "Social Agent (اشتراك شهري)")],
      },
      {
        id: "platforms",
        label: l("Which accounts?", "أي حسابات؟"),
        kind: "many",
        choices: [opt("instagram", "Instagram", "إنستغرام"), opt("facebook", "Facebook", "فيسبوك"), opt("whatsapp", "WhatsApp", "واتساب"), opt("tiktok", "TikTok", "تيك توك")],
      },
      {
        id: "audience",
        label: l("How big is your audience?", "قديش جمهورك كبير؟"),
        kind: "one",
        choices: [opt("lt5k", "Under 5k followers", "أقل من 5 آلاف متابع"), opt("5k-50k", "5k to 50k", "من 5 لـ 50 ألف"), opt("50k+", "More than 50k", "أكتر من 50 ألف")],
      },
      {
        id: "leads",
        label: l("Where should new contacts go?", "وين بدك توصل أرقام العملاء الجدد؟"),
        kind: "one",
        choices: [
          opt("sheet", "A Google Sheet", "Google Sheet"),
          opt("crm", "My CRM", "الـ CRM تبعي"),
          opt("whatsapp", "Straight to my WhatsApp", "عالواتساب تبعي مباشرة"),
          opt("unsure", "Not sure yet", "لسا مو متأكد"),
        ],
      },
      timeline,
    ],
  },
  {
    key: "other",
    icon: HelpCircle,
    label: l("Not sure yet", "لسا مو متأكد"),
    desc: l("Tell us the problem, we'll suggest the fix", "احكيلنا المشكلة ومنقترح الحل"),
    questions: [
      {
        id: "business",
        label: l("What kind of business do you run?", "شو نوع شغلك؟"),
        kind: "one",
        choices: [
          opt("food", "Restaurant or café", "مطعم أو كافيه"),
          opt("retail", "Shop or online store", "محل أو متجر أونلاين"),
          opt("clinic", "Clinic or medical", "عيادة أو مركز طبي"),
          opt("hotel", "Hotel or rentals", "فندق أو شقق"),
          opt("services", "Services or agency", "خدمات أو وكالة"),
          opt("other", "Something else", "شي تاني"),
        ],
      },
      {
        id: "pain",
        label: l("What takes up too much of your time?", "شو الشي اللي عم ياكل وقتك؟"),
        hint: l("Pick all that apply", "اختار كل اللي بينطبق"),
        kind: "many",
        choices: [
          opt("messages", "Answering the same messages", "الرد على نفس الرسائل"),
          opt("bookings", "Bookings and appointments", "الحجوزات والمواعيد"),
          opt("stock", "Stock and invoices", "المخزون والفواتير"),
          opt("online", "Not being found online", "ما حدا لاقيني أونلاين"),
          opt("followup", "Following up with customers", "متابعة الزباين"),
        ],
      },
      timeline,
    ],
  },
];

/** "agent_dine" → agents group with the Dine Agent answer filled in. Group keys work too. */
export function groupFor(service: string | null): { group?: QuoteGroup; item?: string } {
  if (!service) return {};
  const direct = quoteGroups.find((g) => g.key === service);
  if (direct) return { group: direct };
  const group = quoteGroups.find((g) => g.questions.some((q) => q.id === "item" && q.choices?.some((c) => c.value === service)));
  return group ? { group, item: service } : {};
}
