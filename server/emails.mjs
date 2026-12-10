// Email templates: the client's "we got your request" mail and the team's new-quote alert.
//
// Email clients are not browsers: layout is tables with inline styles, and CSS animation only runs
// in Apple Mail, iOS and a few others. The motion everyone sees is the animated hero GIF; the
// <style> block adds a pulse and a shimmer where the client supports it and is ignored elsewhere.

const BRAND = "#089bfb";
const CYAN = "#4cb8ff";
const INK = "#050b18";
const CARD = "#0b1630";
const LINE = "#1b2a4a";
const MUTE = "#8ea3c0";

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const nl2br = (s = "") => esc(s).replace(/\r?\n/g, "<br>");

const T = {
  en: {
    preheader: "We got your request. Our team will reply within 24 to 48 hours.",
    hello: (n) => `Request received, ${n}.`,
    lead: "Thank you for telling us about your project. Our team is already looking at it, and we'll come back to you with a clear plan and a price.",
    badgeLabel: "Our reply time",
    badge: "24–48 hours",
    stepsTitle: "What happens now",
    steps: [
      ["Request received", "Just now"],
      ["Our team reviews it", "In progress"],
      ["You get a plan and a price", "Within 24–48 hours"],
    ],
    yours: "Your request",
    service: "Service",
    note: "Your note",
    whatsapp: "Chat with us on WhatsApp",
    site: "Visit AlgoQuant",
    replyHint: "Want to add something? Just reply to this email.",
    footer: "You're receiving this because you asked for a quote on algoquant-sy.com.",
  },
  ar: {
    preheader: "وصلنا طلبك. فريقنا رح يرد عليك خلال 24 لـ 48 ساعة.",
    hello: (n) => `وصلنا طلبك يا ${n}.`,
    lead: "شكراً لأنك حكيتلنا عن مشروعك. فريقنا عم يدرس الطلب هلق، ورح نرجعلك بخطة واضحة وسعر.",
    badgeLabel: "وقت الرد",
    badge: "⁦24–48⁩ ساعة",
    stepsTitle: "شو بيصير هلق",
    steps: [
      ["استلمنا الطلب", "هلق"],
      ["فريقنا عم يدرسه", "قيد التنفيذ"],
      ["بيوصلك خطة وسعر", "خلال ⁦24–48⁩ ساعة"],
    ],
    yours: "طلبك",
    service: "الخدمة",
    note: "ملاحظتك",
    whatsapp: "احكينا عالواتساب",
    site: "زور AlgoQuant",
    replyHint: "بدك تضيف شي؟ رد على هالإيميل بس.",
    footer: "وصلك هالإيميل لأنك طلبت عرض سعر على algoquant-sy.com.",
  },
};

function shell({ lang, title, preheader, body, siteUrl }) {
  const ar = lang === "ar";
  const font = ar ? "'Readex Pro', Tahoma, Arial, sans-serif" : "'Montserrat', 'Segoe UI', Arial, sans-serif";
  return `<!DOCTYPE html>
<html lang="${ar ? "ar" : "en"}" dir="${ar ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@500;700;800&family=Readex+Pro:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  body { margin: 0; padding: 0; background: ${INK}; }
  a { color: ${CYAN}; }
  @keyframes aq-pulse { 0%, 100% { box-shadow: 0 0 0 0 rgba(8,155,251,.7); } 70% { box-shadow: 0 0 0 10px rgba(8,155,251,0); } }
  @keyframes aq-shimmer { 0% { background-position: -200% 0; } 100% { background-position: 200% 0; } }
  @keyframes aq-rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
  .aq-pulse { animation: aq-pulse 1.8s ease-out infinite; }
  .aq-shimmer { background-image: linear-gradient(90deg, #ffffff 0%, #ffffff 40%, ${CYAN} 50%, #ffffff 60%, #ffffff 100%) !important; background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; animation: aq-shimmer 3.2s linear infinite; }
  .aq-rise { animation: aq-rise .8s cubic-bezier(.22,1,.36,1) both; }
  .aq-rise-2 { animation-delay: .15s; } .aq-rise-3 { animation-delay: .3s; }
  @media (max-width: 620px) { .aq-pad { padding-left: 22px !important; padding-right: 22px !important; } .aq-h1 { font-size: 26px !important; } }
</style>
</head>
<body style="margin:0;padding:0;background:${INK};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${INK};">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${INK};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;font-family:${font};color:#e8f1ff;">
  <tr><td style="padding:0 6px 18px;" dir="ltr">
    <a href="${siteUrl}" style="text-decoration:none;color:#ffffff;">
      <img src="${siteUrl}/brand/algoquant-icon-192.png" width="34" height="34" alt="" style="vertical-align:middle;border:0;">
      <span style="vertical-align:middle;font-family:'Montserrat',Arial,sans-serif;font-weight:800;font-size:19px;letter-spacing:-.2px;color:#ffffff;">&nbsp;AlgoQuant</span>
    </a>
  </td></tr>
  ${body}
  <tr><td style="padding:22px 10px 0;text-align:center;font-size:12px;line-height:18px;color:#5f7391;">
    AlgoQuant · <a href="${siteUrl}" style="color:#5f7391;">algoquant-sy.com</a>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

/** The mail the client gets right after sending a quote request. */
export function clientConfirmation({ name, service, details, message, lang, siteUrl, whatsapp }) {
  const ar = lang === "ar";
  const t = T[ar ? "ar" : "en"];
  const first = String(name).trim().split(/\s+/)[0] || name;
  const wa = whatsapp ? `https://wa.me/${whatsapp.replace(/\D/g, "")}` : "";
  const align = ar ? "right" : "left";

  const step = ([label, when], i) => {
    const done = i === 0;
    const active = i === 1;
    const dot = done
      ? `<span style="display:inline-block;width:26px;height:26px;line-height:26px;border-radius:13px;background:${BRAND};color:#fff;font-size:15px;font-weight:700;text-align:center;">&#10003;</span>`
      : active
        ? `<span class="aq-pulse" style="display:inline-block;width:26px;height:26px;border-radius:13px;background:#0e2a52;border:2px solid ${BRAND};box-sizing:border-box;text-align:center;line-height:22px;"><span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${CYAN};vertical-align:middle;"></span></span>`
        : `<span style="display:inline-block;width:26px;height:26px;border-radius:13px;border:2px solid ${LINE};box-sizing:border-box;"></span>`;
    return `<tr>
      <td width="40" valign="top" style="padding:0 0 16px;">${dot}</td>
      <td valign="top" style="padding:2px 0 16px;text-align:${align};">
        <div style="font-size:15px;font-weight:700;color:${i === 2 ? "#c9d7ea" : "#ffffff"};">${esc(label)}</div>
        <div style="font-size:13px;color:${active ? CYAN : MUTE};padding-top:2px;">${esc(when)}</div>
      </td></tr>`;
  };

  const rows = [[t.service, service], ...details.map((d) => [d.q, d.a])]
    .filter(([, a]) => a)
    .map(
      ([q, a]) => `<tr>
        <td style="padding:10px 0;border-top:1px solid ${LINE};font-size:13px;color:${MUTE};text-align:${align};" valign="top">${esc(q)}</td>
      </tr><tr>
        <td style="padding:0 0 10px;font-size:15px;color:#ffffff;font-weight:600;text-align:${align};">${nl2br(a)}</td>
      </tr>`,
    )
    .join("");

  const body = `
  <tr><td style="background:${CARD};border:1px solid ${LINE};border-radius:22px;overflow:hidden;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="line-height:0;font-size:0;">
        <img src="${siteUrl}/email/hero.gif" width="600" alt="" style="display:block;width:100%;max-width:600px;height:auto;border:0;border-radius:22px 22px 0 0;">
      </td></tr>
      <tr><td class="aq-pad" style="padding:30px 40px 8px;text-align:${align};">
        <h1 class="aq-h1 aq-rise" style="margin:0 0 12px;font-size:30px;line-height:1.2;font-weight:800;color:#ffffff;">${esc(t.hello(first))}</h1>
        <p class="aq-rise aq-rise-2" style="margin:0;font-size:16px;line-height:1.65;color:#c9d7ea;">${esc(t.lead)}</p>
      </td></tr>
      <tr><td class="aq-pad aq-rise aq-rise-3" style="padding:22px 40px 6px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:linear-gradient(135deg,#0e2a52,#091a36);background-color:#0d2547;border:1px solid #1d4a85;border-radius:16px;">
          <tr><td style="padding:18px 22px;text-align:center;">
            <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${CYAN};font-weight:700;">${esc(t.badgeLabel)}</div>
            <div class="aq-shimmer" style="font-size:34px;line-height:1.25;font-weight:800;color:#ffffff;padding-top:4px;">${esc(t.badge)}</div>
          </td></tr>
        </table>
      </td></tr>
      <tr><td class="aq-pad" style="padding:26px 40px 4px;text-align:${align};">
        <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${MUTE};font-weight:700;padding-bottom:16px;">${esc(t.stepsTitle)}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" dir="${ar ? "rtl" : "ltr"}">${t.steps.map(step).join("")}</table>
      </td></tr>
      <tr><td class="aq-pad" style="padding:8px 40px 6px;text-align:${align};">
        <div style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${MUTE};font-weight:700;padding-bottom:6px;">${esc(t.yours)}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table>
        ${message ? `<div style="margin-top:6px;padding:14px 16px;border-radius:12px;background:#08122a;border:1px solid ${LINE};font-size:14px;line-height:1.6;color:#c9d7ea;text-align:${align};"><div style="font-size:12px;color:${MUTE};padding-bottom:4px;">${esc(t.note)}</div>${nl2br(message)}</div>` : ""}
      </td></tr>
      <tr><td class="aq-pad" style="padding:26px 40px 10px;text-align:center;">
        ${wa ? `<a href="${wa}" style="display:inline-block;margin:0 4px 10px;padding:14px 24px;border-radius:12px;background:#10b981;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;">${esc(t.whatsapp)}</a>` : ""}
        <a href="${siteUrl}" style="display:inline-block;margin:0 4px 10px;padding:13px 24px;border-radius:12px;border:1px solid #2a4b7c;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;">${esc(t.site)}</a>
      </td></tr>
      <tr><td class="aq-pad" style="padding:4px 40px 30px;text-align:center;font-size:13px;color:${MUTE};">${esc(t.replyHint)}</td></tr>
    </table>
  </td></tr>
  <tr><td style="padding:16px 10px 0;text-align:center;font-size:12px;line-height:18px;color:#5f7391;">${esc(t.footer)}</td></tr>`;

  const subject = ar ? "وصلنا طلبك ✓ منرد عليك خلال ⁦24–48⁩ ساعة" : "We got your request ✓ We'll reply within 24–48 hours";
  const text = [
    t.hello(first),
    "",
    t.lead,
    `${t.badgeLabel}: ${t.badge}`,
    "",
    `${t.yours}:`,
    `${t.service}: ${service}`,
    ...details.map((d) => `${d.q}: ${d.a}`),
    message ? `${t.note}: ${message}` : "",
    "",
    wa ? `WhatsApp: ${wa}` : "",
    siteUrl,
  ]
    .filter((x) => x !== null)
    .join("\n");

  return { subject, html: shell({ lang, title: subject, preheader: t.preheader, body, siteUrl }), text };
}

/** The alert the team gets for every new quote request. Reply goes straight to the client. */
export function teamAlert({ id, name, email, phone, service, details, message, lang, site, siteUrl }) {
  const wa = phone ? `https://wa.me/${phone.replace(/\D/g, "")}` : "";
  const rows = [
    ["Name", name],
    ["Email", email],
    ["WhatsApp", phone],
    ["Service", service],
    ["Language", lang === "ar" ? "Arabic" : "English"],
    ["Site", site],
    ...details.map((d) => [d.q, d.a]),
  ]
    .filter(([, v]) => v)
    .map(
      ([k, v]) => `<tr>
        <td width="150" valign="top" style="padding:10px 12px 10px 0;border-top:1px solid ${LINE};font-size:13px;color:${MUTE};">${esc(k)}</td>
        <td valign="top" style="padding:10px 0;border-top:1px solid ${LINE};font-size:14px;color:#ffffff;font-weight:600;">${nl2br(v)}</td>
      </tr>`,
    )
    .join("");

  const body = `
  <tr><td style="background:${CARD};border:1px solid ${LINE};border-radius:22px;" class="aq-pad" >
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="padding:28px 32px 6px;">
        <span class="aq-pulse" style="display:inline-block;width:10px;height:10px;border-radius:5px;background:#34d399;vertical-align:middle;"></span>
        <span style="vertical-align:middle;font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#34d399;font-weight:700;">&nbsp;New quote request</span>
        <h1 style="margin:10px 0 4px;font-size:26px;line-height:1.25;font-weight:800;color:#ffffff;">${esc(name)} · ${esc(service)}</h1>
        <p style="margin:0;font-size:14px;color:${MUTE};">Reply within 24–48 hours. The client was told to expect that.</p>
      </td></tr>
      <tr><td style="padding:16px 32px 4px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr>
      ${message ? `<tr><td style="padding:10px 32px 0;"><div style="padding:14px 16px;border-radius:12px;background:#08122a;border:1px solid ${LINE};font-size:14px;line-height:1.6;color:#c9d7ea;"><div style="font-size:12px;color:${MUTE};padding-bottom:4px;">Message</div>${nl2br(message)}</div></td></tr>` : ""}
      <tr><td style="padding:22px 32px 28px;">
        ${email ? `<a href="mailto:${esc(email)}" style="display:inline-block;margin:0 6px 8px 0;padding:12px 20px;border-radius:12px;background:${BRAND};color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">Reply by email</a>` : ""}
        ${wa ? `<a href="${wa}" style="display:inline-block;margin:0 6px 8px 0;padding:12px 20px;border-radius:12px;background:#10b981;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">Open WhatsApp</a>` : ""}
        <a href="${siteUrl}/admin?tab=leads&amp;lead=${id}" style="display:inline-block;margin:0 6px 8px 0;padding:11px 20px;border-radius:12px;border:1px solid #2a4b7c;color:#ffffff;font-weight:700;font-size:14px;text-decoration:none;">Open in admin</a>
      </td></tr>
    </table>
  </td></tr>`;

  const subject = `New quote: ${service} · ${name}`.replace(/[\r\n]+/g, " ");
  const text = [
    `New quote request #${id}`,
    ...[
      ["Name", name],
      ["Email", email],
      ["WhatsApp", phone],
      ["Service", service],
      ["Language", lang],
      ["Site", site],
      ...details.map((d) => [d.q, d.a]),
      ["Message", message],
    ]
      .filter(([, v]) => v)
      .map(([k, v]) => `${k}: ${v}`),
    "",
    `${siteUrl}/admin?tab=leads&lead=${id}`,
  ].join("\n");

  return { subject, html: shell({ lang: "en", title: subject, preheader: `${service} · ${name}`, body, siteUrl }), text };
}

// ---------------- custom emails from the admin's Email page ----------------

/**
 * Presets for the Email page. {{name}} and {{service}} are filled in for each recipient.
 * Arabic is written in the same Syrian voice as the rest of the site.
 */
export const EMAIL_TEMPLATES = {
  followup: {
    label: "Follow-up",
    en: {
      subject: "Following up on your quote request, {{name}}",
      body: "Hi {{name}},\n\nThanks again for asking us about {{service}}. I wanted to check in and see if you have any questions, or anything you'd like to add before we put together your plan and price.\n\nYou can reply to this email or message us on WhatsApp, whichever is easier for you.\n\nBest,\nThe AlgoQuant team",
    },
    ar: {
      subject: "بخصوص طلب عرض السعر يا {{name}}",
      body: "أهلاً {{name}}،\n\nشكراً مرة تانية لأنك سألتنا عن {{service}}. حبينا نطمّن عليك ونشوف إذا عندك أي سؤال، أو شي بتحب تضيفه قبل ما نجهزلك الخطة والسعر.\n\nفيك ترد على هالإيميل أو تحكينا عالواتساب، متل ما بيريحك.\n\nمع التحية،\nفريق AlgoQuant",
    },
  },
  proposal: {
    label: "Proposal ready",
    en: {
      subject: "Your proposal for {{service}} is ready",
      body: "Hi {{name}},\n\nGood news: your proposal and price for {{service}} are ready.\n\nWe've laid out what we'll build, how long it will take and what it costs. Reply to this email or message us on WhatsApp and we'll walk you through it and answer any questions.\n\nBest,\nThe AlgoQuant team",
    },
    ar: {
      subject: "عرضك لـ {{service}} صار جاهز",
      body: "أهلاً {{name}}،\n\nخبر حلو: العرض والسعر لـ {{service}} صاروا جاهزين.\n\nكتبنالك شو رح نبني، قديش بياخد وقت، وقديش الكلفة. رد على هالإيميل أو احكينا عالواتساب ومنشرحلك كل شي ومنجاوب على كل أسئلتك.\n\nمع التحية،\nفريق AlgoQuant",
    },
  },
  thanks: {
    label: "Thank you",
    en: {
      subject: "Thank you, {{name}}",
      body: "Hi {{name}},\n\nThank you for working with us on {{service}}. It was a real pleasure.\n\nIf you need anything later, a change, a new feature or a whole new project, just reply to this email. We're always here.\n\nBest,\nThe AlgoQuant team",
    },
    ar: {
      subject: "شكراً إلك يا {{name}}",
      body: "أهلاً {{name}}،\n\nشكراً لأنك اشتغلت معنا على {{service}}، كانت تجربة حلوة كتير.\n\nإذا احتجت أي شي بعدين، تعديل أو ميزة جديدة أو مشروع جديد كامل، رد على هالإيميل بس. نحنا دايماً موجودين.\n\nمع التحية،\nفريق AlgoQuant",
    },
  },
  blank: {
    label: "Blank",
    en: { subject: "", body: "" },
    ar: { subject: "", body: "" },
  },
};

const FALLBACK = {
  en: { name: "there", service: "your project" },
  ar: { name: "صديقنا", service: "مشروعك" },
};

/** Fills {{name}} and {{service}} (any spacing, any case). Missing values get a friendly word instead of a blank. */
export function fillPlaceholders(text = "", { name, service, lang } = {}) {
  const fb = FALLBACK[lang === "ar" ? "ar" : "en"];
  const first = String(name || "").trim().split(/\s+/)[0];
  const values = { name: first || fb.name, service: String(service || "").trim() || fb.service };
  return String(text).replace(/\{\{\s*(name|service)\s*\}\}/gi, (_, k) => values[k.toLowerCase()]);
}

const CUSTOM_T = {
  en: { whatsapp: "Chat with us on WhatsApp", site: "Visit AlgoQuant", replyHint: "Just reply to this email to reach our team." },
  ar: { whatsapp: "احكينا عالواتساب", site: "زور AlgoQuant", replyHint: "رد على هالإيميل بس، وبيوصل لفريقنا مباشرة." },
};

/**
 * A message written in the admin, in the same branded shell as clientConfirmation.
 * `subject` and `body` are plain text: {{name}} / {{service}} are filled from `name` and `service`, then
 * everything is escaped. Returns the filled-in `body` too, so the caller can store exactly what was sent.
 */
export function customEmail({ subject, body, lang, name, service, whatsapp, siteUrl }) {
  const ar = lang === "ar";
  const t = CUSTOM_T[ar ? "ar" : "en"];
  const align = ar ? "right" : "left";
  const wa = whatsapp ? `https://wa.me/${String(whatsapp).replace(/\D/g, "")}` : "";
  const fill = (v) => fillPlaceholders(v, { name, service, lang });
  // no line breaks in a subject: they would become extra mail headers
  const cleanSubject = fill(subject).replace(/[\r\n]+/g, " ").trim();
  const text = fill(body);
  const preheader = text.replace(/\s+/g, " ").trim().slice(0, 110);

  const html = `
  <tr><td style="background:${CARD};border:1px solid ${LINE};border-radius:22px;overflow:hidden;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
      <tr><td style="height:4px;line-height:4px;font-size:0;background:${BRAND};background-image:linear-gradient(90deg,${BRAND},${CYAN});border-radius:22px 22px 0 0;">&nbsp;</td></tr>
      <tr><td class="aq-pad" style="padding:34px 40px 8px;text-align:${align};" dir="${ar ? "rtl" : "ltr"}">
        <h1 class="aq-h1" style="margin:0 0 18px;font-size:24px;line-height:1.3;font-weight:800;color:#ffffff;">${esc(cleanSubject)}</h1>
        <div style="font-size:16px;line-height:1.75;color:#c9d7ea;">${nl2br(text)}</div>
      </td></tr>
      <tr><td class="aq-pad" style="padding:26px 40px 10px;text-align:center;">
        ${wa ? `<a href="${esc(wa)}" style="display:inline-block;margin:0 4px 10px;padding:14px 24px;border-radius:12px;background:#10b981;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;">${esc(t.whatsapp)}</a>` : ""}
        <a href="${esc(siteUrl)}" style="display:inline-block;margin:0 4px 10px;padding:13px 24px;border-radius:12px;border:1px solid #2a4b7c;color:#ffffff;font-weight:700;font-size:15px;text-decoration:none;">${esc(t.site)}</a>
      </td></tr>
      <tr><td class="aq-pad" style="padding:4px 40px 30px;text-align:center;font-size:13px;color:${MUTE};">${esc(t.replyHint)}</td></tr>
    </table>
  </td></tr>`;

  const plain = [text, "", wa ? `WhatsApp: ${wa}` : "", siteUrl].filter((x) => x !== "").join("\n");
  return {
    subject: cleanSubject,
    html: shell({ lang: ar ? "ar" : "en", title: cleanSubject, preheader, body: html, siteUrl: esc(siteUrl) }),
    text: plain,
    body: text,
  };
}
