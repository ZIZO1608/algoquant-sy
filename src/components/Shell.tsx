import { TRADING_SOCIAL } from "../content/social";
import { ChevronDown, Compass, Globe, Menu, Search, Star, UserRound, Volume2, VolumeX, X } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useConfig } from "../lib/config";
import { l, useI18n, type L } from "../lib/i18n";
import { endIntro } from "../lib/intro";
import type { Site } from "../lib/site";
import { useAccount } from "../lib/account";
import { SIGN_IN, useUnread } from "../lib/my";
import { setSound, useHoverSound, useSound } from "../lib/sound";
import { pageTitle } from "../seo/titles";
import { getConsent, setConsent, track } from "../lib/track";
import { AlgoChat } from "./AlgoChat";
import { NotifyButton } from "./NotifyButton";
import { openSearch, SearchDialog } from "./Search";
import { useCurtain, usePageLocation } from "./PageTransition";
import { ErrorBoundary } from "./ErrorBoundary";
import { Logo, OrbexLogoLink } from "./ui";

export type NavItem = { to: string; label: L; children?: { to: string; label: L; desc: L }[] };

// the tour engine and its text load after the page, in their own chunk
const PublicTour = lazy(() => import("../tour/PublicTour"));

const navLink = "inline-flex min-h-[44px] items-center whitespace-nowrap rounded-lg px-2 text-sm font-medium transition-colors duration-150";

function LangToggle() {
  const { lang, setLang } = useI18n();
  const behindCurtain = useCurtain();
  return (
    <button
      onClick={() => behindCurtain(() => setLang(lang === "ar" ? "en" : "ar"), lang === "ar" ? "English" : "العربية")}
      className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-ink-line px-3 text-sm font-medium transition-colors duration-150 hover:bg-white/5"
      aria-label={lang === "ar" ? "Switch to English" : "التبديل للعربي"}
    >
      <Globe size={16} className="text-mute" />
      {lang === "ar" ? "EN" : "عربي"}
    </button>
  );
}

/** Opens the tour menu (site-tour listens for clicks on [data-tour-start]). In the header from 640px; on phones it sits in the menu. */
function TourButton({ inMenu = false, compact = false, onStart }: { inMenu?: boolean; compact?: boolean; onStart?: () => void }) {
  const { t } = useI18n();
  const label = t(l("Take a tour", "جولة تعريفية"));
  if (inMenu)
    return (
      <button data-tour-start="" onClick={onStart} className="flex min-h-[48px] items-center gap-2.5 rounded-[10px] px-3 text-start font-medium text-white hover:bg-white/5">
        <Compass size={18} className="text-mute" aria-hidden /> {label}
      </button>
    );
  return (
    <button
      data-tour-start=""
      className={`hidden h-10 items-center gap-1.5 rounded-[10px] border border-ink-line px-3 text-sm font-medium transition-colors duration-150 hover:bg-white/5 sm:inline-flex${compact ? " lg:hidden" : ""}`}
      aria-label={label}
    >
      <Compass size={16} className="text-mute" aria-hidden />
      {t(l("Tour", "جولة"))}
    </button>
  );
}

const iconBtn = "relative grid h-11 w-11 shrink-0 place-items-center rounded-[10px] text-[#c4d4ea] transition-colors duration-150 hover:bg-white/5 hover:text-white";

/** Trading header: search, and the visitor's desk with a dot when a message is waiting. */
function DeskTools() {
  const { t } = useI18n();
  const unread = useUnread();
  const me = useAccount();
  return (
    <>
      <button type="button" data-tour="search-icon" onClick={openSearch} className={iconBtn} aria-label={t(l("Search (Ctrl K)", "بحث (Ctrl K)"))}>
        <Search size={19} />
      </button>
      <Link to="/my" data-tour="desk" className={`${iconBtn} max-sm:hidden`} aria-label={unread ? t(l(`My desk, ${unread} new`, `مساحتي، ${unread} جديد`)) : t(l("My desk", "مساحتي"))}>
        <Star size={19} />
        {unread > 0 && <span className="absolute end-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-ink bg-aq" />}
      </Link>
      <Link to={me?.signedIn ? "/account" : "/account?in=1"} data-tour="account" className={`${iconBtn} max-sm:hidden`} aria-label={me?.signedIn ? t(l("My account", "حسابي")) : t(l("Sign in", "تسجيل دخول"))}>
        {me?.signedIn ? <span className="grid h-7 w-7 place-items-center rounded-full bg-aq text-sm font-bold uppercase text-white">{me.name?.slice(0, 1)}</span> : <UserRound size={19} />}
      </Link>
    </>
  );
}
const SoundToggle = () => {
  const { t } = useI18n();
  const on = useSound();
  return (
    <button type="button" aria-pressed={on} onClick={() => setSound(!on)} className="inline-flex min-h-[44px] items-center gap-1.5 text-sm text-[#c4d4ea] hover:text-white">
      {on ? <Volume2 size={16} className="text-mute" /> : <VolumeX size={16} className="text-mute" />} {on ? t(l("Sounds on", "الأصوات شغّالة")) : t(l("Sounds off", "الأصوات مطفية"))}
    </button>
  );
};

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
      <button className={`${navLink} gap-1 text-[#c4d4ea] hover:text-white`} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {t(item.label)}
        <ChevronDown size={15} className={`text-mute ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
          <div
            className="animate-pop-in absolute start-0 top-full z-50 mt-1 w-[440px] rounded-[14px] border border-ink-line bg-ink-2 p-2 shadow-[0_12px_32px_rgba(0,0,0,0.45)]"
          >
            <div className="menu-in grid grid-cols-2 gap-1">
              {item.children!.map((c) => (
                <Link key={c.to} to={c.to} onClick={() => setOpen(false)} className="rounded-[10px] p-3 transition-colors duration-150 hover:bg-white/5">
                  <span className="block text-sm font-medium text-white">{t(c.label)}</span>
                  <span className="mt-0.5 block text-xs leading-snug text-mute">{t(c.desc)}</span>
                </Link>
              ))}
            </div>
          </div>
      )}
    </div>
  );
}

function Header({ site, nav, cta }: { site: Site; nav: NavItem[]; cta: ReactNode }) {
  const { t } = useI18n();
  const [mobile, setMobile] = useState(false);
  const loc = useLocation();
  useEffect(() => setMobile(false), [loc.pathname]);

  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-ink-line bg-ink">
      <div className="wrap flex h-16 items-center gap-3">
        <Link to="/" className="logo-link inline-flex min-h-[44px] min-w-10 shrink-0 items-center" aria-label="AlgoQuant home">
          <Logo size={30} />
        </Link>
        {site === "trading" && (
          // "AlgoQuant | Powered by Orbex", the usual partner lockup; on phones it moves into the menu
          <div className="hidden shrink-0 items-center gap-3 sm:flex lg:max-xl:hidden">
            <span aria-hidden className="h-6 w-px bg-ink-line" />
            <OrbexLogoLink site={site} from="/header-logo" className="h-4" />
          </div>
        )}
        <nav className="hidden flex-1 items-center lg:flex">
          {nav.map((n) =>
            n.children ? (
              <Dropdown key={n.label.en} item={n} />
            ) : (
              <NavLink key={n.to} to={n.to} end className={({ isActive }) => `${navLink} nav-u ${isActive ? "active " : ""}${isActive ? "text-aq" : "text-[#c4d4ea] hover:text-white"}`}>
                {t(n.label)}
              </NavLink>
            ),
          )}
        </nav>
        <div className="ms-auto flex items-center gap-2">
          {site === "trading" && <DeskTools />}
          <LangToggle />
          <TourButton compact={site === "trading"} />
          <div className="hidden sm:block" data-tour="site-cta">{cta}</div>
          <button data-tour="menu-button" className="grid h-11 w-11 place-items-center rounded-[10px] border border-ink-line lg:hidden" onClick={() => setMobile((m) => !m)} aria-label="Menu" aria-expanded={mobile}>
            {mobile ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>
      {mobile && (
        <div className="animate-fade-in border-t border-ink-line bg-ink lg:hidden">
          <div className="menu-in wrap flex max-h-[calc(100dvh-4rem)] flex-col gap-1 overflow-y-auto py-3">
            {nav.flatMap((n) => (n.children ? n.children : [n])).map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                end
                className={({ isActive }) => `flex min-h-[48px] items-center rounded-[10px] px-3 font-medium hover:bg-white/5 ${isActive ? "text-aq" : "text-white"}`}
              >
                {t(n.label)}
              </NavLink>
            ))}
            {site === "trading" && (
              <NavLink to="/my" className={({ isActive }) => `flex min-h-[48px] items-center gap-2.5 rounded-[10px] px-3 font-medium hover:bg-white/5 ${isActive ? "text-aq" : "text-white"}`}>
                <Star size={18} className="text-mute" aria-hidden /> {t(l("My desk", "مساحتي"))}
              </NavLink>
            )}
            {site === "trading" && (
              <NavLink to="/account" className={({ isActive }) => `flex min-h-[48px] items-center gap-2.5 rounded-[10px] px-3 font-medium hover:bg-white/5 ${isActive ? "text-aq" : "text-white"}`}>
                <UserRound size={18} className="text-mute" aria-hidden /> {t(l("My account and bots", "حسابي وبوتاتي"))}
              </NavLink>
            )}
            <TourButton inMenu onStart={() => setMobile(false)} />
            <div className="mt-2 pb-2" data-tour="site-cta">{cta}</div>
            {site === "trading" && (
              <div className="border-t border-ink-line/60 pt-1">
                <OrbexLogoLink site={site} from="/menu-logo" className="h-4" />
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

function Footer({ site, nav }: { site: Site; nav: NavItem[] }) {
  const { t } = useI18n();
  const cfg = useConfig();
  const links = nav.flatMap((n) => (n.children ? n.children : [n]));
  return (
    <footer className="mt-24 border-t border-ink-line">
      <div className="wrap grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-mute">
            {t(
              site === "trading"
                ? l(
                    "Live markets, tested indicators and MetaTrader bots. Built in Arabic and English.",
                    "أسواق مباشرة، مؤشرات مُختبرة، وبوتات MetaTrader. بالعربي والإنكليزي.",
                  )
                : l(
                    "AI agents, business systems and websites. Built in Arabic and English.",
                    "وكلاء ذكاء اصطناعي، أنظمة أعمال، ومواقع. بالعربي والإنكليزي.",
                  ),
            )}
          </p>
          {site === "trading" && (
            <div className="mt-6">
              <p className="kicker mb-1">{t(l("Partner broker", "الوسيط الشريك"))}</p>
              <OrbexLogoLink site={site} from="/footer-logo" />
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-x-6">
            <NotifyButton site={site} />
            <SoundToggle />
          </div>
        </div>
        <div>
          <p className="kicker mb-3">{site === "ai" ? "AI" : t(l("Trading", "التداول"))}</p>
          <ul className="space-y-0.5 text-sm">
            {links.map((n) => (
              <li key={n.to}>
                <Link to={n.to} className="inline-block min-w-10 py-2.5 text-[#c4d4ea] transition-colors sm:py-1.5 duration-150 hover:text-white">
                  <span className="link-u">{t(n.label)}</span>
                </Link>
              </li>
            ))}
            {site === "trading" && (
              <li>
                <button type="button" data-tour-start="" className="inline-block min-w-10 py-2.5 text-[#c4d4ea] transition-colors duration-150 hover:text-white sm:py-1.5">{t(l("Take a tour", "جولة تعريفية"))}</button>
              </li>
            )}
          </ul>
        </div>
        <div>
          <p className="kicker mb-3">{t(l("Contact", "تواصل"))}</p>
          <ul className="space-y-0.5 text-sm text-[#c4d4ea]">
            {cfg.email && <li><a href={`mailto:${cfg.email}`} dir="ltr" className="inline-block py-2.5 transition-colors duration-150 hover:text-white sm:py-1.5"><span className="link-u">{cfg.email}</span></a></li>}
            {cfg.whatsapp && <li><a href={`https://wa.me/${cfg.whatsapp.replace(/\D/g, "")}`} dir="ltr" className="inline-block py-2.5 transition-colors duration-150 hover:text-white sm:py-1.5"><span className="link-u">WhatsApp {cfg.whatsapp}</span></a></li>}
            {cfg.instagram && <li><a href={`https://instagram.com/${cfg.instagram.replace("@", "")}`} dir="ltr" className="inline-block py-2.5 transition-colors duration-150 hover:text-white sm:py-1.5"><span className="link-u">{cfg.instagram}</span></a></li>}
            {site === "trading" && TRADING_SOCIAL.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`${s.name}: ${s.label}`} className="inline-block py-2.5 transition-colors duration-150 hover:text-white sm:py-1.5"><span className="link-u" dir="ltr">{s.name === "Facebook" ? `Facebook · ${s.label}` : s.label}</span></a></li>
            ))}
            {site === "trading" && cfg.instagram.replace("@", "") !== "algoquant_academy" && (
              <li><a href="https://www.instagram.com/algoquant_academy" target="_blank" rel="noopener noreferrer" dir="ltr" className="inline-block py-2.5 transition-colors duration-150 hover:text-white sm:py-1.5"><span className="link-u">@algoquant_academy</span></a></li>
            )}
          </ul>
        </div>
      </div>
      {site === "trading" && (
        <div className="wrap pb-6 text-xs leading-relaxed text-mute/80">
          {t(
            l(
              "Risk warning: CFDs are complex instruments and come with a high risk of losing money rapidly due to leverage. Past performance of any bot or strategy does not guarantee future results. AlgoQuant provides tools and technology, not financial advice. Orbex services may not be available in every country. AlgoQuant is an Orbex partner and may earn a commission when you open an account through our link, at no extra cost to you.",
              "تنبيه المخاطر: عقود الفروقات أدوات معقّدة وفيها مخاطرة عالية بخسارة المال بسرعة بسبب الرافعة المالية. النتائج السابقة لأي بوت أو استراتيجية ما بتضمن النتائج المستقبلية. AlgoQuant بتقدّم أدوات وتكنولوجيا، مو نصيحة مالية. خدمات Orbex ممكن ما تكون متاحة بكل الدول. AlgoQuant شريك لـ Orbex وممكن تاخد عمولة لما تفتح حساب عن طريق رابطنا، بدون أي تكلفة إضافية عليك.",
            ),
          )}
        </div>
      )}
      <div className="border-t border-ink-line/60">
        <div className="wrap flex flex-wrap items-center justify-between gap-2 py-5 pb-24 text-xs text-mute sm:pb-5">
          <span>© {new Date().getFullYear()} AlgoQuant</span>
          {site === "trading" && (
            <nav aria-label={t(l("Legal", "قانوني"))} className="flex gap-5">
              <Link to="/terms" className="py-2.5 hover:text-white"><span className="link-u">{t(l("Terms", "الشروط"))}</span></Link>
              <Link to="/privacy" className="py-2.5 hover:text-white"><span className="link-u">{t(l("Privacy", "الخصوصية"))}</span></Link>
            </nav>
          )}
          <span dir="ltr">algoquant-sy.com</span>
        </div>
      </div>
    </footer>
  );
}

export function ConsentBar({ site }: { site: Site }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(() => getConsent() === null);
  // step aside while the visitor types (the demo chat, the quote form): on a phone the bar would sit on the field
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    if (!open) return;
    const isField = (el: EventTarget | null) => el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
    const onIn = (e: FocusEvent) => setTyping(isField(e.target));
    const onOut = () => setTyping(false);
    document.addEventListener("focusin", onIn);
    document.addEventListener("focusout", onOut);
    return () => {
      document.removeEventListener("focusin", onIn);
      document.removeEventListener("focusout", onOut);
    };
  }, [open]);
  const choose = (v: "accepted" | "essential") => {
    setConsent(site, v);
    setOpen(false);
  };
  if (!open) return null;
  // compact: one line of text and two buttons; it sits at the bottom edge and the chat button only shows after the choice.
  // The spacer lets the end of the page scroll above it.
  return (
    <>
    <div aria-hidden className="h-32 sm:h-20" />
    <div
      hidden={typing}
      role="region"
      aria-label={t(l("Cookie choice", "اختيار الكوكيز"))}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-w-2xl rounded-[14px] border border-ink-line bg-ink-2 p-3 shadow-[0_12px_32px_rgba(0,0,0,0.45)] sm:inset-x-6 sm:p-4"
    >
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
        <p className="flex-1 text-[13px] leading-snug text-[#c4d4ea] sm:text-sm">
          {t(l("We use cookies to see which pages help, so we can improve AlgoQuant.", "منستخدم الكوكيز لنعرف أي صفحات بتفيد، لنحسّن AlgoQuant."))}{" "}
          {site === "trading" && <Link to="/privacy" className="underline underline-offset-4 hover:text-white">{t(l("Privacy policy", "سياسة الخصوصية"))}</Link>}
        </p>
        <div className="flex gap-2">
          <button className="btn-ghost h-10 flex-1 px-4 text-[13px] sm:flex-none" onClick={() => choose("essential")}>
            {t(l("Essential only", "الأساسي بس"))}
          </button>
          <button className="btn-primary h-10 flex-1 px-4 text-[13px] sm:flex-none" onClick={() => choose("accepted")}>
            {t(l("Accept", "موافق"))}
          </button>
        </div>
      </div>
    </div>
    </>
  );
}

/** Saving a favourite or an alert without an account asks for one, and comes back here after. */
function SignInGate() {
  const { t } = useI18n();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const go = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(SIGN_IN, show);
    return () => window.removeEventListener(SIGN_IN, show);
  }, []);
  useEffect(() => setOpen(false), [loc.pathname]);
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    go.current?.focus();
    // capture: a window under this one must not close as well
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      setOpen(false);
    };
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("keydown", key, true);
      back?.focus?.();
    };
  }, [open]);
  if (!open) return null;
  const next = encodeURIComponent(loc.pathname + loc.search);
  return createPortal(
    <div className="animate-fade-in fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
      <div role="dialog" aria-modal="true" aria-label={t(l("Free account needed", "بدها حساب مجاني"))} className="animate-pop-in w-full max-w-sm rounded-2xl border border-ink-line bg-ink-2 p-6 text-center shadow-2xl">
        <Star size={30} className="mx-auto mb-3 text-amber-300" aria-hidden />
        <h2 className="text-lg font-bold">{t(l("Save it to your account", "احفظها بحسابك"))}</h2>
        <p className="mt-2 text-sm leading-relaxed text-mute">{t(l("Favourites and alerts need a free account, so you find them on every device.", "المفضلة والتنبيهات بدها حساب مجاني، لتلاقيها على كل أجهزتك."))}</p>
        <Link ref={go} to={`/account?next=${next}`} onClick={() => setOpen(false)} className="btn-primary mt-5 w-full">{t(l("Make a free account", "اعمل حساب مجاني"))}</Link>
        <Link to={`/account?in=1&next=${next}`} onClick={() => setOpen(false)} className="btn-ghost mt-2 w-full">{t(l("I have one: sign in", "عندي حساب: دخول"))}</Link>
        <button type="button" onClick={() => setOpen(false)} className="mt-1 min-h-[44px] w-full text-sm text-mute hover:text-white">{t(l("Not now", "مو هلق"))}</button>
      </div>
    </div>,
    document.body,
  );
}

/** Tracks page views, scrolls to top and sets the tab title on route change. */
function RouteEffects({ site }: { site: Site }) {
  const loc = usePageLocation();
  const { lang } = useI18n();
  useEffect(() => {
    track(site, "pageview", loc.pathname);
  }, [loc.pathname, site]);
  // a new page starts at the top, or at the card a link points to (/agents#agent_dine)
  useEffect(() => {
    const target = loc.hash ? document.getElementById(decodeURIComponent(loc.hash.slice(1))) : null;
    if (target) target.scrollIntoView({ block: "start" });
    else window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [loc.pathname, loc.hash]);
  useEffect(() => {
    document.title = pageTitle(site === "trading" ? "trading" : "ai", loc.pathname)[lang];
  }, [loc.pathname, site, lang]);
  return null;
}

export function Shell({ site, nav, cta, children }: { site: Site; nav: NavItem[]; cta: ReactNode; children: ReactNode }) {
  useEffect(() => endIntro(), []);
  useHoverSound();
  return (
    <div className="relative min-h-dvh overflow-x-clip">
      <RouteEffects site={site} />
      <Header site={site} nav={nav} cta={cta} />
      <main>{children}</main>
      <Footer site={site} nav={nav} />
      <ConsentBar site={site} />
      <AlgoChat site={site} />
      {site === "trading" && <SearchDialog />}
      {site === "trading" && <SignInGate />}
      <ErrorBoundary quiet>
        <Suspense fallback={null}>
          <PublicTour />
        </Suspense>
      </ErrorBoundary>
    </div>
  );
}
