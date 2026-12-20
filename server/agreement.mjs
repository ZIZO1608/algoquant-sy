// The Developer Agreement: the contract a bot developer signs before their bot is sold on AlgoQuant.
//
// The text is built here, never in the browser. What the developer sees, what is hashed and what is stored are the
// same characters, so a signed copy can always be checked against its fingerprint (SHA-256).
// Changing any wording: raise AGREEMENT_VERSION. Agreements already signed keep their own stored text.
// This is a working draft: have a lawyer in the governing country read it before real money depends on it.
import { createHash } from "node:crypto";

export const AGREEMENT_VERSION = "1.0";

/** @param d { entity, law, developer, contact, bot, platform, share, price, date } */
const SECTIONS = {
  en: (d) => [
    ["1. Who this agreement is between", [
      `${d.entity} ("AlgoQuant"), and ${d.developer} ("the Developer"), contact: ${d.contact}.`,
      `It covers the trading bot "${d.bot}" (${d.platform}), its later versions, settings files and documentation ("the Bot").`,
    ]],
    ["2. Ownership", [
      "The Developer keeps full ownership of the Bot and its source code. Nothing here transfers it.",
      "The Developer gives AlgoQuant a non-exclusive licence to test, list, promote, sell and deliver the Bot to customers while this agreement is in force.",
      "AlgoQuant will not decompile, copy, resell outside this agreement, or share the Bot's files with third parties, except customers who bought it.",
    ]],
    ["3. The Developer's promises", [
      "The Bot is the Developer's own work, or the Developer has written permission for every part of it.",
      "The Bot contains no malicious code, hidden orders, remote control, or code that sends account passwords or personal data anywhere.",
      "The results given to AlgoQuant are real and complete. Risky methods such as martingale, grid or trading without a stop are disclosed in writing.",
    ]],
    ["4. Testing and approval", [
      "AlgoQuant tests the Bot before listing it and may decline it, ask for changes, or remove it later if it misbehaves, breaks the law or puts customers at risk.",
      "AlgoQuant publishes its own test results next to the Bot. Approval is not a guarantee of profit.",
    ]],
    ["5. Price and revenue share", [
      `Listed price: ${d.price || "to be agreed in writing in the submission's conversation before the first sale"}.`,
      `The Developer receives ${d.share}% of the net amount of every sale, and AlgoQuant receives ${100 - d.share}%.`,
      "Net amount means what the customer paid, less refunds and payment fees. Each party pays its own taxes.",
      "AlgoQuant records every sale in the Developer's private page and pays the Developer's share within 15 days after the end of each calendar month.",
    ]],
    ["6. Sales to customers introduced by AlgoQuant", [
      "While this agreement is in force and for 12 months after it ends, if the Developer sells or rents the Bot, or a substantially similar product, directly to a customer introduced by AlgoQuant, AlgoQuant's share in section 5 is due on that sale.",
      "The Developer tells AlgoQuant about such a sale within 7 days and pays the share within 15 days. A share that was hidden is due in full together with the reasonable cost of recovering it.",
      "The Developer stays free to sell to customers they found themselves.",
    ]],
    ["7. Records", [
      "Each party keeps records of sales of the Bot under this agreement for at least 24 months, and shows them to the other within 10 days of a written request, at most twice a year.",
    ]],
    ["8. Support and updates", [
      "The Developer fixes serious faults within a reasonable time and answers technical questions that AlgoQuant passes on.",
      "Every new version is sent to AlgoQuant for testing before customers get it.",
    ]],
    ["9. No profit promises", [
      "Neither party promises customers a profit. Every advert shows that trading carries a high risk of loss and that past results do not guarantee future results.",
    ]],
    ["10. Responsibility", [
      "Each party is responsible for the damage it causes by breaking this agreement. The Developer covers AlgoQuant for claims caused by a breach of section 3.",
      "Neither party is responsible for customers' ordinary trading losses. Nothing here limits responsibility for fraud or for anything the law does not allow to be limited.",
    ]],
    ["11. Confidentiality", [
      "Source code, customer details and the terms offered to the Developer are confidential. This continues after the agreement ends.",
    ]],
    ["12. Ending the agreement", [
      "Either party can end it with 30 days' written notice, or at once if the other seriously breaks it.",
      "Customers who already bought the Bot keep it. Amounts already earned are still paid. Sections 6, 7, 10, 11 and 14 continue.",
    ]],
    ["13. Electronic signature", [
      "Both parties agree to sign electronically and agree that this signature has the same effect as a handwritten one, as far as the law allows.",
      "The signature record holds: this text and its SHA-256 fingerprint, the typed name, the drawn signature, the time (UTC), the IP address and browser and, when used, the emailed code and the device confirmation (Face ID, fingerprint or device PIN). Face or fingerprint data never leaves the signer's device.",
    ]],
    ["14. Law and disputes", [
      `This agreement is governed by the laws of ${d.law}. The parties first try to settle a dispute in writing within 30 days; after that the competent courts there decide.`,
    ]],
    ["15. Whole agreement", [
      "This is the whole agreement about the Bot. Changes must be in writing and accepted by both parties. If one part is invalid, the rest stays in force.",
      "The version in the language it was signed in is the one that counts.",
    ]],
  ],
  ar: (d) => [
    ["1. أطراف الاتفاقية", [
      `${d.entity} («AlgoQuant»)، و${d.developer} («المطوّر»)، وسيلة التواصل: ${d.contact}.`,
      `تشمل الاتفاقية بوت التداول «${d.bot}» (${d.platform}) وإصداراته اللاحقة وملفات إعداداته ووثائقه («البوت»).`,
    ]],
    ["2. الملكية", [
      "يحتفظ المطوّر بالملكية الكاملة للبوت وشيفرته المصدرية، ولا ينقل أي بند هنا هذه الملكية.",
      "يمنح المطوّر AlgoQuant ترخيصاً غير حصري لاختبار البوت وعرضه والترويج له وبيعه وتسليمه للزبائن طوال مدة الاتفاقية.",
      "تلتزم AlgoQuant بعدم تفكيك شيفرة البوت أو نسخه أو إعادة بيعه خارج هذه الاتفاقية أو مشاركة ملفاته مع الغير، باستثناء الزبائن الذين اشتروه.",
    ]],
    ["3. تعهدات المطوّر", [
      "البوت من عمل المطوّر نفسه، أو لديه إذن خطي باستخدام كل جزء منه.",
      "لا يحتوي البوت على شيفرة ضارة أو أوامر مخفية أو تحكم عن بعد، ولا يرسل كلمات مرور الحسابات أو البيانات الشخصية إلى أي جهة.",
      "النتائج المقدَّمة إلى AlgoQuant حقيقية وكاملة، ويُفصح المطوّر خطياً عن الأساليب عالية المخاطر مثل المضاعفات (Martingale) أو الشبكة (Grid) أو التداول دون وقف خسارة.",
    ]],
    ["4. الاختبار والموافقة", [
      "تختبر AlgoQuant البوت قبل عرضه، ولها أن ترفضه أو تطلب تعديله أو تزيله لاحقاً إذا أساء العمل أو خالف القانون أو عرّض الزبائن للخطر.",
      "تنشر AlgoQuant نتائج اختبارها بجانب البوت. والموافقة ليست ضماناً للربح.",
    ]],
    ["5. السعر وتقاسم الإيرادات", [
      `السعر المعلن: ${d.price || "يُتفق عليه خطياً في محادثة الطلب قبل أول عملية بيع"}.`,
      `يحصل المطوّر على ${d.share}% من صافي كل عملية بيع، وتحصل AlgoQuant على ${100 - d.share}%.`,
      "الصافي هو ما دفعه الزبون بعد خصم المبالغ المستردة ورسوم الدفع. ويتحمل كل طرف ضرائبه.",
      "تسجّل AlgoQuant كل عملية بيع في الصفحة الخاصة بالمطوّر، وتدفع حصته خلال 15 يوماً من نهاية كل شهر ميلادي.",
    ]],
    ["6. البيع لزبائن جاؤوا عن طريق AlgoQuant", [
      "طوال مدة الاتفاقية ولمدة 12 شهراً بعد انتهائها، إذا باع المطوّر البوت أو أجّره، أو باع منتجاً مشابهاً له في جوهره، مباشرةً لزبون عرّفته عليه AlgoQuant، تُستحق حصة AlgoQuant المذكورة في البند 5 عن تلك العملية.",
      "يُبلغ المطوّر AlgoQuant بهذه العملية خلال 7 أيام ويدفع الحصة خلال 15 يوماً. وإذا أُخفيت الحصة تُستحق كاملةً مع التكاليف المعقولة لتحصيلها.",
      "يبقى المطوّر حراً في البيع للزبائن الذين وجدهم بنفسه.",
    ]],
    ["7. السجلات", [
      "يحتفظ كل طرف بسجلات مبيعات البوت بموجب هذه الاتفاقية مدة 24 شهراً على الأقل، ويعرضها على الطرف الآخر خلال 10 أيام من طلب خطي، بحد أقصى مرتين في السنة.",
    ]],
    ["8. الدعم والتحديثات", [
      "يصلح المطوّر الأعطال الجدية خلال مدة معقولة، ويجيب عن الأسئلة التقنية التي تنقلها إليه AlgoQuant.",
      "يُرسل كل إصدار جديد إلى AlgoQuant لاختباره قبل وصوله إلى الزبائن.",
    ]],
    ["9. لا وعود بالربح", [
      "لا يَعِد أي طرف الزبائن بالربح. ويوضح كل إعلان أن التداول ينطوي على مخاطر خسارة عالية وأن النتائج السابقة لا تضمن النتائج المستقبلية.",
    ]],
    ["10. المسؤولية", [
      "يتحمل كل طرف مسؤولية الضرر الناتج عن إخلاله بالاتفاقية. ويعوّض المطوّر AlgoQuant عن المطالبات الناتجة عن مخالفة البند 3.",
      "لا يتحمل أي طرف خسائر التداول العادية للزبائن. ولا يحدّ أي بند من المسؤولية عن الاحتيال أو عمّا لا يسمح القانون بالحد منه.",
    ]],
    ["11. السرية", [
      "الشيفرة المصدرية وبيانات الزبائن والشروط المعروضة على المطوّر معلومات سرية، ويستمر هذا الالتزام بعد انتهاء الاتفاقية.",
    ]],
    ["12. إنهاء الاتفاقية", [
      "لأي طرف إنهاء الاتفاقية بإشعار خطي قبل 30 يوماً، أو فوراً إذا أخلّ الطرف الآخر بها إخلالاً جسيماً.",
      "يحتفظ الزبائن الذين اشتروا البوت به، وتُدفع المبالغ المستحقة. وتبقى البنود 6 و7 و10 و11 و14 سارية.",
    ]],
    ["13. التوقيع الإلكتروني", [
      "يوافق الطرفان على التوقيع إلكترونياً، وعلى أن لهذا التوقيع أثر التوقيع بخط اليد بالقدر الذي يسمح به القانون.",
      "يتضمن سجل التوقيع: هذا النص وبصمته الرقمية SHA-256، والاسم المكتوب، والتوقيع المرسوم، والوقت (UTC)، وعنوان IP والمتصفح، وعند استخدامهما: الرمز المرسل بالبريد وتأكيد الجهاز (Face ID أو البصمة أو رمز الجهاز). ولا تغادر بيانات الوجه أو البصمة جهاز الموقّع أبداً.",
    ]],
    ["14. القانون والنزاعات", [
      `تخضع هذه الاتفاقية لقوانين ${d.law}. يحاول الطرفان أولاً حل أي نزاع خطياً خلال 30 يوماً، وبعدها تفصل فيه المحاكم المختصة هناك.`,
    ]],
    ["15. كامل الاتفاق", [
      "هذا هو كامل الاتفاق بشأن البوت. ويجب أن يكون أي تعديل خطياً ومقبولاً من الطرفين. وإذا بطل جزء منه يبقى الباقي سارياً.",
      "النسخة المعتمدة هي النسخة باللغة التي وُقّعت بها.",
    ]],
  ],
};

const TITLE = { en: "AlgoQuant Developer Agreement", ar: "اتفاقية المطوّرين مع AlgoQuant" };
const VERSION = { en: "Version", ar: "الإصدار" };
/** One line, no control characters: developer-typed values can't add lines that look like clauses. */
const line = (v) => String(v ?? "").replace(/[\u0000-\u001f\u007f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, " ").trim();

/** { version, lang, title, sections, text, hash }; `text` is exactly what is signed. */
export function buildAgreement(lang, data) {
  const lg = lang === "en" ? "en" : "ar";
  const d = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "number" ? v : line(v)]));
  const sections = SECTIONS[lg](d);
  const text = [`${TITLE[lg]} · ${VERSION[lg]} ${AGREEMENT_VERSION}`, ...sections.flatMap(([h, ps]) => ["", h, ...ps])].join("\n");
  return { version: AGREEMENT_VERSION, lang: lg, title: TITLE[lg], sections, text, hash: createHash("sha256").update(text, "utf8").digest("hex") };
}
