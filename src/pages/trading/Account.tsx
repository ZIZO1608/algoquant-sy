import { Bot, Check, Clock, Download, KeyRound, Lock, LogOut, MailCheck, Plus, ScrollText, ShieldCheck, Trash2, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { PageHero } from "../../components/ui";
import { LEGAL_UPDATED, termsSections } from "../../content/legal";
import { accountCall, accountDo, signIn, signOut, useAccount, type Account, type AccountError, type MyBot, type MyBots } from "../../lib/account";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { orbexLink } from "../../lib/track";
import { Dialog, Field, fmtWhen, Loading } from "./bits";

// /account: signing up and in, the terms, the email code, and the visitor's bots with their MetaTrader accounts.

const MIN_PASSWORD = 10;
const ERR: Record<string, L> = {
  name: l("Write your name.", "اكتب اسمك."),
  email: l("This email doesn't look right.", "هالإيميل مو مزبوط."),
  password: l(`The password needs at least ${MIN_PASSWORD} characters.`, `كلمة السر لازم تكون ${MIN_PASSWORD} أحرف على الأقل.`),
  terms: l("The terms changed. Reload the page and read them again.", "الشروط تغيّرت. حدّث الصفحة واقراها من جديد."),
  taken: l("This email already has an account. Sign in instead.", "هالإيميل إله حساب من قبل. سجّل دخول."),
  wrong: l("The email or password is wrong.", "الإيميل أو كلمة السر غلط."),
  blocked: l("This account is stopped. Write to us and we'll look at it.", "هالحساب موقوف. راسلنا ومنشوف الموضوع."),
  slow_down: l("Too many tries. Wait a little and try again.", "محاولات كتير. استنى شوي وارجع جرّب."),
  no_mail: l("We can't send emails right now. Write to us on WhatsApp and we'll send you a link.", "ما عم نقدر نبعت إيميلات هلق. راسلنا عالواتساب ومنبعتلك رابط."),
  link: l("This link is old or already used. Ask for a new one.", "هالرابط قديم أو مستعمل. اطلب واحد جديد."),
  code: l("Wrong or old code. Check the last email, or ask for a new code.", "الرمز غلط أو قديم. شوف آخر إيميل، أو اطلب رمز جديد."),
  sign_in: l("You were signed out. Sign in again.", "انتهت الجلسة. سجّل دخول من جديد."),
  terms_due: l("Accept the new terms first.", "وافق على الشروط الجديدة أول."),
  gone: l("This bot isn't available any more.", "هالبوت ما عاد متوفّر."),
  revoked: l("This bot was taken off your account. Write to us.", "هالبوت انشال من حسابك. راسلنا."),
  paid: l("This is a paid bot. Order it from the Bots page and we'll add it here.", "هاد بوت مدفوع. اطلبه من صفحة البوتات ومنضيفه هون."),
  full: l("You've used all the places. Remove an account number first.", "استعملت كل الأماكن. شيل رقم حساب أول."),
  login: l("Write the account number from MetaTrader: digits only.", "اكتب رقم الحساب من MetaTrader: أرقام بس."),
};
const FAILED = l("That didn't work. Try again in a moment.", "ما زبطت. جرّب كمان شوي.");
const swapText = (at: string, lang: "en" | "ar") => l(`A number was removed lately. You can add a new one from ${fmtWhen(at, lang)}.`, `انشال رقم من قريب. فيك تضيف رقم جديد من ${fmtWhen(at, lang)}.`);

/** Runs one server call for a form: busy flag, and the error in words. */
function useSubmit() {
  const { lang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<L | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      return true;
    } catch (e) {
      const x = e as AccountError;
      setErr(x.message === "wait" && x.at ? swapText(x.at, lang) : ERR[x.message] ?? FAILED);
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, err, setErr, run };
}
const Err = ({ e }: { e: L | null }) => {
  const { t } = useI18n();
  return e ? <p role="alert" className="text-sm text-rose-300">{t(e)}</p> : null;
};

/** The whole terms in a box. "I accept" opens only once the end has been reached. */
export function TermsDialog({ onAccept, onClose }: { onAccept: () => void; onClose: () => void }) {
  const { t, lang } = useI18n();
  const { legal, email } = useConfig();
  const box = useRef<HTMLDivElement>(null);
  const [read, setRead] = useState(0);
  const [done, setDone] = useState(false);
  const look = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const left = el.scrollHeight - el.clientHeight;
    const at = left <= 4 ? 1 : el.scrollTop / left;
    setRead(at);
    if (left - el.scrollTop <= 24) setDone(true);
  }, []);
  useEffect(() => {
    box.current?.focus();
    look();
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, [look]);
  return (
    <Dialog wide title={t(l("Terms and conditions", "الشروط والأحكام"))} onClose={onClose}>
      <p className="mb-3 text-sm text-mute">{t(l("Read to the end, then you can accept.", "اقرا للآخر، وبعدها فيك توافق."))}</p>
      <div className="mb-2 h-1 overflow-hidden rounded-full bg-white/10" aria-hidden><div className="h-full bg-aq" style={{ width: `${Math.round((done ? 1 : read) * 100)}%` }} /></div>
      <div ref={box} onScroll={look} tabIndex={0} role="region" aria-label={t(l("Text of the terms", "نص الشروط"))} className="max-h-[50dvh] overflow-y-auto overscroll-contain rounded-xl border border-ink-line bg-ink/60 p-4 outline-none focus-visible:border-aq sm:p-5">
        <p className="mb-4 text-xs text-mute">{t(l("Version", "نسخة"))} <bdi dir="ltr">{LEGAL_UPDATED}</bdi></p>
        {termsSections({ entity: legal.entity, law: legal.law, email }).map((s) => (
          <section key={s.h.en} className="mb-5 last:mb-0">
            <h3 className="mb-1.5 font-bold">{s.h[lang]}</h3>
            {s.p.map((x) => <p key={x.en} className="mb-2 text-sm leading-relaxed text-[#c4d4ea]">{x[lang]}</p>)}
          </section>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" disabled={!done} onClick={onAccept} className="btn-primary flex-1"><Check size={16} /> {done ? t(l("I've read them and I accept", "قريتها وموافق")) : t(l("Scroll to the end to accept", "انزل للآخر لتوافق"))}</button>
        <button type="button" onClick={onClose} className="btn-ghost px-5">{t(l("Not now", "مو هلق"))}</button>
      </div>
    </Dialog>
  );
}

function SignForm({ first, bot, next }: { first: "login" | "signup"; bot: string | null; next: string | null }) {
  const { t, lang } = useI18n();
  const go = useNavigate();
  const [tab, setTab] = useState(first);
  const [forgot, setForgot] = useState(false);
  const [sent, setSent] = useState(false);
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [terms, setTerms] = useState(false);
  const [reading, setReading] = useState(false);
  const { busy, err, setErr, run } = useSubmit();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (forgot) return void ((await run(() => accountCall("forgot", { email: f.email }))) && setSent(true));
    if (tab === "signup" && !terms) return setReading(true);
    let inside = false;
    await run(async () => void (inside = await signIn(tab, tab === "signup" ? { ...f, terms: LEGAL_UPDATED, lang } : { email: f.email, password: f.password })));
    // back to where the visitor was saving something; a bot waits right here
    if (inside && next && !bot) go(next);
  };
  const swap = (x: typeof tab) => {
    setTab(x);
    setErr(null);
  };
  if (forgot)
    return (
      <form onSubmit={submit} className="card mx-auto max-w-md space-y-4 p-6">
        <h2 className="text-xl font-bold">{t(l("Forgot your password?", "نسيت كلمة السر؟"))}</h2>
        {sent ? (
          <p className="text-sm leading-relaxed text-[#c4d4ea]">{t(l("If this email has an account, a link is on its way. It works for one hour. Check the spam folder too.", "إذا هالإيميل إله حساب، الرابط بالطريق. بيضل شغّال ساعة. شوف كمان مجلد السبام."))}</p>
        ) : (
          <>
            <Field label={t(l("Email", "الإيميل"))}><input className="input" type="email" dir="ltr" autoComplete="email" required value={f.email} onChange={set("email")} /></Field>
            <Err e={err} />
            <button className="btn-primary w-full" disabled={busy}>{t(l("Send me a link", "ابعتولي رابط"))}</button>
          </>
        )}
        <button type="button" className="min-h-[44px] text-sm font-semibold text-aq-light" onClick={() => (setForgot(false), setSent(false), setErr(null))}>{t(l("Back to sign in", "رجوع لتسجيل الدخول"))}</button>
      </form>
    );
  return (
    <div className="mx-auto max-w-md">
      <div role="tablist" aria-label={t(l("Account", "الحساب"))} className="mb-3 flex rounded-xl border border-ink-line bg-ink-2 p-1">
        {([["signup", l("New account", "حساب جديد")], ["login", l("Sign in", "تسجيل دخول")]] as const).map(([id, name]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => swap(id)} className={`min-h-[44px] flex-1 rounded-lg text-sm font-bold ${tab === id ? "bg-aq/20 text-white" : "text-mute hover:text-white"}`}>{t(name)}</button>
        ))}
      </div>
      <form onSubmit={submit} className="card space-y-4 p-6" data-tour="account-form">
        {tab === "signup" && <Field label={t(l("Name", "الاسم"))}><input className="input" autoComplete="name" required maxLength={80} value={f.name} onChange={set("name")} /></Field>}
        <Field label={t(l("Email", "الإيميل"))}><input className="input" type="email" dir="ltr" autoComplete="email" required value={f.email} onChange={set("email")} /></Field>
        <Field label={t(l("Password", "كلمة السر"))} hint={tab === "signup" ? t(l(`At least ${MIN_PASSWORD} characters. Don't use your trading password.`, `${MIN_PASSWORD} أحرف على الأقل. لا تستعمل كلمة سر حساب التداول.`)) : undefined}>
          <input className="input" type="password" dir="ltr" autoComplete={tab === "signup" ? "new-password" : "current-password"} required minLength={tab === "signup" ? MIN_PASSWORD : undefined} maxLength={200} value={f.password} onChange={set("password")} />
        </Field>
        {tab === "signup" && (
          <button type="button" aria-pressed={terms} onClick={() => setReading(true)} className={`flex min-h-[52px] w-full items-center gap-3 rounded-xl border px-4 text-start text-sm font-semibold ${terms ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-200" : "border-ink-line hover:bg-white/5"}`}>
            {terms ? <Check size={18} aria-hidden /> : <ScrollText size={18} className="text-aq-light" aria-hidden />}
            {terms ? t(l("Terms read and accepted", "الشروط انقرت ووافقت عليها")) : t(l("Read and accept the terms", "اقرا الشروط ووافق عليها"))}
          </button>
        )}
        <Err e={err} />
        <button className="btn-primary w-full" disabled={busy}>{tab === "signup" ? t(l("Create my account", "اعمل حسابي")) : t(l("Sign in", "دخول"))}</button>
        {tab === "login" ? (
          <button type="button" className="min-h-[44px] text-sm font-semibold text-aq-light" onClick={() => (setForgot(true), setErr(null))}>{t(l("Forgot your password?", "نسيت كلمة السر؟"))}</button>
        ) : (
          <p className="text-xs leading-relaxed text-mute">{t(l("How we handle your data:", "كيف منتعامل مع بياناتك:"))} <Link to="/privacy" className="text-aq-light underline underline-offset-4">{t(l("privacy policy", "سياسة الخصوصية"))}</Link></p>
        )}
      </form>
      {reading && <TermsDialog onClose={() => setReading(false)} onAccept={() => (setTerms(true), setReading(false))} />}
    </div>
  );
}

/** Between the password and the account: nobody is in before they type the code from their email. */
function CodeStep({ email, bot, next }: { email: string; bot: string | null; next: string | null }) {
  const { t } = useI18n();
  const go = useNavigate();
  const [code, setCode] = useState("");
  const [again, setAgain] = useState(false);
  const { busy, err, run } = useSubmit();
  return (
    <form
      className="card mx-auto max-w-md p-6"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => signIn("verify", { code })).then((ok) => ok && next && !bot && go(next));
      }}
    >
      <h2 className="flex items-center gap-2 font-bold"><MailCheck size={18} className="text-aq-light" /> {t(l("One step left: the code from your email", "ضل خطوة: الرمز من إيميلك"))}</h2>
      <p className="mt-1.5 text-sm text-mute">{t(l("We sent a 6-digit code to", "بعتنالك رمز من 6 أرقام على"))} <bdi dir="ltr" className="text-white">{email}</bdi></p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input className="input num !w-40 text-center text-xl tracking-[0.3em]" dir="ltr" inputMode="numeric" autoComplete="one-time-code" aria-label={t(l("Code", "الرمز"))} maxLength={6} required pattern="\d{6}" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
        <button className="btn-primary h-11" disabled={busy || code.length !== 6}>{t(l("Confirm", "أكّد"))}</button>
        <button type="button" disabled={busy || again} className="min-h-[44px] px-2 text-sm font-semibold text-aq-light disabled:text-mute" onClick={() => void run(() => accountCall("resend", {})).then((ok) => ok && setAgain(true))}>{again ? t(l("Sent again", "انبعت من جديد")) : t(l("Send a new code", "ابعت رمز جديد"))}</button>
      </div>
      <div className="mt-2"><Err e={err} /></div>
      <p className="mt-2 text-xs leading-relaxed text-mute">{t(l("It can take a minute. Check the spam folder too.", "ممكن ياخد دقيقة. شوف كمان مجلد السبام."))}</p>
      <button type="button" disabled={busy} className="mt-1 min-h-[44px] text-sm font-semibold text-aq-light" onClick={() => void run(signOut)}>{t(l("Wrong email? Go back", "الإيميل غلط؟ ارجع"))}</button>
    </form>
  );
}

const REFUSED: Record<string, L> = {
  broker: l("This account isn't at Orbex, so the bot stopped.", "هالحساب مو عند Orbex، فالبوت وقف."),
  ended: l("The bot's time ended.", "خلصت مدة البوت."),
};
const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

function BotCard({ b, swapDays, onChange }: { b: MyBot; swapDays: number; onChange: (d: MyBots) => void }) {
  const { t, lang } = useI18n();
  const [login, setLogin] = useState("");
  const { busy, err, run } = useSubmit();
  const mt = b.platform === "MQL4" ? "MT4" : "MT5";
  const change = (body: object) => run(async () => onChange(await accountCall<MyBots>(`bots/${b.id}/accounts`, body)));
  const ready = b.active && b.files.length > 0;
  const step = (n: number, title: L, body: ReactNode) => (
    <li className="flex gap-3">
      <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-aq/20 text-sm font-bold text-aq-light">{n}</span>
      <div className="min-w-0 flex-1 pt-0.5"><p className="font-semibold">{t(title)}</p>{body}</div>
    </li>
  );
  return (
    <article className="card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-4">
        {b.image ? <img src={b.image} alt="" className="h-14 w-14 rounded-xl object-cover" /> : <span className="grid h-14 w-14 place-items-center rounded-xl bg-aq/15 text-aq-light"><Bot size={26} /></span>}
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold">{b.name}</h3>
          <p className="mt-1 flex flex-wrap gap-1.5">
            <span className="chip">{mt}</span>
            {b.locked && <span className="chip"><Lock size={12} /> {t(l("Orbex only", "على Orbex بس"))}</span>}
            {!b.active ? <span className="chip border-rose-400/40 bg-rose-400/10 text-rose-200">{t(l("Ended", "انتهى"))}</span> : b.expiresAt && <span className="chip"><Clock size={12} /> {t(l("Until", "لحد"))} {fmtWhen(b.expiresAt, lang)}</span>}
          </p>
        </div>
      </div>
      <ol className="space-y-5">
        {step(1, l("Download it", "نزّله"), ready ? (
          <a href={`/api/account/bots/${b.id}/download`} className="btn-primary mt-2 px-4 text-sm"><Download size={16} /> {b.files.length === 1 ? b.files[0].path.split("/").pop() : t(l(`Download (${b.files.length} files)`, `تنزيل (${b.files.length} ملفات)`))} <span className="text-xs opacity-80" dir="ltr">{kb(b.files.reduce((n, f) => n + f.size, 0))}</span></a>
        ) : <p className="mt-1 text-sm text-mute">{t(l("Not available right now.", "مو متوفّر هلق."))}</p>)}
        {b.locked && step(2, l("Add your Orbex MetaTrader account number", "ضيف رقم حساب MetaTrader تبعك على Orbex"), (
          <div className="mt-2">
            <p className="mb-2 text-xs leading-relaxed text-mute">{t(l(`The bot only trades on the numbers you add here (up to ${b.maxAccounts}). A number you remove frees its place after ${swapDays} days.`, `البوت بيتداول بس على الأرقام اللي بتضيفها هون (لحد ${b.maxAccounts}). الرقم اللي بتشيله بيفضى مكانه بعد ${swapDays} يوم.`))}</p>
            <ul className="space-y-2">
              {b.accounts.map((a) => (
                <li key={a.login} className="flex items-center gap-3 rounded-xl border border-ink-line px-3 py-1.5">
                  <span className="min-w-0 flex-1 text-sm">
                    <bdi dir="ltr" className="num font-bold">{a.login}</bdi>
                    <span className={`block text-xs ${a.refused ? "text-rose-300" : "text-mute"}`}>{a.refused ? t(REFUSED[a.refused] ?? FAILED) : a.seenAt ? `${t(l("Bot last seen", "آخر مرة اشتغل البوت"))} ${fmtWhen(a.seenAt, lang)}` : t(l("Waiting for the bot to start", "ناطرين البوت يشتغل"))}</span>
                  </span>
                  <button type="button" disabled={busy} onClick={() => confirm(t(l(`Remove ${a.login}? The bot stops on it, and its place is free after ${swapDays} days.`, `تشيل ${a.login}؟ البوت بيوقف عليه، ومكانه بيفضى بعد ${swapDays} يوم.`))) && void change({ login: a.login, remove: true })} aria-label={`${t(l("Remove", "شيل"))} ${a.login}`} className="grid h-11 w-11 place-items-center rounded-lg text-mute hover:bg-white/5 hover:text-rose-300"><Trash2 size={16} /></button>
                </li>
              ))}
            </ul>
            {b.active && b.accounts.length < b.maxAccounts && (b.nextFreeAt ? <p className="mt-2 text-xs text-amber-200">{t(swapText(b.nextFreeAt, lang))}</p> : (
              <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); void change({ login }).then((ok) => ok && setLogin("")); }}>
                <input className="input num min-w-0 flex-1" dir="ltr" inputMode="numeric" required placeholder="1234567" aria-label={t(l("MetaTrader account number", "رقم حساب MetaTrader"))} value={login} onChange={(e) => setLogin(e.target.value.replace(/\D/g, "").slice(0, 15))} />
                <button className="btn-ghost h-11 px-4 text-sm" disabled={busy}><Plus size={16} /> {t(l("Add", "ضيف"))}</button>
              </form>
            ))}
            <div className="mt-2"><Err e={err} /></div>
            <a {...orbexLink("trading", "/account")} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-aq-light">{t(l("No Orbex account yet? Open one", "ما عندك حساب Orbex؟ افتح واحد"))}</a>
          </div>
        ))}
        {step(b.locked ? 3 : 2, l("Run it in MetaTrader", "شغّله على MetaTrader"), (
          <p className="mt-1 text-sm leading-relaxed text-mute">
            {t(l(`In ${mt}: File → Open Data Folder → MQL${mt[2]} → Experts. Put the files there, restart, then drag the bot onto a chart and turn on Algo Trading. Start on a demo account.`, `بـ ${mt}: File ثم Open Data Folder ثم MQL${mt[2]} ثم Experts. حط الملفات هنيك، سكّر البرنامج وافتحه، بعدين اسحب البوت عالشارت وشغّل Algo Trading. ابدأ بحساب تجريبي.`))}
            {b.locked && <> {t(l("Allow it to check its licence: Tools → Options → Expert Advisors → Allow WebRequest, and add", "واسمحله يتأكد من الرخصة: Tools ثم Options ثم Expert Advisors ثم Allow WebRequest، وضيف"))} <bdi dir="ltr" className="select-all font-mono text-white">https://trading.algoquant-sy.com</bdi></>}
          </p>
        ))}
      </ol>
    </article>
  );
}

function BotList({ me, wanted }: { me: Account; wanted: string | null }) {
  const { t } = useI18n();
  const [data, setData] = useState<MyBots | null>(null);
  const { err, run } = useSubmit();
  const ready = !me.termsDue;
  const asked = useRef("");
  useEffect(() => {
    void run(async () => setData(await accountCall<MyBots>("bots")));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // the visitor came from "Get it" on the Bots page: once the account is ready, the bot is added by itself
  useEffect(() => {
    if (!wanted || !/^\d+$/.test(wanted) || !ready || !data || asked.current === wanted) return;
    asked.current = wanted;
    if (!data.bots.some((b) => String(b.id) === wanted)) void run(async () => setData(await accountCall<MyBots>(`bots/${wanted}/get`, {})));
  }, [wanted, ready, data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section data-tour="account-bots">
      <h2 className="mb-4 text-xl font-bold">{t(l("My bots", "بوتاتي"))}</h2>
      <Err e={err} />
      {!data ? !err && <Loading /> : data.bots.length ? (
        <div className="space-y-4">{data.bots.map((b) => <BotCard key={b.id} b={b} swapDays={data.swapDays} onChange={setData} />)}</div>
      ) : (
        <div className="card py-10 text-center">
          <p className="mb-5 text-sm text-mute">{wanted && !ready ? t(l("Accept the terms above and your bot shows here.", "وافق على الشروط فوق وبيطلع البوت هون.")) : t(l("No bots yet.", "ما عندك بوتات لسا."))}</p>
          <Link to="/bots" className="btn-primary">{t(l("See the bots", "شوف البوتات"))}</Link>
        </div>
      )}
    </section>
  );
}

function PasswordForm() {
  const { t } = useI18n();
  const [f, setF] = useState({ current: "", next: "" });
  const [ok, setOk] = useState(false);
  const { busy, err, run } = useSubmit();
  return (
    <form className="mt-3 space-y-3" onSubmit={(e) => { e.preventDefault(); setOk(false); void run(() => accountDo("password", f)).then((done) => done && (setOk(true), setF({ current: "", next: "" }))); }}>
      <Field label={t(l("Current password", "كلمة السر الحالية"))}><input className="input" type="password" dir="ltr" autoComplete="current-password" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></Field>
      <Field label={t(l("New password", "كلمة السر الجديدة"))}><input className="input" type="password" dir="ltr" autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={200} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></Field>
      <Err e={err} />
      {ok && <p role="status" className="text-sm text-emerald-300">{t(l("Changed. Your other devices were signed out.", "تغيّرت. وأجهزتك التانية طلعت من الحساب."))}</p>}
      <button className="btn-ghost w-full" disabled={busy}>{t(l("Change it", "غيّرها"))}</button>
    </form>
  );
}

function DeleteAccount() {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const { busy, err, run } = useSubmit();
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-[44px] items-center gap-2 text-sm text-mute hover:text-rose-300"><Trash2 size={16} /> {t(l("Delete my account", "احذف حسابي"))}</button>
      {open && (
        <Dialog title={t(l("Delete your account?", "تحذف حسابك؟"))} onClose={() => setOpen(false)}>
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void run(() => accountDo("delete", { password })); }}>
            <p className="text-sm leading-relaxed text-[#c4d4ea]">{t(l("Your account, favourites, alerts and bots are deleted, and locked bots stop working. This can't be undone.", "بينحذف حسابك والمفضلة والتنبيهات والبوتات، والبوتات المقفولة بتوقف. ما فيك ترجّعها."))}</p>
            <Field label={t(l("Your password", "كلمة السر"))}><input className="input" type="password" dir="ltr" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            <Err e={err} />
            <div className="flex gap-2"><button className="btn flex-1 bg-rose-600 text-white hover:bg-rose-700" disabled={busy}>{t(l("Delete it", "احذفه"))}</button><button type="button" className="btn-ghost flex-1" onClick={() => setOpen(false)}>{t(l("Keep it", "خلّيه"))}</button></div>
          </form>
        </Dialog>
      )}
    </>
  );
}

function Home({ me, wanted }: { me: Account; wanted: string | null }) {
  const { t } = useI18n();
  const [reading, setReading] = useState(Boolean(me.termsDue));
  const { err, run } = useSubmit();
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-6">
        {me.termsDue && (
          <div className="rounded-[14px] border border-amber-300/40 bg-amber-300/5 p-5">
            <p className="flex items-center gap-2 font-bold"><TriangleAlert size={18} className="text-amber-200" /> {t(l("The terms changed", "الشروط تغيّرت"))}</p>
            <p className="mb-3 mt-1 text-sm text-mute">{t(l("Read and accept the new ones to keep getting bots.", "اقراها ووافق عليها لتكمّل تاخد بوتات."))}</p>
            <button type="button" className="btn-primary text-sm" onClick={() => setReading(true)}>{t(l("Read the terms", "اقرا الشروط"))}</button>
            <Err e={err} />
          </div>
        )}
        <BotList me={me} wanted={wanted} />
      </div>
      <aside className="card space-y-1 p-5">
        <p className="text-lg font-bold">{me.name}</p>
        <p className="flex items-center gap-1.5 break-all text-sm text-mute" dir="ltr">{me.email} {me.verified && <ShieldCheck size={15} className="shrink-0 text-emerald-300" aria-label={t(l("Confirmed", "مؤكّد"))} />}</p>
        <Link to="/my" className="flex min-h-[44px] items-center pt-2 text-sm font-semibold text-aq-light">{t(l("My favourites and alerts", "مفضلتي وتنبيهاتي"))}</Link>
        <details className="border-t border-ink-line pt-1"><summary className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm"><KeyRound size={16} className="text-mute" /> {t(l("Change password", "تغيير كلمة السر"))}</summary><PasswordForm /></details>
        <button type="button" onClick={() => void run(signOut)} className="flex min-h-[44px] w-full items-center gap-2 border-t border-ink-line text-sm hover:text-aq-light"><LogOut size={16} className="text-mute" /> {t(l("Sign out", "تسجيل خروج"))}</button>
        <DeleteAccount />
      </aside>
      {reading && <TermsDialog onClose={() => setReading(false)} onAccept={() => (setReading(false), void run(() => accountDo("terms", { terms: LEGAL_UPDATED })))} />}
    </div>
  );
}

/** /account/reset#token, from the "forgot password" email. */
export function ResetPage() {
  const { t } = useI18n();
  const [token] = useState(() => window.location.hash.slice(1));
  const [password, setPassword] = useState("");
  const [ok, setOk] = useState(false);
  const { busy, err, run } = useSubmit();
  // the link opens the account: take it out of the address bar and the history
  useEffect(() => window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search), []);
  return (
    <>
      <PageHero title={l("A new password", "كلمة سر جديدة")} lead={l("Choose it once. Every device that was signed in is signed out.", "اختارها مرة وحدة. وكل جهاز كان داخل بيطلع من الحساب.")} />
      <div className="wrap">
        <form className="card mx-auto max-w-md space-y-4 p-6" onSubmit={(e) => { e.preventDefault(); void run(() => accountCall("reset", { token, password })).then(setOk); }}>
          {ok ? (
            <><p role="status" className="text-sm text-emerald-300">{t(l("Your new password is saved.", "انحفظت كلمة السر الجديدة."))}</p><Link to="/account?in=1" className="btn-primary w-full">{t(l("Sign in", "تسجيل دخول"))}</Link></>
          ) : (
            <>
              <Field label={t(l("New password", "كلمة السر الجديدة"))} hint={t(l(`At least ${MIN_PASSWORD} characters.`, `${MIN_PASSWORD} أحرف على الأقل.`))}><input className="input" type="password" dir="ltr" autoComplete="new-password" required minLength={MIN_PASSWORD} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
              <Err e={token ? err : ERR.link} />
              <button className="btn-primary w-full" disabled={busy || !token}>{t(l("Save it", "احفظها"))}</button>
            </>
          )}
        </form>
      </div>
    </>
  );
}

/** Only a path on this site, so a link can't send someone elsewhere after signing in. */
const safeNext = (v: string | null) => (v && /^\/(?![/\\])/.test(v) ? v : null);

export default function AccountPage() {
  const { t } = useI18n();
  const me = useAccount();
  const [q] = useSearchParams();
  const wanted = q.get("bot");
  return (
    <>
      <PageHero
        title={me?.signedIn ? l("My account", "حسابي") : l("Your free account", "حسابك المجاني")}
        lead={me?.signedIn ? l("Your bots, and the MetaTrader accounts they run on.", "بوتاتك، وحسابات MetaTrader اللي بتشتغل عليها.") : l("For bots, favourites and alerts. Looking around the site needs no account.", "للبوتات والمفضلة والتنبيهات. تصفّح الموقع ما بدو حساب.")}
      />
      <div className="wrap" aria-label={t(l("Account", "الحساب"))}>
        {!me ? <Loading /> : me.signedIn ? <Home key={me.email} me={me} wanted={wanted} /> : me.pending ? <CodeStep email={me.email!} bot={wanted} next={safeNext(q.get("next"))} /> : <SignForm first={q.get("in") ? "login" : "signup"} bot={wanted} next={safeNext(q.get("next"))} />}
      </div>
    </>
  );
}
