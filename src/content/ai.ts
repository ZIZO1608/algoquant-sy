import {
  Bot, Building2, CalendarCheck, ChefHat, HeartPulse, LayoutTemplate, MessageCircle, MessagesSquare,
  Monitor, Repeat, ShoppingBag, ShoppingCart, Store, Truck, UserRound, Users, Warehouse, QrCode, Zap, Send,
  type LucideIcon,
} from "lucide-react";
import { l, type L } from "../lib/i18n";

export type Item = { key: string; icon: LucideIcon; name: L; tag?: L; desc: L };

export const agents: Item[] = [
  { key: "agent_dine", icon: ChefHat, name: l("Dine Agent", "Dine Agent"), tag: l("Restaurants & cafés", "مطاعم وكافيهات"), desc: l("Takes orders, shares the menu, books tables and answers questions about delivery times.", "بياخد الطلبات، بيبعت المنيو، بيحجز طاولات، وبيجاوب عن أوقات التوصيل.") },
  { key: "agent_stay", icon: Building2, name: l("Stay Agent", "Stay Agent"), tag: l("Hotels & rentals", "فنادق وشقق"), desc: l("Checks room availability, takes bookings, and answers guests before and during their stay.", "بيشيّك على الغرف المتاحة، بياخد الحجوزات، وبيجاوب الضيوف قبل وخلال إقامتهم.") },
  { key: "agent_route", icon: Truck, name: l("Route Agent", "Route Agent"), tag: l("Delivery & logistics", "توصيل ولوجستيات"), desc: l("Tracks orders, updates customers on delivery status and handles common complaints.", "بيتتبّع الطلبات، بيحدّث الزباين عن حالة التوصيل، وبيتعامل مع الشكاوى الشائعة.") },
  { key: "agent_care", icon: HeartPulse, name: l("Care Agent", "Care Agent"), tag: l("Clinics & medical centers", "عيادات ومراكز طبية"), desc: l("Books appointments, sends reminders and answers general questions about services.", "بيحجز المواعيد، بيبعت تذكيرات، وبيجاوب الأسئلة العامة عن الخدمات.") },
  { key: "agent_retail", icon: ShoppingBag, name: l("Retail Agent", "Retail Agent"), tag: l("Shops & e-commerce", "محلات ومتاجر"), desc: l("Recommends products, checks stock and moves customers toward checkout.", "بيقترح منتجات، بيشيّك على المخزون، وبيوصّل الزبون للدفع.") },
  { key: "agent_persona", icon: UserRound, name: l("Persona Agent", "Persona Agent"), tag: l("Personal assistant", "مساعد شخصي"), desc: l("Your own AI assistant for scheduling, notes, emails and daily tasks.", "مساعدك الذكي الخاص للمواعيد والملاحظات والإيميلات ومهام اليوم.") },
];

export const core: Item[] = [
  { key: "core_crm", icon: Users, name: l("Core CRM", "Core CRM"), desc: l("Customers, leads, follow-ups, sales pipeline and team tasks in one place.", "الزباين، العملاء المحتملين، المتابعات، مسار المبيعات ومهام الفريق بمكان واحد.") },
  { key: "core_erp", icon: Warehouse, name: l("Core ERP", "Core ERP"), desc: l("Inventory, purchasing, invoices, accounts, HR and reports.", "المخزون، المشتريات، الفواتير، الحسابات، الموارد البشرية والتقارير.") },
  { key: "core_pos", icon: ShoppingCart, name: l("Core POS", "Core POS"), desc: l("Fast checkout, receipts, shifts, stock sync and daily sales reports.", "بيع سريع، فواتير، ورديات، مزامنة المخزون وتقارير المبيعات اليومية.") },
];

export const launch: Item[] = [
  { key: "launch_landing", icon: LayoutTemplate, name: l("Landing Page", "صفحة هبوط"), desc: l("One page built to sell a single offer or campaign.", "صفحة وحدة مبنية لتبيع عرض أو حملة واحدة.") },
  { key: "launch_company", icon: Monitor, name: l("Company Website", "موقع شركة"), desc: l("Multi-page website with your services, portfolio and contact.", "موقع متعدد الصفحات فيه خدماتك وأعمالك وطرق التواصل.") },
  { key: "launch_store", icon: Store, name: l("E-commerce Store", "متجر إلكتروني"), desc: l("Product catalog, cart, payments and order management.", "كتالوج منتجات، سلة، دفع، وإدارة طلبات.") },
  { key: "launch_menu", icon: QrCode, name: l("Digital Menu", "منيو ديجيتال"), desc: l("QR menu for restaurants and cafés, easy to update.", "منيو QR للمطاعم والكافيهات، سهل التعديل.") },
];

export const reach: Item[] = [
  { key: "reach_comment_dm", icon: MessageCircle, name: l("Comment-to-DM", "Comment-to-DM"), desc: l("Someone comments a keyword, they instantly get your offer in DMs.", "حدا بيعلّق بكلمة معيّنة، بيوصله عرضك فوراً عالخاص.") },
  { key: "reach_auto_replies", icon: Zap, name: l("Auto Replies", "ردود تلقائية"), desc: l("Instant answers to common questions on every channel.", "أجوبة فورية عالأسئلة المتكررة على كل القنوات.") },
  { key: "reach_lead_capture", icon: CalendarCheck, name: l("Lead Capture", "جمع العملاء"), desc: l("Collects names and numbers and sends them to your CRM or sheet.", "بيجمع الأسماء والأرقام وبيبعتها عالـ CRM أو الشيت.") },
  { key: "reach_followups", icon: Repeat, name: l("Follow-up Flows", "رسائل متابعة"), desc: l("Automatic reminders to people who didn't reply or buy.", "تذكيرات تلقائية للي ما ردّوا أو ما اشتروا.") },
];

export const socialPoints: L[] = [
  l("Replies to DMs and comments 24/7 in your brand voice", "بيرد على الرسائل والتعليقات 24/7 بأسلوب علامتك"),
  l("Understands Arabic, English and local dialects", "بيفهم العربي والإنكليزي واللهجات المحلية"),
  l("Sends prices, photos and booking links on request", "بيبعت الأسعار والصور وروابط الحجز عند الطلب"),
  l("Hands the chat to your team when a human is needed", "بيحوّل المحادثة لفريقك لما تحتاج شخص حقيقي"),
  l("Weekly report: messages, leads and top questions", "تقرير أسبوعي: الرسائل، العملاء، وأكتر الأسئلة"),
];

export const serviceGroups = [
  { to: "/agents", icon: Bot, label: l("AI Agents", "وكلاء الذكاء الاصطناعي"), desc: l("6 agents for every kind of business", "6 وكلاء لكل نوع شغل") },
  { to: "/systems", icon: Warehouse, label: l("Core Systems", "أنظمة الأعمال"), desc: l("CRM, ERP and POS", "CRM و ERP و POS") },
  { to: "/websites", icon: Monitor, label: l("Websites", "المواقع"), desc: l("Landing pages to full stores", "من صفحة هبوط لمتجر كامل") },
  { to: "/automations", icon: MessagesSquare, label: l("Automations", "الأتمتة"), desc: l("Reach + Social Agent", "Reach و Social Agent") },
];

export const steps: { name: L; desc: L }[] = [
  { name: l("Discover", "نتعرّف"), desc: l("A short call to understand your business and goals.", "اتصال قصير لنفهم شغلك وأهدافك.") },
  { name: l("Propose", "نقترح"), desc: l("A clear scope, timeline and price, with no surprises.", "نطاق عمل وجدول زمني وسعر واضحين، بلا مفاجآت.") },
  { name: l("Design", "نصمّم"), desc: l("Your brand, your colors, approved before we build.", "علامتك وألوانك، بموافقتك قبل ما نبني.") },
  { name: l("Build & Test", "نبني ونختبر"), desc: l("Built and tested in both languages, on desktop and mobile.", "بناء واختبار باللغتين، عالكمبيوتر والموبايل.") },
  { name: l("Launch & Support", "نطلق وندعم"), desc: l("We go live together and stay with you after launch.", "منطلق سوا ومنضل معك بعد الإطلاق.") },
];

export const SendIcon = Send;
