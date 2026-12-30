// Made-up data for the screenshots in the guide and for checking the admin tours. Never run it on real data: it stops if
// there is a lead or a bot already. Names, addresses and numbers are invented.
//   1. DATA_DIR=<empty folder> PORT=3199 ADMIN_PASSWORD=… SESSION_SECRET=… MARKET_ALERTS=off INDICATOR_STUDY=off node server/index.mjs
//   2. DATA_DIR=<the same folder> node user-guide/seed.mjs
//   3. GUIDE_PASS=… python capture.py user-guide/shots.json --out user-guide/shots
//      Arabic pictures: node user-guide/shots-ar.mjs shots.ar.json, then the same command with that file
import Database from "better-sqlite3";
import { join } from "node:path";

if (!process.env.DATA_DIR) throw new Error("Set DATA_DIR to the demo folder.");
const db = new Database(join(process.env.DATA_DIR, "algoquant.db"), { fileMustExist: true });
if (db.prepare("SELECT (SELECT COUNT(*) FROM leads) + (SELECT COUNT(*) FROM bots) AS n").get().n) throw new Error("This database already has data. Use an empty folder.");

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const now = Date.now();
const ago = (ms) => new Date(now - ms).toISOString();
const day = (ms) => ago(ms).slice(0, 10);
const insert = (table, row) => db.prepare(`INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.keys(row).map(() => "?").join(", ")})`).run(...Object.values(row)).lastInsertRowid;
// the same "random" numbers every time
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = (list) => list[Math.floor(rnd() * list.length)];

db.transaction(() => {
  // ----- visits: this month a little better than the last -----
  for (let d = 59; d >= 0; d--) {
    const views = Math.round((d < 30 ? 130 : 108) * (0.75 + rnd() * 0.5));
    for (let i = 0; i < views; i++) {
      const site = rnd() < 0.55 ? "trading" : "ai";
      const row = {
        visitor_id: `v${d}-${Math.floor(rnd() * views * 0.32)}`, site, type: "pageview",
        path: pick(site === "ai" ? ["/", "/agents", "/systems", "/websites", "/contact"] : ["/", "/bots", "/markets", "/indicators", "/opportunities"]),
        ref: pick(["", "", "google.com", "google.com", "instagram.com", "facebook.com", "t.me"]), lang: rnd() < 0.7 ? "ar" : "en", device: rnd() < 0.72 ? "mobile" : "desktop",
        country: pick(["SY", "SY", "SY", "AE", "DE", "TR", "SA", "LB"]), meta: null, created_at: ago(d * DAY + rnd() * 20 * HOUR),
      };
      insert("events", row);
      if (site === "trading" && rnd() < 0.02) insert("events", { ...row, type: "orbex_click" });
      if (site === "trading" && rnd() < 0.06) insert("events", { ...row, type: "practice_trade" });
    }
  }

  // ----- leads -----
  const answers = JSON.stringify([{ q: "How many people will use it?", a: "6 to 15" }, { q: "What do you use today?", a: "Excel" }, { q: "When do you want to start?", a: "Within a month" }]);
  const leads = [
    ["ai", "هبة درويش", "heba.d@example.com", "Dine Agent", "won", "ar", 34 * DAY],
    ["ai", "أحمد العلي", "ahmad.ali@example.com", "Stay Agent", "lost", "ar", 28 * DAY],
    ["ai", "Tarek Hamdan", "tarek.hamdan@example.com", "Core ERP", "qualified", "en", 24 * DAY],
    ["ai", "Khaled Nasser", "+963 933 000 587", "Comment-to-DM", "won", "en", 22 * DAY],
    ["ai", "Maya Youssef", "maya.y@example.com", "E-commerce Store", "contacted", "en", 6 * DAY],
    ["ai", "سارة منصور", "sara.mansour@example.com", "Company Website", "qualified", "ar", 4 * DAY],
    ["ai", "Lara Haddad", "+963 944 000 763", "Landing Page", "contacted", "en", 3 * DAY],
    ["ai", "Omar Al-Saleh", "omar.saleh@example.com", "Core CRM", "contacted", "en", 2.2 * DAY],
    ["trading", "Nour Kassab", "@nour.kassab", "", "new", "en", 2 * DAY],
    ["ai", "لين الخطيب", "+963 955 000 214", "Core POS", "new", "ar", 1.2 * DAY],
    ["ai", "Fadi Saab", "fadi.saab@example.com", "Auto Replies", "new", "en", 5 * HOUR],
    ["ai", "Rami Haddad", "rami.haddad@example.com", "Dine Agent", "new", "en", 3 * HOUR],
  ];
  for (const [site, name, contact, service, status, lang, t] of leads)
    insert("leads", {
      site, name, contact, service, status, lang, created_at: ago(t), reminded_at: ago(HOUR), details: name === "Omar Al-Saleh" ? answers : "[]",
      message: name === "Omar Al-Saleh" ? "We want one place for our customers and follow-ups." : "", notes: name === "Omar Al-Saleh" ? "Called on Sunday. Wants a demo with the sales team." : "",
    });

  // ----- chats with Algo -----
  const chat = (id, site, t, lines) => lines.forEach((content, i) => insert("chats", { session_id: id, site, role: i % 2 ? "assistant" : "user", content, created_at: ago(t - i * 60_000) }));
  chat("s-demo-1", "ai", HOUR, ["Hi, can your AI agent take restaurant reservations on WhatsApp?", "Yes. The Dine Agent answers on WhatsApp and Instagram, takes table bookings, shares the menu and replies in Arabic or English. Want me to open a quote request for you?", "Yes, we have 2 branches.", 'Great. Press "Get a quote" on the Dine Agent page and add both branches.']);
  chat("s-demo-2", "trading", 6 * HOUR, ["شو الفرق بين وضع التدريب والحساب الحقيقي؟", "وضع التدريب بيستخدم رصيد وهمي على أسعار حقيقية، بلا أي مخاطرة."]);
  chat("s-demo-3", "ai", 19 * HOUR, ["How much is a POS system for a clothing shop?", "It depends on the number of branches and tills. Send a quote request and the team will answer you."]);
  chat("s-demo-4", "trading", 1.2 * DAY, ["Does the Gold Scalper work on MT4?", "It is made for MetaTrader 5."]);
  chat("s-demo-5", "ai", 2 * DAY, ["بدي موقع لشركتي مع صفحة للمنتجات", "أكيد. احكيلنا عن شركتك من صفحة طلب عرض السعر وبنرجعلك."]);

  // ----- what the sites show -----
  const bot = (name, platform, market, desc_en, desc_ar, sort, visible, extra = {}) => insert("bots", { name, platform, market, desc_en, desc_ar, sort, visible, file_url: visible ? "https://example.com/bot.ex5" : "", image_url: `/og/${sort % 2 ? "trading" : "ai"}.png`, created_at: ago(50 * DAY), ...extra });
  const gold = bot("Gold Scalper", "MQL5", "XAUUSD", "Short trades on gold during the London and New York sessions, with a fixed stop loss.", "صفقات قصيرة على الذهب خلال جلستي لندن ونيويورك، مع وقف خسارة ثابت.", 1, 1, { profit_pct: 12.4, win_rate: 68, max_dd: 6.1, results_period: "Nov 2026", results_at: ago(20 * DAY) });
  bot("EURUSD Trend Rider", "MQL4", "EURUSD", "Follows the daily trend on EURUSD and holds trades for one to three days.", "يتبع الاتجاه اليومي على EURUSD ويحتفظ بالصفقة من يوم إلى ثلاثة أيام.", 2, 1, { profit_pct: 7.8, win_rate: 61, max_dd: 4.4, results_period: "Nov 2026", results_at: ago(20 * DAY) });
  bot("BTC Momentum", "MQL5", "BTCUSD", "Trades strong Bitcoin moves after a breakout. Still in testing.", "يتداول حركات البيتكوين القوية بعد الاختراق. ما زال قيد الاختبار.", 3, 0);
  const service = (category, title_en, title_ar, desc_en, price_en, visible, sort) => insert("services", { category, title_en, title_ar, desc_en, price_en, visible, sort, created_at: ago(40 * DAY) });
  service("agents", "Gym Agent", "وكيل النوادي الرياضية", "Answers members on WhatsApp, books classes and reminds them about renewals.", "$150 / month", 1, 1);
  service("systems", "Clinic Booking System", "نظام حجوزات العيادات", "Appointments, patient files and SMS reminders in one place.", "$800", 1, 2);
  service("automations", "Review Requests", "طلب التقييمات", "Asks happy customers for a Google review after each visit.", "", 0, 3);

  // ----- email, notifications, log -----
  const mail = (to_addr, to_name, subject, lang, t, error = "") => insert("emails", { to_addr, to_name, subject, lang, body: `Hello ${to_name},\n\nThank you for your request.`, status: error ? "failed" : "sent", error, created_at: ago(t) });
  mail("heba.d@example.com", "هبة درويش", "شكراً لثقتك بـ AlgoQuant", "ar", 31 * DAY);
  mail("tarek.hamdan@example.con", "Tarek Hamdan", "About your Core ERP request", "en", 23 * DAY, "550 5.1.1 Recipient address rejected: domain not found");
  mail("maya.y@example.com", "Maya Youssef", "About your E-commerce Store request", "en", 5 * DAY);
  mail("sara.mansour@example.com", "سارة منصور", "عرض السعر لموقع شركتكم جاهز", "ar", 3 * DAY);
  mail("omar.saleh@example.com", "Omar Al-Saleh", "About your Core CRM request", "en", 2 * DAY);
  const note = (type, title, body, link, read, t) => insert("notifications", { type, title, body, link, read, created_at: ago(t) });
  note("lead", "New lead: Nour Kassab", "Trading site · @nour.kassab", "/admin?tab=leads&lead=9", 1, 2 * DAY);
  note("chat", "New Algo chat · Trading", "شو الفرق بين وضع التدريب والحساب الحقيقي؟", "/admin?tab=chats&chat=s-demo-2", 1, 6 * HOUR);
  note("lead", "New lead: Fadi Saab", "Auto Replies · fadi.saab@example.com", "/admin?tab=leads&lead=11", 0, 5 * HOUR);
  note("lead", "New lead: Rami Haddad", "Dine Agent · rami.haddad@example.com", "/admin?tab=leads&lead=12", 0, 3 * HOUR);
  note("chat", "New Algo chat · AI", "Hi, can your AI agent take restaurant reservations on WhatsApp?", "/admin?tab=chats&chat=s-demo-1", 0, HOUR);
  for (let i = 0; i < 64; i++) insert("push_subs", { endpoint: `https://example.invalid/${i}`, p256dh: "demo", auth: "demo", audience: "visitor", site: i < 38 ? "trading" : "ai", lang: i % 3 ? "ar" : "en", device: "Android · Chrome", topics: "all", created_at: ago(rnd() * 50 * DAY) });
  const sent = (title_en, title_ar, site, n, clicks, kind, topic, t) => insert("broadcasts", { title_en, title_ar, body_en: title_en, body_ar: title_ar, site, sent: n, clicks, kind, topic, created_at: ago(t) });
  sent("Bitcoin moved 3%", "البيتكوين تحرّك 3%", "trading", 31, 9, "market", "market", 33 * DAY);
  sent("New: Gym Agent", "جديد: وكيل النوادي الرياضية", "ai", 18, 4, "service", "services", 25 * DAY);
  sent("November results are in", "نتائج تشرين الثاني جاهزة", "trading", 29, 11, "results", "results", 20 * DAY);
  sent("Happy holidays from AlgoQuant", "كل عام وأنتم بخير من AlgoQuant", "all", 52, 13, "manual", "", 3 * DAY);
  const log = (action, detail, t, ip = "203.0.113.27") => insert("audit_log", { action, detail, ip, created_at: ago(t) });
  log("login.failed", "", 30 * HOUR, "198.51.100.88");
  log("login", "", 29 * HOUR);
  log("lead.status", "Omar Al-Saleh: new → contacted", 28 * HOUR);
  log("prices.update", "", 26 * HOUR);
  log("bot.update", "Gold Scalper", 23 * HOUR);
  log("settings.update", "whatsapp", 6 * HOUR);
  log("backup.download", "", 5 * HOUR);

  // ----- opportunities, market view, extra indicators -----
  const opp = (symbol, tf, side, entry, stop, target, status, t, extra = {}) => insert("opportunities", { source: "auto", symbol, tf, side, entry, stop, target, status, agree: 4, total: 6, opened_at: ago(t), expires_at: ago(t - 5 * DAY), ...extra });
  opp("EURUSD", "H4", -1, 1.0912, 1.0948, 1.0858, "target", 6 * DAY, { closed_at: ago(4 * DAY), close_price: 1.0858, result_pct: 0.49 });
  opp("BTCUSD", "D1", 1, 91200, 88400, 95400, "stop", 5 * DAY, { closed_at: ago(3 * DAY), close_price: 88400, result_pct: -3.07 });
  opp("GBPUSD", "H1", 1, 1.2684, 1.2651, 1.2734, "expired", 4 * DAY, { closed_at: ago(3 * DAY), close_price: 1.2691, result_pct: 0.06 });
  opp("XAUUSD", "H4", 1, 4412.5, 4376, 4467, "open", 7 * HOUR, { note_en: "Wait for the hourly close before you decide.", note_ar: "انتظر إغلاق شمعة الساعة قبل أن تقرر." });
  opp("ETHUSD", "H4", -1, 3120, 3205, 2990, "draft", 40 * 60_000, { agree: 5 });
  const text = (en, ar) => ({ en, ar });
  const view = (status, t, h, s) => insert("market_briefs", { source: "rules", status, created_at: ago(t), body: JSON.stringify({ v: 2, headline: h, summary: s, markets: {} }) });
  view("published", 13 * HOUR, text("Gold holds its gains, the dollar is quiet", "الذهب يحافظ على مكاسبه والدولار هادئ"), text("Gold stays above its daily average. EURUSD moves in a narrow range.", "يبقى الذهب فوق متوسطه اليومي. ويتحرك EURUSD ضمن نطاق ضيق."));
  view("draft", 3 * HOUR, text("Gold steady before the US data", "الذهب مستقر قبل البيانات الأمريكية"), text("Gold is little changed. Traders wait for the US numbers this afternoon.", "الذهب شبه ثابت. والمتداولون ينتظرون الأرقام الأمريكية بعد الظهر."));
  insert("market_notes", { text: "US jobs report on Friday at 13:30 UTC. Careful with gold.", until: day(-4 * DAY), created_at: ago(8 * HOUR) });
  insert("custom_indicators", { name_en: "Session Boxes", name_ar: "مربعات الجلسات", desc_en: "Marks the London and New York sessions on the chart.", desc_ar: "يحدد جلستي لندن ونيويورك على الشارت.", source: "Orbex", platform: "MT5", sort: 1, created_at: ago(12 * DAY) });
  insert("custom_indicators", { name_en: "Spread Meter", name_ar: "عداد السبريد", desc_en: "Shows the spread while you trade.", desc_ar: "يعرض السبريد أثناء التداول.", source: "AlgoQuant", platform: "MT4", visible: 0, sort: 2, created_at: ago(9 * DAY) });

  // ----- developers and ideas -----
  const sub = (row) => insert("submissions", { token: `demo-${row.title}`, phone: "", platform: "MQL5", terms_version: "2026-12", lang: "en", updated_at: row.created_at, ...row });
  const london = sub({ kind: "bot", status: "testing", name: "Yazan Darwish", email: "yazan.d@example.com", title: "London Open Range", market: "GBPUSD", description: "Trades the break of the first London hour. One trade a day, closed before New York ends.", risk_notes: "Weak on days with big news.", price: "$120", wants_share: 60, tests: JSON.stringify({ profit: 8.2, win: 57, dd: 5.3, period: "Nov 2026", note: "Steady on GBPUSD. Weak on news days." }), created_at: ago(4 * DAY) });
  insert("submission_messages", { submission_id: london, who: "dev", body: "Hello, did you have time to test it?", created_at: ago(9 * HOUR) });
  sub({ kind: "bot", status: "new", name: "سامر حداد", email: "samer.h@example.com", title: "Gold Night Trader", market: "XAUUSD", description: "Quiet trades on gold at night, with a stop on each one.", price: "$80", wants_share: 50, lang: "ar", created_at: ago(20 * HOUR) });
  sub({ kind: "idea", status: "planned", name: "Hala Issa", email: "hala.i@example.com", title: "A bot that stops trading before big news", market: "All", description: "It should read the calendar and stay out one hour before red news.", created_at: ago(11 * DAY) });
  sub({ kind: "idea", status: "new", name: "Karim Aziz", email: "karim.a@example.com", title: "Weekly gold report by email", market: "XAUUSD", description: "A short summary every Sunday.", created_at: ago(2 * DAY) });

  // ----- customers, and what they have -----
  const customer = (name, email, t, seen, verified = true) => insert("accounts", { name, email, password_hash: "demo", verified_at: verified ? ago(t) : null, terms_version: "2026-12", terms_at: ago(t), created_at: ago(t), seen_at: ago(seen) });
  customer("Dana Khoury", "dana.k@example.com", 3 * DAY, 2 * DAY, false);
  customer("Bassel Omar", "bassel.o@example.com", 12 * DAY, 26 * HOUR);
  const salma = customer("Salma Rahal", "salma.r@example.com", 18 * DAY, 2 * HOUR);
  db.prepare("UPDATE bots SET locked = 1, lock_seen_at = ? WHERE id = ?").run(ago(15 * DAY), gold);
  insert("bot_files", { bot_id: gold, path: "GoldScalper.ex5", store: "demo-1", size: 184_320, deliver: 1, created_at: ago(16 * DAY) });
  insert("bot_files", { bot_id: gold, path: "How to install.pdf", store: "demo-2", size: 420_000, deliver: 1, created_at: ago(16 * DAY) });
  insert("bot_files", { bot_id: gold, path: "GoldScalper.mq5", store: "demo-3", size: 61_000, deliver: 0, created_at: ago(16 * DAY) });
  const grant = insert("bot_grants", { bot_id: gold, account_id: salma, max_accounts: 1, expires_at: ago(-60 * DAY), note: "Paid by transfer", downloads: 2, created_at: ago(14 * DAY) });
  insert("bot_accounts", { grant_id: grant, login: "50012345", added_at: ago(14 * DAY), seen_at: ago(3 * HOUR), server: "Orbex-Demo", demo: 1 });
  insert("access_codes", { code_hash: "demo-1", hint: "K7QD", note: "Salma, opened her Orbex account", created_at: ago(6 * DAY), used_at: ago(5 * DAY) });
  insert("access_codes", { code_hash: "demo-2", hint: "M2XP", note: "Bassel", created_at: ago(DAY) });

  // ----- the Instagram agent -----
  const ig = (id, name, username, attention, t, lines) => {
    insert("ig_contacts", { id, name, username, attention, last_in: now - t, last_at: now - t, created_at: ago(t + HOUR) });
    lines.forEach(([role, content, status], i) => insert("ig_messages", { contact_id: id, role, content, status, created_at: now - t - (lines.length - 1 - i) * 60_000 }));
  };
  ig("demo-1", "Rita Mansour", "rita.mansour", "", 12 * 60_000, [["user", "Hi! Can your agent answer my shop's messages at night?", "received"], ["agent", "Hi Rita! Yes, it answers day and night on Instagram and WhatsApp. How many messages do you get on a normal day?", "draft"]]);
  ig("demo-2", "Ziad Farah", "ziad.farah", "The customer asked for a person", 50 * 60_000, [["user", "I want to talk to someone about a contract.", "received"], ["agent", "Of course. Someone from the team will write to you here.", "sent"]]);
  ig("demo-3", "مطعم الياسمين", "yasmin.rest", "", 7 * HOUR, [["user", "مرحبا، عندكم وكيل للمطاعم؟", "received"], ["agent", "أهلاً! نعم، يأخذ الحجوزات ويرد على أسئلة المنيو.", "sent"]]);

  for (const [k, v] of Object.entries({ legal_entity: "Example Company LLC", legal_law: "Example country", opps_mode: "review", brief_mode: "review", ig_mode: "draft", orbex_referral_url: "https://www.orbex.com/?ref=example", whatsapp: "+963 944 000 111", ig_last_webhook: ago(12 * 60_000) }))
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value").run(k, v);
})();
console.log("Demo data written.");
