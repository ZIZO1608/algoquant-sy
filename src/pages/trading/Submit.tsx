import { ArrowBigUp, ArrowRight, Check, Code2, Lightbulb, Upload } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Select } from "../../components/Select";
import { PageHero, SectionHead } from "../../components/ui";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { play } from "../../lib/sound";
import { track } from "../../lib/track";
import { Empty, Field, useApi } from "./bits";

type Idea = { id: number; title: string; description: string; market: string; status: "planned" | "building" | "live"; votes: number; mine: 0 | 1 };
const IDEA_STATUS: Record<Idea["status"], { t: L; c: string }> = {
  planned: { t: l("On our list", "بالقائمة"), c: "" },
  building: { t: l("Being built", "عم ينبنى"), c: "border-aq/50 text-aq-light" },
  live: { t: l("Ready", "جاهز"), c: "border-emerald-400/40 text-emerald-300" },
};
const ERR: Record<string, L> = {
  slow_down: l("You've sent several already. Try again in an hour.", "بعتت كذا مرة. جرّب بعد ساعة."),
  missing: l("Fill in the name, the title and a description of at least 10 letters.", "عبّي الاسم والعنوان ووصف من 10 أحرف على الأقل."),
  email: l("That email doesn't look right.", "هالإيميل فيه شي غلط."),
  contact: l("Leave an email or a WhatsApp number so we can answer you.", "اترك إيميل أو رقم واتساب لنقدر نردّ عليك."),
  terms: l("Accept the terms first.", "وافق على الشروط أول."),
  too_big: l("The file is bigger than 8 MB.", "الملف أكبر من 8 ميغا."),
  file_type: l("Send an ex4, ex5, mq4, mq5, set, zip or pdf file.", "ابعت ملف ex4 أو ex5 أو mq4 أو mq5 أو set أو zip أو pdf."),
};
const HOW: { t: L; d: L }[] = [
  { t: l("Send your bot", "ابعت البوت"), d: l("Describe it, attach the file or a test report, and say what you'd like to earn.", "احكيلنا عنه، وأرفق الملف أو تقرير اختبار، وقديش حابب تاخد.") },
  { t: l("We test it", "منختبره"), d: l("Our team runs it on its market and shows you the numbers on your private page.", "فريقنا بيشغّله على سوقه وبيورجيك الأرقام بصفحتك الخاصة.") },
  { t: l("Agree and sign", "منتّفق وبتوقّع"), d: l("We offer a share. You read the agreement and sign it from your phone.", "منعرض عليك حصة. بتقرا الاتفاقية وبتوقّعها من موبايلك.") },
  { t: l("Follow your sales", "تابع مبيعاتك"), d: l("Every sale and what you earned from it shows on the same page.", "كل بيعة وقديش ربحت منها بتطلع بنفس الصفحة.") },
];

function Ideas({ version }: { version: number }) {
  const { t } = useI18n();
  const { data, setData, reload } = useApi<{ ideas: Idea[] }>("/api/ideas");
  useEffect(() => {
    if (version) void reload();
  }, [version, reload]);
  if (!data?.ideas.length) return null;
  const vote = async (i: Idea) => {
    const on = !i.mine;
    const put = (votes: number, mine: 0 | 1) => setData({ ideas: data.ideas.map((x) => (x.id === i.id ? { ...x, votes, mine } : x)) });
    put(i.votes + (on ? 1 : -1), on ? 1 : 0);
    play(on ? "save" : "remove");
    const r = await fetch(`/api/ideas/${i.id}/vote`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }) }).catch(() => null);
    if (r?.ok) put((await r.json()).votes, on ? 1 : 0);
    else put(i.votes, i.mine);
  };
  return (
    <section className="wrap mt-20">
      <SectionHead title={l("Ideas you can vote for", "أفكار فيك تصوّت عليها")} lead={l("Votes help us choose what to build next.", "أصواتكم بتساعدنا نختار شو نبني بعدين.")} />
      <ul className="grid gap-3 md:grid-cols-2">
        {data.ideas.map((i) => (
          <li key={i.id} className="card flex gap-4 p-5">
            <button
              type="button"
              aria-pressed={!!i.mine}
              disabled={i.status === "live"}
              onClick={() => void vote(i)}
              aria-label={`${t(l("Vote for", "صوّت لـ"))} ${i.title}`}
              className={`flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl border transition-colors ${i.mine ? "border-aq bg-aq/15 text-white" : "border-ink-line text-mute hover:text-white"}`}
            >
              <ArrowBigUp size={20} fill={i.mine ? "currentColor" : "none"} />
              <span className="num text-sm font-bold">{i.votes}</span>
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-bold" dir="auto">{i.title}</h3>
                <span className={`chip ${IDEA_STATUS[i.status].c}`}>{t(IDEA_STATUS[i.status].t)}</span>
              </div>
              <p className="mt-1 line-clamp-3 text-sm text-mute" dir="auto">{i.description}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function SubmitPage() {
  const { t, lang } = useI18n();
  const { features } = useConfig();
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const kind = params.get("as") === "developer" ? "bot" : "idea";
  const bot = kind === "bot";
  const [state, setState] = useState("");
  const [file, setFile] = useState("");
  const [platform, setPlatform] = useState("MQL5");
  const [sent, setSent] = useState(0);
  if (!features.submissions)
    return (
      <div className="wrap pt-32">
        <Empty title={l("This section is closed right now", "هالقسم مسكّر هلق")} />
      </div>
    );

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const body = new FormData(form);
    body.set("kind", kind);
    body.set("lang", lang);
    setState("busy");
    const r = await fetch("/api/submissions", { method: "POST", body }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) return setState(j?.error || "error");
    play("success");
    track("trading", bot ? "bot_submit" : "idea_submit", "/submit");
    if (j.token) return go(`/submit/t/${j.token}`, { state: { fresh: true } });
    form.reset();
    setPlatform("MQL5");
    setState("sent");
    setSent((n) => n + 1);
  };
  const tab = (on: boolean) => `flex min-h-[72px] flex-1 items-center gap-3 rounded-2xl border p-4 text-start transition-colors ${on ? "border-aq bg-aq/15" : "border-ink-line bg-ink-2 hover:border-[#2a4a73]"}`;
  const pick = (as: string) => {
    setState("");
    setFile("");
    setParams(as ? { as } : {}, { replace: true, preventScrollReset: true });
  };
  const legal = "font-semibold text-aq-light underline underline-offset-4";
  return (
    <>
      <PageHero
        title={l("Have an idea for a bot? Or built one?", "عندك فكرة بوت؟ أو بنيت واحد؟")}
        lead={l("Suggest a bot and others vote for it. Or sell your own here: we test it, agree on your share, and you follow every sale.", "اقترح بوت والناس بتصوّت عليه. أو بيع البوت تبعك عنا: منختبره، منتّفق على حصتك، وبتتابع كل بيعة.")}
      />
      <section className="wrap">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row" data-tour="submit-kind">
          <button type="button" aria-pressed={!bot} onClick={() => pick("")} className={tab(!bot)}>
            <Lightbulb size={24} className="shrink-0 text-aq-light" />
            <span>
              <b className="block">{t(l("I have an idea", "عندي فكرة"))}</b>
              <span className="text-sm text-mute">{t(l("Tell us what it should do", "احكيلنا شو لازم يعمل"))}</span>
            </span>
          </button>
          <button type="button" aria-pressed={bot} onClick={() => pick("developer")} className={tab(bot)}>
            <Code2 size={24} className="shrink-0 text-aq-light" />
            <span>
              <b className="block">{t(l("I'm a developer", "أنا مطوّر"))}</b>
              <span className="text-sm text-mute">{t(l("I want to sell my bot here", "بدي بيع البوت تبعي هون"))}</span>
            </span>
          </button>
        </div>
        <div className={bot ? "grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.4fr_1fr]" : "max-w-3xl"}>
          {state === "sent" ? (
            <div className="card flex flex-col items-center py-14 text-center" role="status">
              <span className="animate-pop-in mb-4 grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-300">
                <Check size={28} />
              </span>
              <h2 className="mb-2 text-xl font-bold">{t(l("We got your idea", "وصلتنا فكرتك"))}</h2>
              <p className="max-w-md text-sm text-mute">{t(l("Our team reads every one. If we take it on, it joins the voting list.", "فريقنا بيقرا كل الأفكار. إذا اعتمدناها، بتنزل بقائمة التصويت."))}</p>
              <button type="button" className="btn-ghost mt-6" onClick={() => setState("")}>
                {t(l("Send another", "ابعت غيرها"))}
              </button>
            </div>
          ) : (
            <form key={kind} onSubmit={submit} className="card space-y-4 p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t(l("Your name", "اسمك"))} hint={bot ? t(l("Your full legal name: it goes into the agreement.", "الاسم الكامل الرسمي: بينكتب بالاتفاقية.")) : undefined}>
                  <input name="name" required maxLength={120} autoComplete="name" className="input" />
                </Field>
                <Field label={bot ? t(l("Email", "الإيميل")) : t(l("Email (optional)", "الإيميل (اختياري)"))}>
                  <input name="email" type="email" maxLength={160} autoComplete="email" dir="ltr" className="input" />
                </Field>
              </div>
              {bot && (
                <Field label={t(l("WhatsApp", "واتساب"))} hint={t(l("An email or a WhatsApp number is enough.", "بيكفي إيميل أو رقم واتساب."))}>
                  <input name="phone" type="tel" maxLength={40} autoComplete="tel" dir="ltr" className="input" />
                </Field>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={bot ? t(l("Bot name", "اسم البوت")) : t(l("Name your idea", "سمّي فكرتك"))}>
                  <input name="title" required maxLength={120} className="input" />
                </Field>
                <Field label={t(l("Market", "السوق"))}>
                  <input name="market" maxLength={80} className="input" placeholder={t(l("Gold, EUR/USD…", "ذهب، يورو/دولار…"))} />
                </Field>
              </div>
              <Field label={bot ? t(l("How does it trade?", "كيف بيتداول؟")) : t(l("What should it do?", "شو لازم يعمل؟"))}>
                <textarea name="description" required minLength={10} maxLength={4000} rows={5} className="input" placeholder={bot ? undefined : t(l("When it buys, when it sells, when it stops", "إيمت بيشتري، إيمت بيبيع، وإيمت بيوقف"))} />
              </Field>
              {bot && (
                <>
                  <Field label={t(l("Biggest risk or weak point", "أكبر مخاطرة أو نقطة ضعف"))}>
                    <textarea name="risk_notes" maxLength={1500} rows={2} className="input" />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <Field label={t(l("Platform", "المنصة"))}>
                      <Select name="platform" value={platform} onChange={setPlatform} options={[{ value: "MQL5", label: "MetaTrader 5" }, { value: "MQL4", label: "MetaTrader 4" }]} />
                    </Field>
                    <Field label={t(l("Price you suggest", "السعر المقترح"))}>
                      <input name="price" maxLength={60} className="input" placeholder="$99" />
                    </Field>
                    <Field label={t(l("Share you want (%)", "الحصة المطلوبة (%)"))}>
                      <input name="wants_share" inputMode="numeric" pattern="\d{1,2}" maxLength={2} dir="ltr" className="input num" />
                    </Field>
                  </div>
                  <Field label={t(l("Link to results (optional)", "رابط نتائج (اختياري)"))} hint={t(l("Myfxbook, a video or a report. It has to start with https://", "Myfxbook أو فيديو أو تقرير. لازم يبلّش بـ https://"))}>
                    <input name="test_url" type="url" pattern="https://.*" maxLength={500} dir="ltr" className="input" />
                  </Field>
                  <label className="flex min-h-[64px] cursor-pointer items-center gap-3 rounded-xl border border-dashed border-ink-line px-4 py-3 text-sm transition-colors focus-within:border-aq hover:border-aq">
                    <Upload size={20} className="shrink-0 text-aq-light" aria-hidden />
                    <span className="min-w-0">
                      <b className="block truncate font-semibold" dir="auto">{file || t(l("Attach the bot or a test report", "أرفق البوت أو تقرير اختبار"))}</b>
                      <span className="text-xs text-mute">{t(l("ex4, ex5, set, zip or pdf, up to 8 MB. You don't have to send the source code.", "ex4، ex5، set، zip أو pdf، لحد 8 ميغا. مو لازم تبعت الكود المصدري."))}</span>
                    </span>
                    <input type="file" name="file" accept=".ex4,.ex5,.mq4,.mq5,.zip,.set,.pdf" className="sr-only" onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")} />
                  </label>
                </>
              )}
              <label className="flex items-start gap-3 text-sm leading-relaxed text-[#c4d4ea]">
                <input type="checkbox" name="terms" value="yes" required className="mt-1 h-5 w-5 shrink-0 accent-[#089bfb]" />
                <span>
                  {bot ? t(l("The bot is mine or I'm allowed to sell it, and I accept the", "البوت إلي أو مسموح لي بيعه، وموافق على")) : t(l("I accept the", "موافق على"))}{" "}
                  <Link to="/terms" target="_blank" className={legal}>{t(l("terms", "الشروط"))}</Link> {t(l("and the", "و"))}{" "}
                  <Link to="/privacy" target="_blank" className={legal}>{t(l("privacy policy", "سياسة الخصوصية"))}</Link>
                </span>
              </label>
              {state && state !== "busy" && (
                <p role="alert" className="text-sm text-rose-300">
                  {t(ERR[state] ?? l("It didn't send. Check your connection and try again.", "ما انبعتت. تأكّد من الاتصال وجرّب مرة تانية."))}
                </p>
              )}
              <button className="btn-primary w-full sm:w-auto sm:px-8" disabled={state === "busy"}>
                {state === "busy" ? t(l("Sending…", "عم تنبعت…")) : bot ? t(l("Send my bot for review", "ابعت البوت للمراجعة")) : t(l("Send my idea", "ابعت الفكرة"))}
                <ArrowRight size={16} className="rtl:rotate-180" />
              </button>
            </form>
          )}
          {bot && (
            <ol className="card space-y-5 p-5 sm:p-6">
              {HOW.map((s, i) => (
                <li key={i} className="flex gap-3">
                  <span className="num grid h-8 w-8 shrink-0 place-items-center rounded-full border border-aq/40 text-sm text-aq-light">{i + 1}</span>
                  <div>
                    <h3 className="font-bold">{t(s.t)}</h3>
                    <p className="mt-0.5 text-sm leading-relaxed text-mute">{t(s.d)}</p>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </div>
      </section>
      <Ideas version={sent} />
    </>
  );
}
