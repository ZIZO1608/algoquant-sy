// The Arabic of the alerts admins get: on their phone (push.mjs) and in the admin's inbox (src/pages/admin/tr.ts).
// Left: the English as the server writes it. {0}, {1}… stand for names and numbers, and stay as they are.
// Names and people's own messages are never translated, so titles and bodies have separate lists.
export const TITLES = {
  "New lead: {0}": "عميل جديد: {0}",
  "New Algo chat · Trading": "محادثة Algo جديدة · التداول",
  "New Algo chat · AI": "محادثة Algo جديدة · الذكاء الاصطناعي",
  "AI chat reached today's limit": "وصلت محادثة الذكاء الاصطناعي إلى حد اليوم",
  "Admin login locked for 15 minutes": "قُفل دخول الإدارة 15 دقيقة",
  "Market view ready to read": "نظرة السوق جاهزة للقراءة",
  "Instagram: {0} needs you": "إنستغرام: {0} يحتاجك",
  "Instagram: reply to {0} is ready": "إنستغرام: الرد على {0} جاهز",
  "Instagram agent can't answer": "وكيل إنستغرام لا يستطيع الرد",
  "Instagram agent reached today's limit": "وصل وكيل إنستغرام إلى حد اليوم",
  "An opportunity is waiting for you": "فرصة تنتظرك",
  "{0} opportunities are waiting for you": "فرص تنتظرك: {0}",
  "New bot from a developer: {0}": "بوت جديد من مطوّر: {0}",
  "New bot idea: {0}": "فكرة بوت جديدة: {0}",
  "{0} signed the agreement for {1}": "وقّع {0} اتفاق {1}",
  "{0} leads are still waiting for a reply": "عملاء ما زالوا ينتظرون رداً: {0}",
  "{0} is still waiting for a reply": "ما زال {0} ينتظر رداً",
  "{0} passed the study": "نجح {0} في الدراسة",
  "{0}: {1} finished trades": "{0}: صفقات منتهية {1}",
  "{0} wrote about {1}": "كتب {0} عن {1}",
  "AlgoQuant Admin": "إدارة AlgoQuant",
};
export const BODIES = {
  '{0} calls to OpenRouter today (limit {1}). Algo and the demo answer "busy" until midnight UTC. Change the limit in Settings.':
    "{0} طلب إلى OpenRouter اليوم (الحد {1}). سيرد Algo والتجربة بأننا مشغولون حتى منتصف الليل UTC. غيّر الحد من الإعدادات.",
  "More than {0} wrong passwords in the last hour. Someone may be guessing it.": "أكثر من {0} كلمة مرور خاطئة خلال آخر ساعة. ربما يحاول أحد تخمينها.",
  "New messages are saved but not answered until midnight UTC. Raise the limit on the Instagram page.": "الرسائل الجديدة تُحفظ بدون رد حتى منتصف الليل UTC. ارفع الحد من صفحة إنستغرام.",
  "Its private trial has started by itself. Visitors don't see it.": "بدأت تجربته الخاصة وحدها. لا يراها الزوار.",
  "Average {0} per trade, {1} in the study. Look at the trial and decide.": "المتوسط {0} لكل صفقة، و{1} في الدراسة. راجع التجربة وقرّر.",
  "Average {0} per trade. Look at the trial and decide.": "المتوسط {0} لكل صفقة. راجع التجربة وقرّر.",
  "Developer share {0}%. Add your signature to complete it.": "حصة المطوّر {0}%. أضف توقيعك ليكتمل.",
  "Quote request · came in over a day ago. Reply on WhatsApp in one tap.": "طلب عرض سعر · وصل قبل أكثر من يوم. رد عليه على واتساب بضغطة واحدة.",
  "{0} · came in over a day ago. Reply on WhatsApp in one tap.": "{0} · وصل قبل أكثر من يوم. رد عليه على واتساب بضغطة واحدة.",
  "{0} and {1} more · over a day old and still marked New.": "{0} و{1} غيرهم · مضى أكثر من يوم وما زالت حالتهم «جديد».",
  "{0} · over a day old and still marked New.": "{0} · مضى أكثر من يوم وما زالت حالتهم «جديد».",
  "{0} · wants {1}%": "{0} · يريد {1}%",
  "Test alert: notifications are working ✅": "تنبيه تجريبي: الإشعارات تعمل ✅",
};

const compile = (list) =>
  Object.entries(list).map(([en, ar]) => [new RegExp(`^${en.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\d+\}/g, "(.*?)")}$`, "s"), ar]);
const rules = { title: compile(TITLES), body: compile(BODIES) };
const put = (text, kind) => {
  for (const [re, ar] of rules[kind]) {
    const m = re.exec(text);
    if (m) return ar.replace(/\{(\d+)\}/g, (_, i) => m[Number(i) + 1]);
  }
  return text;
};
const SETUPS = /^[A-Z0-9]+ \w+ (buy|sell)(, [A-Z0-9]+ \w+ (buy|sell))*$/;

/** An alert in Arabic. `type` as in notifyAdmin: a chat's or a lead's body is the person's own words. */
export function alertInArabic({ type, title, body = "" }) {
  const own = type === "chat" || type === "lead";
  return {
    title: put(title, "title"),
    body: own ? body : SETUPS.test(body) ? body.replace(/ buy\b/g, " شراء").replace(/ sell\b/g, " بيع").replace(/, /g, "، ") : put(body, "body"),
  };
}
