import { AnimatePresence, motion } from "framer-motion";
import { RollText } from "./RollText";
import { ChevronDown, Globe, Menu, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useConfig } from "../lib/config";
import { l, useI18n, type L } from "../lib/i18n";
import { siteHref, type Site } from "../lib/site";
import { pageTitle } from "../seo/titles";
import { getConsent, setConsent, track } from "../lib/track";
import { installSounds, setSound, useSoundOn } from "../lib/sound";
import { AlgoChat } from "./AlgoChat";
import { NotifyButton } from "./NotifyButton";
import { ScrollProgress } from "./motion";
import { Logo, OrbexBadge } from "./ui";

export type NavItem = { to: string; label: L; children?: { to: string; label: L; desc: L }[] };

function SoundToggle({ wide = false }: { wide?: boolean }) {
  const { t } = useI18n();
  const on = useSoundOn();
  const label = on ? t(l("Sound on", "الصوت شغّال")) : t(l("Sound off", "الصوت مطفي"));
  const Icon = on ? Volume2 : VolumeX;
  if (wide)
    return (
      <button data-sound="none" onClick={() => setSound(!on)} className="flex items-center gap-2 rounded-xl px-3 py-3 text-start font-semibold hover:bg-aq/10" aria-pressed={on}>
        <Icon size={17} className={on ? "text-aq-light" : "text-mute"} /> {label}
      </button>
    );
  return (
    <button
      data-sound="none"
      onClick={() => setSound(!on)}
      className={`grid h-10 w-10 place-items-center rounded-xl border bg-white/5 transition hover:border-aq/60 ${on ? "border-ink-line text-aq-light" : "border-ink-line text-mute"}`}
      aria-label={label}
      aria-pressed={on}
      title={label}
    >
      <Icon size={17} />
    </button>
  );
}

function LangToggle() {
  const { lang, setLang } = useI18n();
  return (
    <button
      data-sound="toggle"
      onClick={() => setLang(lang === "ar" ? "en" : "ar")}
      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-ink-line bg-white/5 px-3 text-sm font-semibold hover:border-aq/60"
      aria-label="Switch language"
    >
      <Globe size={16} className="text-aq-light" />
      {lang === "ar" ? "EN" : "عربي"}
    </button>
  );
}

function Dropdown({ item }: { item: NavItem }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const timer = useRef<number>(0);
  const enter = () => {
    clearTimeout(timer.current);
    setOpen(true);
  };
  const leave = () => {
    timer.current = window.setTimeout(() => setOpen(false), 120);
  };
  return (
    <div className="relative" onMouseEnter={enter} onMouseLeave={leave}>
      <button
        className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold text-[#c9d7ea] hover:text-white"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <RollText text={t(item.label)} />
        <ChevronDown size={15} className={`transition ${open ? "rotate-180 text-aq-light" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="absolute start-0 top-full z-50 mt-2 w-[440px] rounded-2xl border border-ink-line bg-ink-2/95 p-2 shadow-2xl backdrop-blur-xl"
          >
            <div className="grid grid-cols-2 gap-1">
              {item.children!.map((c) => (
                <Link key={c.to} to={c.to} onClick={() => setOpen(false)} className="group rounded-xl p-3 hover:bg-aq/10">
                  <span className="block text-sm font-bold group-hover:text-aq-light">{t(c.label)}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-mute">{t(c.desc)}</span>
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Header({ site, nav, cta }: { site: Site; nav: NavItem[]; cta: ReactNode }) {
  const { t } = useI18n();
  const [scrolled, setScrolled] = useState(false);
  const [mobile, setMobile] = useState(false);
  const loc = useLocation();
  useEffect(() => setMobile(false), [loc.pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header className={`fixed inset-x-0 top-0 z-40 transition duration-300 ${scrolled ? "header-solid bg-ink/85 backdrop-blur-md border-b border-ink-line/70" : ""}`}>
      <div className="wrap flex h-[72px] items-center gap-4">
        <Link to="/" className="logo-link shrink-0" aria-label="AlgoQuant home">
          <Logo size={32} />
        </Link>
        <span className="hidden rounded-md border border-aq/30 bg-aq/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-widest text-aq-light sm:inline">
          {site === "ai" ? "AI" : "Trading"}
        </span>
        <nav className="ms-4 hidden flex-1 items-center gap-1 lg:flex">
          {nav.map((n) =>
            n.children ? (
              <Dropdown key={n.label.en} item={n} />
            ) : (
              <NavLink
                key={n.to}
                to={n.to}
                end
                className={({ isActive }) =>
                  `relative whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${isActive ? "text-white" : "text-[#c9d7ea] hover:text-white"}`
                }
              >
                {({ isActive }) => (
                  <>
                    <RollText text={t(n.label)} />
                    {isActive && <motion.span layoutId="nav-dot" className="absolute inset-x-3 -bottom-0.5 h-0.5 rounded bg-aq" />}
                  </>
                )}
              </NavLink>
            ),
          )}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          <div className="hidden sm:block">
            <SoundToggle />
          </div>
          <NotifyButton site={site} />
          <LangToggle />
          <div className="hidden sm:block">{cta}</div>
          <button className="grid h-10 w-10 place-items-center rounded-xl border border-ink-line lg:hidden" onClick={() => setMobile((m) => !m)} aria-label="Menu">
            {mobile ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {mobile && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-ink-line bg-ink/95 backdrop-blur-xl lg:hidden"
          >
            <div className="wrap flex flex-col gap-1 py-4">
              {nav.flatMap((n) => (n.children ? n.children : [n])).map((n) => (
                <Link key={n.to} to={n.to} className="rounded-xl px-3 py-3 font-semibold hover:bg-aq/10">
                  {t(n.label)}
                </Link>
              ))}
              <div className="sm:hidden">
                <SoundToggle wide />
              </div>
              <div className="mt-2">{cta}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}

function Footer({ site, nav }: { site: Site; nav: NavItem[] }) {
  const { t } = useI18n();
  const cfg = useConfig();
  const links = nav.flatMap((n) => (n.children ? n.children : [n]));
  return (
    <footer className="relative mt-24 border-t border-ink-line bg-ink-2/40">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-mute">
            {t(
              l(
                "AI agents, business systems and trading tools under one brand. Built in Arabic and English.",
                "وكلاء ذكاء اصطناعي، أنظمة أعمال، وأدوات تداول تحت علامة وحدة. بالعربي والإنكليزي.",
              ),
            )}
          </p>
          <OrbexBadge className="mt-6 h-5 opacity-80" />
        </div>
        <div>
          <p className="kicker mb-4">{site === "ai" ? "AI" : t(l("Trading", "التداول"))}</p>
          <ul className="space-y-0.5 text-sm">
            {links.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="inline-block py-1.5 text-[#c9d7ea] hover:text-aq-light">
                  <RollText text={t(n.label)} />
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="kicker mb-4">{t(l("Contact", "تواصل"))}</p>
          <ul className="space-y-0.5 text-sm text-[#c9d7ea]">
            {cfg.email && <li><a href={`mailto:${cfg.email}`} dir="ltr" className="inline-block py-1.5 hover:text-aq-light">{cfg.email}</a></li>}
            {cfg.whatsapp && <li><a href={`https://wa.me/${cfg.whatsapp.replace(/\D/g, "")}`} dir="ltr" className="inline-block py-1.5 hover:text-aq-light">WhatsApp {cfg.whatsapp}</a></li>}
            {cfg.instagram && <li><a href={`https://instagram.com/${cfg.instagram.replace("@", "")}`} dir="ltr" className="inline-block py-1.5 hover:text-aq-light">{cfg.instagram}</a></li>}
          </ul>
          <a href={siteHref(site === "ai" ? "trading" : "ai", "/", site)} className="btn-ghost mt-5 text-xs">
            {site === "ai" ? t(l("Visit AlgoQuant Trading", "زور AlgoQuant للتداول")) : t(l("Visit AlgoQuant AI", "زور AlgoQuant للذكاء الاصطناعي"))}
          </a>
        </div>
      </div>
      {site === "trading" && (
        <div className="wrap pb-6 text-xs leading-relaxed text-mute/80">
          {t(
            l(
              "Risk warning: CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage. Past performance of any bot or strategy does not guarantee future results. AlgoQuant provides tools and technology, not financial advice. Orbex services may not be available in every country.",
              "تنبيه المخاطر: عقود الفروقات أدوات معقّدة وفيها مخاطرة عالية بخسارة المال بسرعة بسبب الرافعة المالية. النتائج السابقة لأي بوت أو استراتيجية ما بتضمن النتائج المستقبلية. AlgoQuant بتقدّم أدوات وتكنولوجيا، مو نصيحة مالية. خدمات Orbex ممكن ما تكون متاحة بكل الدول.",
            ),
          )}
        </div>
      )}
      <div className="border-t border-ink-line/60">
        <div className="wrap flex flex-wrap items-center justify-between gap-2 py-5 pb-24 text-xs text-mute sm:pb-5">
          <span>© {new Date().getFullYear()} AlgoQuant</span>
          <span dir="ltr">algoquant-sy.com</span>
        </div>
      </div>
    </footer>
  );
}

export function ConsentBar({ site }: { site: Site }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => getConsent() === null);
  const choose = (v: "accepted" | "essential") => {
    setConsent(site, v);
    setOpen(false);
  };
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          transition={{ delay: 2.2, type: "spring", damping: 24 }}
          className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-2xl border border-ink-line bg-ink-2/95 p-3.5 shadow-2xl backdrop-blur-xl sm:inset-x-6 sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
            <img src="/brand/algoquant-icon-192.png" alt="" className="hidden h-10 w-10 sm:block" />
            <p className="flex-1 text-[13px] leading-snug text-[#c9d7ea] sm:text-sm sm:leading-relaxed">
              {t(
                l(
                  "We use cookies to understand which pages and services you like, so we can improve AlgoQuant. You choose.",
                  "منستخدم الكوكيز لنفهم أي صفحات وخدمات بتعجبك، لنحسّن AlgoQuant. القرار إلك.",
                ),
              )}
            </p>
            <div className="flex gap-2">
              <button className="btn-ghost flex-1 px-4 py-2.5 text-xs sm:flex-none" onClick={() => choose("essential")}>
                <RollText text={t(l("Essential only", "الأساسي بس"))} />
              </button>
              <button className="btn-primary flex-1 px-4 py-2.5 text-xs sm:flex-none" onClick={() => choose("accepted")}>
                <RollText text={t(l("Accept", "موافق"))} />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Tracks page views, scrolls to top and sets the tab title on route change. */
function RouteEffects({ site }: { site: Site }) {
  const loc = useLocation();
  const { lang } = useI18n();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    track(site, "pageview", loc.pathname);
  }, [loc.pathname, site]);
  useEffect(() => {
    document.title = pageTitle(site === "trading" ? "trading" : "ai", loc.pathname)[lang];
  }, [loc.pathname, site, lang]);
  return null;
}

export function Shell({ site, nav, cta, children }: { site: Site; nav: NavItem[]; cta: ReactNode; children: ReactNode }) {
  const loc = useLocation();
  useEffect(installSounds, []);
  return (
    <div className="grain relative min-h-dvh overflow-x-clip">
      <ScrollProgress />
      <RouteEffects site={site} />
      <Header site={site} nav={nav} cta={cta} />
      <AnimatePresence mode="wait">
        <motion.main
          key={loc.pathname}
          initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -10, filter: "blur(6px)" }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.main>
      </AnimatePresence>
      <Footer site={site} nav={nav} />
      <ConsentBar site={site} />
      <AlgoChat site={site} />
    </div>
  );
}
