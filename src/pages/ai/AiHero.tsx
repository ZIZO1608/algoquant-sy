import { AnimatePresence, motion, useInView } from "framer-motion";
import { RollText } from "../../components/RollText";
import { ArrowRight, CornerDownLeft, Sparkles, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Magnetic, SplitWords } from "../../components/motion";
import { NeuralField } from "../../components/NeuralField";
import { agents, core, launch, reach } from "../../content/ai";
import { l, useI18n, type L } from "../../lib/i18n";
import { GlowText } from "../../components/GlowText";
import { track } from "../../lib/track";

type Match = { key: string; icon: LucideIcon; name: L; why: L; to: string; words: string[] };

const find = (list: { key: string; icon: LucideIcon; name: L }[], key: string) => list.find((x) => x.key === key)!;

/** What the finder can suggest, and the words (English + Arabic) that point to each one. */
const MATCHES: Match[] = [
  { ...find(agents, "agent_dine"), why: l("Takes orders, sends the menu and books tables 24/7.", "بياخد الطلبات، بيبعت المنيو وبيحجز طاولات 24/7."), to: "/agents", words: ["restaurant", "cafe", "café", "coffee", "food", "kitchen", "pizza", "burger", "shawarma", "bakery", "menu", "مطعم", "كافيه", "قهوة", "أكل", "اكل", "شاورما", "مخبز", "فلافل", "بيتزا", "منيو"] },
  { ...find(agents, "agent_stay"), why: l("Answers guests and fills your rooms without a front desk queue.", "بيجاوب الضيوف وبيعبّي غرفك بلا طابور عالاستقبال."), to: "/agents", words: ["hotel", "rental", "apartment", "airbnb", "resort", "hostel", "booking", "room", "فندق", "شقق", "شقة", "منتجع", "غرف", "حجوزات", "ايجار", "إيجار"] },
  { ...find(agents, "agent_route"), why: l("Tells customers where their order is, before they ask.", "بيخبّر الزبون وين صار طلبه، قبل ما يسأل."), to: "/agents", words: ["delivery", "shipping", "logistics", "courier", "cargo", "transport", "توصيل", "شحن", "نقل", "لوجستيات", "مندوب"] },
  { ...find(agents, "agent_care"), why: l("Books appointments and sends reminders so fewer patients miss them.", "بيحجز المواعيد وبيبعت تذكيرات ليقلّ الغياب."), to: "/agents", words: ["clinic", "doctor", "dentist", "dental", "medical", "hospital", "pharmacy", "beauty", "salon", "spa", "عيادة", "دكتور", "طبيب", "أسنان", "اسنان", "مشفى", "صيدلية", "تجميل", "صالون"] },
  { ...find(agents, "agent_retail"), why: l("Recommends products, checks stock and walks shoppers to checkout.", "بيقترح منتجات، بيشيّك عالمخزون، وبيوصّل الزبون للدفع."), to: "/agents", words: ["shop", "store", "clothes", "fashion", "retail", "boutique", "electronics", "phones", "cosmetics", "محل", "متجر", "ألبسة", "البسة", "ملابس", "موبايلات", "الكترونيات", "عطور", "مكياج"] },
  { ...find(agents, "agent_persona"), why: l("Your own assistant for meetings, emails and daily tasks.", "مساعدك الخاص للمواعيد والإيميلات ومهام اليوم."), to: "/agents", words: ["assistant", "personal", "schedule", "calendar", "emails", "freelancer", "مساعد", "شخصي", "مواعيدي", "ايميلات", "إيميلات", "فريلانسر"] },
  { ...find(core, "core_crm"), why: l("Every customer, lead and follow-up in one place.", "كل زبون ومتابعة بمكان واحد."), to: "/systems", words: ["crm", "customers", "clients", "leads", "sales", "pipeline", "agency", "real estate", "زباين", "زبائن", "عملاء", "مبيعات", "عقارات", "مكتب"] },
  { ...find(core, "core_erp"), why: l("Inventory, purchasing, invoices and accounts that stay in sync.", "مخزون ومشتريات وفواتير وحسابات متزامنة."), to: "/systems", words: ["erp", "inventory", "stock", "warehouse", "accounting", "invoice", "invoices", "factory", "wholesale", "مخزون", "مستودع", "حسابات", "محاسبة", "فواتير", "معمل", "مصنع", "جملة"] },
  { ...find(core, "core_pos"), why: l("Fast checkout, shifts and daily sales reports.", "بيع سريع، ورديات، وتقارير مبيعات يومية."), to: "/systems", words: ["pos", "cashier", "checkout", "register", "supermarket", "market", "كاشير", "صندوق", "سوبرماركت", "ماركت", "بقالية"] },
  { ...find(launch, "launch_store"), why: l("Sell online with a catalog, cart and payments.", "بيع أونلاين بكتالوج وسلة ودفع."), to: "/websites", words: ["online store", "ecommerce", "e-commerce", "sell online", "متجر إلكتروني", "متجر الكتروني", "بيع أونلاين", "اونلاين"] },
  { ...find(launch, "launch_company"), why: l("A fast website that tells your story and brings in leads.", "موقع سريع بيحكي قصتك وبيجيب عملاء."), to: "/websites", words: ["website", "site", "web", "company", "portfolio", "landing", "موقع", "ويب", "شركة", "صفحة"] },
  { ...find(launch, "launch_menu"), why: l("A QR menu you can update in seconds.", "منيو QR بتعدّله بثواني."), to: "/websites", words: ["qr", "digital menu", "منيو ديجيتال", "باركود"] },
  { ...find(reach, "reach_comment_dm"), why: l("Turns every comment on your posts into a conversation.", "بيحوّل كل تعليق على منشوراتك لمحادثة."), to: "/automations", words: ["instagram", "facebook", "comments", "dm", "dms", "social", "followers", "انستغرام", "إنستغرام", "انستا", "فيسبوك", "فيس", "تعليقات", "متابعين", "سوشال"] },
  { ...find(reach, "reach_auto_replies"), why: l("Instant answers to the questions you get every day.", "أجوبة فورية عالأسئلة اللي بتجيك كل يوم."), to: "/automations", words: ["whatsapp", "messages", "replies", "questions", "inbox", "واتساب", "واتس", "رسائل", "ردود", "أسئلة", "اسئلة"] },
];

const EXAMPLES: L[] = [
  l("I run a restaurant in Damascus", "عندي مطعم بالشام"),
  l("My clinic misses too many appointments", "عيادتي فيها غياب كتير عن المواعيد"),
  l("I sell clothes on Instagram", "ببيع ألبسة على إنستغرام"),
  l("I need to track my warehouse stock", "بدي تابع مخزون المستودع"),
  l("I want a website for my company", "بدي موقع لشركتي"),
];

const CHIPS: L[] = [l("Restaurant", "مطعم"), l("Hotel", "فندق"), l("Clinic", "عيادة"), l("Online shop", "متجر إلكتروني"), l("Instagram DMs", "رسائل إنستغرام"), l("Inventory", "مخزون")];

function matchesFor(query: string): Match[] {
  const q = query.toLowerCase().trim();
  if (q.length < 2) return [];
  return MATCHES.map((m) => ({ m, score: m.words.reduce((s, w) => (q.includes(w) ? s + w.length : s), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((x) => x.m);
}

/** Types the example prompts one letter at a time, as a living placeholder. Stops while `paused`. */
function useTypedPlaceholder(lines: string[], paused: boolean) {
  const [text, setText] = useState("");
  useEffect(() => {
    if (paused) return;
    let line = 0;
    let i = 0;
    let deleting = false;
    let id = 0;
    const tick = () => {
      const full = lines[line];
      i += deleting ? -1 : 1;
      setText(full.slice(0, i));
      let wait = deleting ? 25 : 55;
      if (!deleting && i >= full.length) {
        deleting = true;
        wait = 1600;
      } else if (deleting && i <= 0) {
        deleting = false;
        line = (line + 1) % lines.length;
        wait = 350;
      }
      id = window.setTimeout(tick, wait);
    };
    id = window.setTimeout(tick, 900);
    return () => clearTimeout(id);
  }, [lines, paused]);
  return text;
}

function AgentFinder() {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  // the typing re-renders the box about 15 times a second, so only type while it is on screen
  const onScreen = useInView(boxRef);
  const examples = useMemo(() => EXAMPLES.map((e) => t(e)), [t]);
  const placeholder = useTypedPlaceholder(examples, focused || query.length > 0 || !onScreen);
  const results = useMemo(() => matchesFor(query), [query]);
  const asked = query.trim().length >= 2;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (asked) track("ai", "finder_query", "/", { q: query.slice(0, 120), hits: results.map((r) => r.key) });
  };
  const pick = (chip: L) => {
    setQuery(t(chip));
    inputRef.current?.focus();
  };

  return (
    <motion.div ref={boxRef} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.75, duration: 0.8, ease: [0.22, 1, 0.36, 1] }} className="relative mx-auto w-full max-w-2xl">
      <div className={`absolute -inset-px rounded-[26px] bg-gradient-to-r from-aq/0 via-aq/70 to-cyan-300/0 opacity-0 blur-sm transition duration-500 ${focused ? "opacity-100" : ""}`} />
      <div className="relative overflow-hidden rounded-[24px] border border-ink-line bg-ink-2/80 shadow-[0_30px_100px_-30px_rgba(8,155,251,.55)] backdrop-blur-xl [@media(pointer:coarse)]:bg-ink-2/95 [@media(pointer:coarse)]:backdrop-blur-none">
        <div className="flex items-center gap-2 border-b border-ink-line/80 px-4 py-2.5 text-xs text-mute" dir="ltr">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span>{t(l("Find the right agent", "لاقي الوكيل المناسب"))}</span>
          
        </div>
        <form onSubmit={submit} className="flex items-center gap-3 px-4 py-4 sm:px-5">
          <Sparkles size={20} className="shrink-0 text-aq-light" />
          <label className="sr-only" htmlFor="finder">
            {t(l("Describe your business", "احكيلنا عن شغلك"))}
          </label>
          <input
            id="finder"
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            maxLength={160}
            autoComplete="off"
            placeholder={focused ? t(l("Describe your business…", "احكيلنا عن شغلك…")) : `${placeholder}▍`}
            className="min-w-0 flex-1 bg-transparent text-base text-white placeholder:text-mute/70 focus:outline-none sm:text-lg"
          />
          <button type="submit" className="hidden items-center gap-1 rounded-lg border border-ink-line px-2 py-1 text-xs text-mute sm:inline-flex" aria-label="Submit">
            <CornerDownLeft size={13} />
          </button>
        </form>

        <AnimatePresence mode="popLayout" initial={false}>
          {!asked ? (
            <motion.div key="chips" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-wrap gap-2 px-4 pb-4 sm:px-5">
              {CHIPS.map((c) => (
                <button key={c.en} type="button" onClick={() => pick(c)} className="rounded-full border border-ink-line bg-ink/50 px-3 py-1.5 text-xs font-semibold text-[#c9d7ea] transition hover:border-aq/60 hover:text-white">
                  {t(c)}
                </button>
              ))}
            </motion.div>
          ) : (
            <motion.div key="results" layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="border-t border-ink-line/80">
              <p className="px-5 pt-3 text-[11px] font-bold uppercase tracking-[0.18em] text-aq-light/80">
                {results.length ? t(l("Algo suggests", "Algo بيقترح")) : t(l("Let's talk it through", "خلّينا نحكي فيها"))}
              </p>
              <ul className="p-2">
                <AnimatePresence initial={false}>
                  {(results.length
                    ? results
                    : [{ key: "contact", icon: Sparkles, name: l("A custom build", "حل مخصّص"), why: l("Tell us more and we'll design the right mix of AI and systems.", "احكيلنا أكتر ومنصمّملك الخلطة الصح من الذكاء الاصطناعي والأنظمة."), to: "/contact", words: [] } as Match]
                  ).map((r, i) => {
                    const Icon = r.icon;
                    return (
                      <motion.li key={r.key} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 12 }} transition={{ delay: i * 0.06 }}>
                        <Link
                          to={r.to}
                          onClick={() => track("ai", "finder_pick", "/", { key: r.key })}
                          className="group flex items-center gap-4 rounded-2xl p-3 text-start transition hover:bg-aq/10"
                        >
                          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-aq/40 bg-gradient-to-br from-aq/30 to-transparent text-aq-light">
                            <Icon size={20} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-bold">{t(r.name)}</span>
                            <span className="block truncate text-sm text-mute">{t(r.why)}</span>
                          </span>
                          <ArrowRight size={17} className="shrink-0 text-aq-light transition group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1" />
                        </Link>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

export function AiHero() {
  const { t } = useI18n();
  return (
    <section className="relative flex min-h-[100svh] items-center overflow-hidden pb-16 pt-28">
      <NeuralField />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_45%,rgba(5,11,24,.15),rgba(5,11,24,.85)_75%,#050b18)]" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink to-transparent" />

      <div className="wrap relative text-center">
        <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="chip mb-6">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-aq-light" /> {t(l("AI agents · Systems · Websites", "وكلاء ذكاء اصطناعي · أنظمة · مواقع"))}
        </motion.span>
        <SplitWords text={t(l("AI that answers your customers *in their dialect.*", "ذكاء اصطناعي بيرد على زباينك *بلهجتهم.*"))} className="h-display mx-auto mb-5 max-w-4xl" delay={0.1} />
        <GlowText as="p" className="lead mx-auto mb-10 max-w-2xl" delay={0.9} text={t(
            l(
              "Agents that talk to your customers 24/7, systems that run your operations, and websites that sell. In Arabic and English.",
              "وكلاء بيحكوا مع زباينك 24/7، أنظمة بتدير شغلك، ومواقع بتبيع. بالعربي والإنكليزي.",
            ),
          )} />

        <AgentFinder />

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.1 }} className="mt-8 flex flex-wrap justify-center gap-3">
          <Magnetic>
            <Link to="/agents" className="btn-primary px-6 py-3.5">
              <RollText text={t(l("Explore AI agents", "شوف الوكلاء"))} /> <ArrowRight size={17} className="rtl:rotate-180" />
            </Link>
          </Magnetic>
          <Link to="/contact" className="btn-ghost px-6 py-3.5">
            <RollText text={t(l("Talk to us", "احكي معنا"))} />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
