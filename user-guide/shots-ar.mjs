// Makes the Arabic version of shots.json: the same screens, with every visible text in a selector replaced by the
// admin's own Arabic (src/pages/admin/ar.ts). Run: node user-guide/shots-ar.mjs <output file>
import { readFileSync, writeFileSync } from "node:fs";
import { AR } from "../src/pages/admin/ar.ts";

const cfg = JSON.parse(readFileSync(new URL("./shots.json", import.meta.url), "utf8"));
// parts of a sentence, or sentences with a number in them
const PARTS = {
  "waiting over a day": "ينتظرون منذ أكثر من يوم", Devices: "الأجهزة", Inbox: "الصندوق", "Email ": "إيميل إلى ", "Search name": "ابحث بالاسم", "Search address": "ابحث بالعنوان",
  "Conversation on the": "محادثة على موقع", "Download link": "رابط التنزيل", Skip: "تخطٍّ", "Select all": "تحديد كل", Remove: "إزالة",
  "Landing Page price in English": "سعر Landing Page بالإنجليزية", "Landing Page price in Arabic": "سعر Landing Page بالعربية",
  "Send to 1 person": "إرسال إلى 1 شخص", "Send to 3 people": "إرسال إلى 3 أشخاص", "Add 2 leads": "إضافة 2 عملاء",
  "Market move alerts": "تنبيهات حركة السوق", "Wait between": "الانتظار بين", "Most alerts": "أكثر عدد", "Send a push notification": "إرسال إشعار إلى الزوار",
  entry: "الدخول", stop: "الوقف", target: "الهدف", "send an offer": "أرسل عرضاً", "Developer's share": "حصة المطوّر", "Draft from the agent": "مسودة من الوكيل",
  "What the agent knows": "ما يعرفه الوكيل", "After the hours": "بعد عدد ساعات", "AI key": "مفتاح الذكاء", "AI chats": "محادثات الذكاء", Model: "الموديل", "Daily limit": "الحد اليومي",
  "Backups are only on this server": "على هذا السيرفر فقط", "MetaTrader 5": "MetaTrader 5",
};
// made-up names, addresses and texts in the demo data: they look the same in both languages
const DATA = /^(Rita Mansour|Ziad Farah|Fadi Saab|Maya Youssef|Omar Al-Saleh|Salma Rahal|Khaled Nasser|London Open Range|Gold Scalper|Gold steady|Gym Agent|About your Core CRM request|GoldScalper\.ex5|50012345|example\.con|Recipient address rejected|XAUUSD|ETHUSD|Orbex)$/;
const missing = new Set();
const word = (t) => {
  if (!/[A-Za-z]/.test(t) || /[؀-ۿ]/.test(t) || DATA.test(t)) return t;
  const ar = PARTS[t] ?? AR[t];
  if (!ar) missing.add(t);
  return ar ?? t;
};
const selector = (s) =>
  s
    .replace(/((?:has-text|text-is)\()(['"])(.*?)\2\)/g, (_, a, q, t) => `${a}"${word(t)}")`)
    .replace(/(\[(?:aria-label|placeholder|title|alt)\^?=)(?:'([^']*)'|([^\]']+))\]/g, (_, a, t, u) => `${a}"${word(t ?? u)}"]`)
    .replace(/(^|>> )text=(.+)$/, (_, a, t) => `${a}text=${word(t)}`);
// "value" is what gets typed: it stays
const walk = (o, key) =>
  typeof o === "string" ? (key === "value" || key === "id" || key === "url" ? o : selector(o))
  : Array.isArray(o) ? o.map((v) => walk(v, key))
  : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, walk(v, k)]))
  : o;

const out = walk(cfg);
// "Stop" is a stop loss everywhere except on the button that ends a private trial
out.screens = JSON.parse(JSON.stringify(out.screens).replaceAll(String.raw`[data-tour=research-trials] button:text-is(\"الوقف\")`, String.raw`[data-tour=research-trials] button:text-is(\"إيقاف\")`));
// the tour is already in Arabic here
out.screens = out.screens.filter((s) => s.id !== "tour-menu-ar");
// Arabic lines are a little taller, so one empty price is taken from the section above, where it is still on screen
out.screens = JSON.parse(JSON.stringify(out.screens).replaceAll("following-sibling::section[1]", "preceding-sibling::section[1]"));
// before the other screens add lines to the log
out.screens.sort((a, b) => (b.id === "activity") - (a.id === "activity"));
out.languages = { ar: { locale: "ar" } };
out.login.url = "/admin?lang=ar";
if (missing.size) {
  console.error("No Arabic for:\n" + [...missing].join("\n"));
  process.exitCode = 1;
}
writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
