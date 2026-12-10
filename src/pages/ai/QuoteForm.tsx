import { play } from "../../lib/sound";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, CheckCircle2, MessageCircle } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { RollText } from "../../components/RollText";
import { groupFor, quoteGroups, type Question, type QuoteGroup } from "../../content/quote";
import { useConfig } from "../../lib/config";
import { l, useI18n } from "../../lib/i18n";
import { track } from "../../lib/track";

type Answers = Record<string, string | string[]>;
const EASE = [0.22, 1, 0.36, 1] as const;

const answered = (q: Question, a: Answers) => {
  const v = a[q.id];
  return q.optional || (Array.isArray(v) ? v.length > 0 : !!v?.trim());
};

/**
 * Quote request, one question per screen. Opening it from a service card (?service=agent_dine)
 * skips the "what do you need" step and fills in that service.
 */
export function QuoteForm() {
  const { t, lang } = useI18n();
  const [params] = useSearchParams();
  const start = useMemo(() => groupFor(params.get("service")), [params]);
  const [group, setGroup] = useState<QuoteGroup | undefined>(start.group);
  const [answers, setAnswers] = useState<Answers>(() => (start.item ? ({ item: start.group!.questions[0].kind === "many" ? [start.item] : start.item }) as Answers : {}));
  // when the service came from a card, its "which one" question is already answered, so start after it
  const [step, setStep] = useState(start.group ? (start.item ? 1 : 0) : -1);
  const [dir, setDir] = useState(1);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error" | "missing">("idle");
  const [sentTo, setSentTo] = useState("");
  const cfg = useConfig();
  const waNumber = (cfg.whatsapp || "+963 984 623 568").replace(/\D/g, "");

  const questions = (group?.questions ?? []).filter((q) => {
    if (!q.when) return true;
    const v = answers[q.when.id];
    return Array.isArray(v) ? v.includes(q.when.value) : v === q.when.value;
  });
  const total = questions.length + 2; // service + questions + contact
  const contactStep = questions.length;
  const q = step >= 0 && step < questions.length ? questions[step] : undefined;

  const go = (to: number) => {
    setDir(to > step ? 1 : -1);
    setStep(to);
  };
  const pickGroup = (g: QuoteGroup) => {
    if (g.key !== group?.key) setAnswers({});
    setGroup(g);
    setDir(1);
    setStep(0);
  };
  const choose = (question: Question, value: string) => {
    if (question.kind === "many") {
      const cur = (answers[question.id] as string[] | undefined) ?? [];
      setAnswers({ ...answers, [question.id]: cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value] });
    } else {
      setAnswers({ ...answers, [question.id]: value });
      // single choice: move on by itself after a beat so the tick is visible
      window.setTimeout(() => go(step + 1), 260);
    }
  };

  /** Answers in English for the team; with `local`, in the visitor's language for their confirmation email. */
  const details = (local = false) =>
    questions
      .filter((qq) => answers[qq.id] && answers[qq.id].length)
      .map((qq) => {
        const v = answers[qq.id];
        const label = (val: string) => {
          const c = qq.choices?.find((cc) => cc.value === val);
          return c ? (local ? t(c.label) : c.label.en) : val;
        };
        return { q: local ? t(qq.label) : qq.label.en, a: Array.isArray(v) ? v.map(label).join(local && lang === "ar" ? "، " : ", ") : qq.kind === "text" ? v : label(v) };
      });

  const field = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
  const payload = (f: FormData) =>
    JSON.stringify({
      name: field(f, "name"),
      phone: field(f, "phone"),
      email: field(f, "email"),
      service: group!.label.en,
      serviceLocal: t(group!.label),
      message: field(f, "message"),
      details: details(),
      detailsLocal: details(true),
      lang,
    });

  /** The whole request as one WhatsApp message, in the visitor's language. */
  const whatsappText = (f: FormData) => {
    const lines = [
      t(l("Hi AlgoQuant, I'd like a quote.", "مرحبا AlgoQuant، بدي عرض سعر.")),
      "",
      `${t(l("Service", "الخدمة"))}: ${t(group!.label)}`,
      ...questions
        .filter((qq) => answers[qq.id] && answers[qq.id].length)
        .map((qq) => {
          const v = answers[qq.id];
          const label = (val: string) => {
            const c = qq.choices?.find((cc) => cc.value === val);
            return c ? t(c.label) : val;
          };
          return `${t(qq.label)} ${Array.isArray(v) ? v.map(label).join("، ") : qq.kind === "text" ? v : label(v)}`;
        }),
      "",
      `${t(l("Name", "الاسم"))}: ${f.get("name")}`,
      ...[field(f, "phone"), field(f, "email")].filter(Boolean).map((v) => `${t(l("Contact", "التواصل"))}: ${v}`),
    ];
    const msg = String(f.get("message") ?? "").trim();
    if (msg) lines.push(`${t(l("Notes", "ملاحظات"))}: ${msg}`);
    return lines.join("\n");
  };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!group) return;
    const f = new FormData(e.currentTarget);
    // WhatsApp or email, at least one, so we can answer
    if (!field(f, "phone") && !field(f, "email")) {
      setState("missing");
      play("error");
      return;
    }
    setSentTo(field(f, "email"));
    const viaWhatsapp = ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "whatsapp";
    if (viaWhatsapp) {
      // open WhatsApp right away (inside the click) so the browser doesn't block it as a popup
      window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(whatsappText(f))}`, "_blank", "noopener");
      track("ai", "lead_whatsapp");
      // still save it in the admin panel; WhatsApp already has it, so a failed save is not an error here
      fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload(f),
      }).catch(() => null);
      setState("done");
      play("success");
      return;
    }
    setState("sending");
    const res = await fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload(f),
    }).catch(() => null);
    if (res?.ok) {
      setState("done");
      play("success");
      track("ai", "lead_submitted");
    } else {
      setState("error");
      play("error");
    }
  }

  if (state === "done")
    return (
      <div className="flex flex-col items-start gap-4 py-10">
        <CheckCircle2 size={44} className="text-emerald-400" />
        <h2 className="text-2xl font-extrabold">{t(l("Got it. We'll be in touch.", "وصلنا طلبك. رح نحكيك قريباً."))}</h2>
        <p className="text-mute">{t(l("Our team will reply within 24–48 hours with a plan and a price.", "فريقنا رح يرد عليك خلال ⁦24–48⁩ ساعة بخطة وسعر."))}</p>
        {sentTo && (
          <p className="text-sm text-mute">
            {t(l("We sent a confirmation to", "بعتنالك تأكيد على"))} <span className="font-semibold text-white" dir="ltr">{sentTo}</span>
          </p>
        )}
      </div>
    );

  // before a service is picked the number of questions is unknown, so show a small start on the bar and no counter
  const progress = group ? (step + 2) / total : 0.1;

  return (
    <div>
      {/* progress */}
      <div className="mb-7 flex items-center gap-4">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-line">
          <motion.div
            className="h-full origin-[0%] rounded-full bg-gradient-to-r from-aq to-cyan-300 shadow-[0_0_10px_#089bfb] rtl:origin-[100%]"
            animate={{ scaleX: progress }}
            transition={{ duration: 0.5, ease: EASE }}
          />
        </div>
        {group && (
          <span className="text-xs font-bold text-mute" dir="ltr">
            {step + 2} / {total}
          </span>
        )}
      </div>

      <AnimatePresence mode="wait" custom={dir} initial={false}>
        <motion.div
          key={`${group?.key ?? "none"}-${step}`}
          custom={dir}
          initial={{ opacity: 0, x: 28 * dir * (lang === "ar" ? -1 : 1) }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -28 * dir * (lang === "ar" ? -1 : 1) }}
          transition={{ duration: 0.28, ease: EASE }}
        >
          {step === -1 && (
            <>
              <h2 className="mb-5 text-xl font-extrabold">{t(l("What do you need?", "شو بتحتاج؟"))}</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                {quoteGroups.map((g) => {
                  const Icon = g.icon;
                  const on = group?.key === g.key;
                  return (
                    <button
                      key={g.key}
                      type="button"
                      onClick={() => pickGroup(g)}
                      className={`quote-choice flex items-start gap-3 p-4 text-start ${on ? "is-on" : ""}`}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-aq/40 bg-aq/10 text-aq-light">
                        <Icon size={19} />
                      </span>
                      <span>
                        <span className="block font-bold">{t(g.label)}</span>
                        <span className="text-sm text-mute">{t(g.desc)}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {q && (
            <>
              <h2 className="text-xl font-extrabold">{t(q.label)}</h2>
              <p className="mb-5 mt-1 min-h-[1.25rem] text-sm text-mute">
                {q.hint ? t(q.hint) : q.kind === "text" ? t(l("Optional", "اختياري")) : ""}
              </p>
              {q.kind === "text" ? (
                <textarea
                  autoFocus
                  rows={4}
                  maxLength={600}
                  className="input"
                  value={(answers[q.id] as string) ?? ""}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                />
              ) : (
                <div className="grid gap-2.5 sm:grid-cols-2" role={q.kind === "one" ? "radiogroup" : "group"} aria-label={t(q.label)}>
                  {q.choices!.map((c) => {
                    const v = answers[q.id];
                    const on = Array.isArray(v) ? v.includes(c.value) : v === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        role={q.kind === "one" ? "radio" : "checkbox"}
                        aria-checked={on}
                        onClick={() => choose(q, c.value)}
                        className={`quote-choice flex items-center gap-3 px-4 py-3.5 text-start font-semibold ${on ? "is-on" : ""}`}
                      >
                        <span className={`grid h-5 w-5 shrink-0 place-items-center border ${q.kind === "one" ? "rounded-full" : "rounded-md"} ${on ? "border-aq bg-aq text-white" : "border-ink-line"}`}>
                          {on && <Check size={13} strokeWidth={3} />}
                        </span>
                        {t(c.label)}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {step === contactStep && group && (
            <form id="quote-contact" onSubmit={submit} className="grid gap-4">
              <div>
                <h2 className="text-xl font-extrabold">{t(l("Where do we send the quote?", "لوين نبعتلك العرض؟"))}</h2>
                <p className="mt-1 text-sm text-mute">{t(l("We reply within 24–48 hours. Leave your WhatsApp, your email, or both.", "منرد خلال ⁦24–48⁩ ساعة. اترك رقم الواتساب أو الإيميل أو الاتنين."))}</p>
              </div>
              <input name="name" required autoFocus maxLength={120} autoComplete="name" className="input" placeholder={t(l("Your name", "اسمك"))} />
              <div className="grid gap-4 sm:grid-cols-2">
                <input name="phone" type="tel" maxLength={40} autoComplete="tel" dir="ltr" className="input rtl:text-right" placeholder={t(l("WhatsApp number", "رقم الواتساب"))} onInput={() => state === "missing" && setState("idle")} />
                <input name="email" type="email" maxLength={160} autoComplete="email" dir="ltr" className="input rtl:text-right" placeholder={t(l("Email (we'll send a confirmation)", "الإيميل (منبعتلك تأكيد)"))} onInput={() => state === "missing" && setState("idle")} />
              </div>
              <textarea name="message" rows={3} maxLength={2000} className="input" placeholder={t(l("Anything else we should know? (optional)", "في شي تاني لازم نعرفه؟ (اختياري)"))} />
              {state === "missing" && <p className="text-sm text-amber-300">{t(l("Add your WhatsApp number or your email so we can reply.", "ضيف رقم الواتساب أو الإيميل لنقدر نرد عليك."))}</p>}
              {state === "error" && <p className="text-sm text-amber-300">{t(l("Couldn't send. Please try WhatsApp.", "ما زبط الإرسال. جرّب واتساب."))}</p>}
            </form>
          )}
        </motion.div>
      </AnimatePresence>

      {/* nav */}
      <div className="mt-7 flex items-center justify-between gap-3">
        {step > -1 ? (
          <button type="button" onClick={() => go(step - 1)} className="btn-ghost px-5">
            <ArrowLeft size={16} className="rtl:rotate-180" /> {t(l("Back", "رجوع"))}
          </button>
        ) : (
          <span />
        )}
        {step === contactStep ? (
          <div className="flex flex-wrap justify-end gap-3">
            <button form="quote-contact" value="whatsapp" disabled={state === "sending"} className="btn-primary bg-emerald-500 px-6 hover:bg-emerald-400">
              <MessageCircle size={16} />
              <RollText text={t(l("Send on WhatsApp", "ابعت عالواتساب"))} />
            </button>
            <button form="quote-contact" value="site" disabled={state === "sending"} className="btn-primary px-7">
              <RollText text={state === "sending" ? t(l("Sending…", "عم نبعت…")) : t(l("Send request", "ابعت الطلب"))} />
              <ArrowRight size={16} className="rtl:rotate-180" />
            </button>
          </div>
        ) : step >= 0 && q && (q.kind !== "one" || q.optional || answers[q.id]) ? (
          <button type="button" disabled={!answered(q, answers)} onClick={() => go(step + 1)} className="btn-primary px-7 disabled:opacity-40">
            <RollText text={q.kind === "text" && !String(answers[q.id] ?? "").trim() ? t(l("Skip", "تخطّي")) : t(l("Next", "التالي"))} />
            <ArrowRight size={16} className="rtl:rotate-180" />
          </button>
        ) : null}
      </div>
    </div>
  );
}
