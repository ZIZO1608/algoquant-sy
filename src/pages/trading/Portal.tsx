import { Check, Copy, FileText, Fingerprint, PenLine, Send } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { l, useI18n, type L } from "../../lib/i18n";
import { confirmWithDevice, passkeyAvailable } from "../../lib/passkey";
import { play } from "../../lib/sound";
import { Empty, Field, fmtWhen, Loading, pct, tone, useApi } from "./bits";

// The developer's private page: conversation, test results, the offer, signing and sales (server/submissions.mjs).
type View = {
  id: number; name: string; title: string; platform: string; market: string; price: string; status: string; email: string; fileName: string; createdAt: string;
  tests: { profit?: number | null; win?: number | null; dd?: number | null; period?: string; note?: string };
  share: number | null;
  messages: { id: number; who: "dev" | "team" | "system"; body: string; created_at: string }[];
  sales: { id: number; net_cents: number; dev_cents: number; note: string; sold_on: string; paid_at: string | null }[];
  agreement: { version: string; lang: string; title: string; sections: [heading: string, paragraphs: string[]][]; hash: string } | null;
  needsCode: boolean;
  signed: { at: string; name: string; hash: string; emailVerified: boolean; passkey: boolean; teamName: string | null; teamAt: string | null } | null;
};
const STEPS: { id: string; t: L }[] = [
  { id: "new", t: l("Received", "وصلنا") },
  { id: "reviewing", t: l("Review", "مراجعة") },
  { id: "testing", t: l("Testing", "اختبار") },
  { id: "offer", t: l("Offer", "العرض") },
  { id: "signed", t: l("Signed", "التوقيع") },
  { id: "live", t: l("On the site", "عالموقع") },
];
const SYSTEM: Record<string, L> = {
  new: l("Back to the start of the queue.", "رجع لأول الدور."),
  reviewing: l("We started reviewing your bot.", "بلّشنا نراجع البوت."),
  testing: l("Your bot is being tested.", "البوت عم ينختبر."),
  rejected: l("We won't list this bot for now.", "ما رح نعرض هالبوت حالياً."),
  signed: l("You signed the agreement.", "وقّعت الاتفاقية."),
  countersigned: l("AlgoQuant signed too. The agreement is complete.", "AlgoQuant وقّعت كمان. الاتفاقية كاملة."),
  live: l("Your bot was added to the site.", "انضاف البوت للموقع."),
};
const SIGN_ERR: Record<string, L> = {
  changed: l("The agreement changed while this page was open. Read it again, then sign.", "الاتفاقية تغيّرت وهالصفحة مفتوحة. اقراها مرة تانية وبعدين وقّع."),
  signature: l("Draw your signature in the box.", "ارسم توقيعك بالمربع."),
  code: l("That code isn't right.", "هالرمز مو صحيح."),
  code_expired: l("Ask for a new code: this one expired or had too many tries.", "اطلب رمز جديد: هاد خلص وقته أو انجرّب كتير."),
  passkey: l("The device check didn't pass. Try again, or sign without it.", "تأكيد الجهاز ما زبط. جرّب مرة تانية، أو وقّع بدونه."),
  slow_down: l("Too many tries. Wait a little.", "محاولات كتيرة. استنى شوي."),
  not_ready: l("The offer isn't open any more. Reload the page.", "العرض ما عاد مفتوح. حدّث الصفحة."),
  missing: l("Write your name and tick the box.", "اكتب اسمك وأشّر عالمربع."),
};
const money = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
const W = 900;
const H = 300;

/** Signature box for finger, pen or mouse. Calls back with a PNG, or "" when cleared. */
function Pad({ onChange }: { onChange: (png: string) => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLCanvasElement>(null);
  const [empty, setEmpty] = useState(true);
  const length = useRef(0);
  const reset = useCallback(() => {
    const c = ref.current!;
    // a fixed size keeps the drawing when the phone is turned; CSS scales it
    c.width = W;
    c.height = H;
    const x = c.getContext("2d")!;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, W, H);
    Object.assign(x, { lineWidth: 5, lineCap: "round", lineJoin: "round", strokeStyle: "#0d1a31" });
    length.current = 0;
    setEmpty(true);
  }, []);
  useEffect(() => {
    reset();
    const c = ref.current!;
    const x = c.getContext("2d")!;
    let last: [number, number] | null = null;
    const at = (e: PointerEvent): [number, number] => {
      const r = c.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
    };
    const down = (e: PointerEvent) => {
      e.preventDefault();
      c.setPointerCapture(e.pointerId);
      last = at(e);
    };
    const move = (e: PointerEvent) => {
      if (!last) return;
      const p = at(e);
      x.beginPath();
      x.moveTo(...last);
      x.lineTo(...p);
      x.stroke();
      length.current += Math.hypot(p[0] - last[0], p[1] - last[1]);
      last = p;
      setEmpty(false);
    };
    const up = () => {
      if (!last) return;
      last = null;
      // a dot or a tiny line is not a signature
      onChange(length.current > 150 ? c.toDataURL("image/png") : "");
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    return () => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
    };
  }, [reset, onChange]);
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-ink-line bg-white">
        <canvas ref={ref} data-signature className="block aspect-[3/1] w-full cursor-crosshair touch-none" aria-label={t(l("Signature box", "مربع التوقيع"))} role="img" />
        {empty && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-slate-500">{t(l("Sign here with your finger or mouse", "وقّع هون بإصبعك أو بالماوس"))}</span>}
      </div>
      <button
        type="button"
        className="mt-1 min-h-[44px] text-sm font-semibold text-aq-light"
        onClick={() => {
          reset();
          onChange("");
        }}
      >
        {t(l("Clear and sign again", "امسح ووقّع من جديد"))}
      </button>
    </div>
  );
}

function Sign({ v, api, onDone, reload }: { v: View; api: string; onDone: (v: View) => void; reload: () => void }) {
  const { t, lang } = useI18n();
  const a = v.agreement!;
  const [f, setF] = useState({ name: v.name, code: "", agree: false });
  const [signature, setSignature] = useState("");
  const [face, setFace] = useState<Awaited<ReturnType<typeof confirmWithDevice>> | null>(null);
  const [canFace, setCanFace] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [state, setState] = useState("");
  useEffect(() => void passkeyAvailable().then(setCanFace), []);
  // a new text needs a new device confirmation and a new "I read it"
  useEffect(() => {
    setFace(null);
    setF((x) => ({ ...x, agree: false }));
  }, [a.hash]);

  const post = async (path: string, body: object = {}) => {
    const r = await fetch(`${api}/${path}?lang=${lang}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => null);
    if (!r?.ok) throw new Error(j?.error || "error");
    return j;
  };
  const run = (fn: () => Promise<void>) => async () => {
    setState("busy");
    try {
      await fn();
      setState("");
    } catch (e) {
      const m = (e as Error).message;
      setState(m in SIGN_ERR ? m : "error");
      if (m === "changed") reload();
      if (m === "passkey") setFace(null);
    }
  };
  const getCode = run(async () => {
    await post("code");
    setCodeSent(true);
  });
  const doFace = run(async () => {
    const { challenge } = await post("passkey");
    try {
      setFace(await confirmWithDevice(challenge, v.name));
    } catch {
      throw new Error("passkey");
    }
    play("success");
  });
  const sign = run(async () => {
    const next = await post("sign", { name: f.name, agree: f.agree, hash: a.hash, signature, code: f.code, passkey: face });
    // the device confirmation works once; whatever happens next needs a fresh one
    play("success");
    onDone(next);
  });
  const ready = f.agree && f.name.trim() && signature && (!v.needsCode || f.code.length === 6);
  return (
    <section className="card p-5 sm:p-7">
      <h2 className="text-2xl font-bold">
        {t(l("Our offer:", "عرضنا:"))} <span className="text-aq-light">{v.share}%</span> {t(l("of every sale is yours", "من كل بيعة إلك"))}
      </h2>
      {v.price && (
        <p className="mt-1 text-sm text-mute">
          {t(l("Price on the site:", "السعر عالموقع:"))} <bdi>{v.price}</bdi>
        </p>
      )}
      <div tabIndex={0} role="region" aria-label={a.title} className="mt-5 max-h-[420px] overflow-y-auto rounded-xl border border-ink-line bg-ink p-4 text-sm leading-relaxed sm:p-6">
        <h3 className="mb-4 text-lg font-bold">{a.title}</h3>
        {a.sections.map(([heading, paragraphs], i) => (
          <div key={i} className="mb-4">
            <h4 className="mb-1 font-bold">{heading}</h4>
            {paragraphs.map((p, j) => (
              <p key={j} className="mb-1.5 text-[#c4d4ea]">{p}</p>
            ))}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-mute">{t(l("Want to change something? Write to us in the conversation before you sign.", "بدك تغيّر شي؟ اكتبلنا بالمحادثة قبل ما توقّع."))}</p>
      <div className="mt-6 space-y-5">
        <Field label={t(l("Your full legal name", "اسمك الكامل الرسمي"))}>
          <input className="input" value={f.name} maxLength={120} autoComplete="name" onChange={(e) => setF({ ...f, name: e.target.value })} />
        </Field>
        <div>
          <p className="mb-1.5 text-sm font-medium text-[#c4d4ea]">{t(l("Your signature", "توقيعك"))}</p>
          <Pad onChange={setSignature} />
        </div>
        {v.needsCode && (
          <div>
            <p className="mb-1.5 text-sm font-medium text-[#c4d4ea]">
              {t(l("Code sent to your email", "رمز التأكيد على إيميلك"))} <bdi dir="ltr" className="text-mute">{v.email}</bdi>
            </p>
            <div className="flex gap-2">
              <input
                className="input num max-w-[11rem] tracking-[0.3em]"
                dir="ltr"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                aria-label={t(l("6-digit code", "رمز من 6 أرقام"))}
                value={f.code}
                onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, "") })}
              />
              <button type="button" className="btn-ghost" disabled={state === "busy"} onClick={getCode}>
                {codeSent ? t(l("Send again", "ابعته مرة تانية")) : t(l("Send me the code", "ابعتلي الرمز"))}
              </button>
            </div>
          </div>
        )}
        {canFace && (
          <div>
            <button type="button" className="btn-ghost w-full sm:w-auto" disabled={state === "busy" || !!face} onClick={doFace}>
              {face ? <Check size={18} className="text-emerald-300" /> : <Fingerprint size={18} />}
              {face ? t(l("Confirmed on this device", "تأكّد على هالجهاز")) : t(l("Confirm with Face ID or fingerprint", "أكّد بـ Face ID أو البصمة"))}
            </button>
            <p className="mt-1.5 text-xs text-mute">{t(l("Optional, and it makes your signature stronger. Your face or fingerprint never leaves your device.", "اختياري، وبيقوّي توقيعك. وجهك أو بصمتك ما بتطلع من جهازك أبداً."))}</p>
          </div>
        )}
        <label className="flex items-start gap-3 text-sm leading-relaxed">
          <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#089bfb]" checked={f.agree} onChange={(e) => setF({ ...f, agree: e.target.checked })} />
          {t(l("I read the agreement, I agree to it, and I want to sign it electronically.", "قريت الاتفاقية، وموافق عليها، وبدي وقّعها إلكترونياً."))}
        </label>
        {state && state !== "busy" && (
          <p role="alert" className="text-sm text-rose-300">{t(SIGN_ERR[state] ?? l("That didn't work. Check your connection and try again.", "ما زبطت. تأكّد من الاتصال وجرّب مرة تانية."))}</p>
        )}
        <button type="button" className="btn-primary h-12 w-full sm:w-auto sm:px-8" disabled={!ready || state === "busy"} onClick={sign}>
          <PenLine size={17} /> {t(l("Sign the agreement", "وقّع الاتفاقية"))}
        </button>
      </div>
    </section>
  );
}

function Sales({ v }: { v: View }) {
  const { t } = useI18n();
  const earned = v.sales.reduce((n, s) => n + s.dev_cents, 0);
  const unpaid = v.sales.reduce((n, s) => n + (s.paid_at ? 0 : s.dev_cents), 0);
  const stats: [L, string][] = [
    [l("Sales", "مبيعات"), String(v.sales.length)],
    [l("You earned", "ربحت"), money(earned)],
    [l("Still to be paid", "لسا ما اندفع"), money(unpaid)],
  ];
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="mb-4 text-lg font-bold">{t(l("Your sales", "مبيعاتك"))}</h2>
      <dl className="mb-3 grid grid-cols-3 gap-3">
        {stats.map(([k, x]) => (
          <div key={k.en}>
            <dt className="text-xs text-mute">{t(k)}</dt>
            <dd dir="ltr" className="num text-lg font-bold rtl:text-right">{x}</dd>
          </div>
        ))}
      </dl>
      <ul>
        {v.sales.map((s) => (
          <li key={s.id} className="flex items-center gap-3 border-t border-ink-line py-2.5 text-sm">
            <span className="num text-mute" dir="ltr">{s.sold_on}</span>
            <span className="min-w-0 flex-1 truncate" dir="auto">{s.note}</span>
            <span className={s.paid_at ? "text-emerald-300" : "text-amber-300"}>{s.paid_at ? t(l("Paid", "مدفوعة")) : t(l("Not yet", "لسا"))}</span>
            <b className="num" dir="ltr">{money(s.dev_cents)}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Talk({ v, api, onSent }: { v: View; api: string; onSent: (v: View) => void }) {
  const { t, lang } = useI18n();
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const count = v.messages.length;
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [count]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBad(false);
    const r = await fetch(`${api}/messages?lang=${lang}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => null);
    if (!r?.ok) return setBad(true);
    onSent(await r.json());
    setText("");
  };
  return (
    <section className="card p-5 sm:p-6 lg:sticky lg:top-24">
      <h2 className="mb-3 text-lg font-bold">{t(l("Talk to our team", "احكي مع فريقنا"))}</h2>
      <ul ref={list} className="max-h-96 space-y-2.5 overflow-y-auto" aria-live="polite">
        {!count && <li className="text-sm text-mute">{t(l("Write anything about your bot or your share. We answer here.", "اكتب أي شي عن البوت أو عن حصتك. منردّ عليك هون."))}</li>}
        {v.messages.map((m) =>
          m.who === "system" ? (
            <li key={m.id} className="py-1 text-center text-xs text-mute">
              {m.body.startsWith("offer:") ? t(l(`We sent you an offer: ${m.body.slice(6)}%`, `بعتنالك عرض: ${m.body.slice(6)}%`)) : t(SYSTEM[m.body] ?? l(m.body, m.body))}
            </li>
          ) : (
            <li key={m.id} className={`flex ${m.who === "dev" ? "justify-start" : "justify-end"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${m.who === "dev" ? "bg-aq/20" : "bg-ink-3"}`}>
                <p className="whitespace-pre-wrap break-words" dir="auto">{m.body}</p>
                <p className="mt-1 text-xs text-mute">
                  {m.who === "dev" ? t(l("You", "إنت")) : "AlgoQuant"} · {fmtWhen(m.created_at, lang)}
                </p>
              </div>
            </li>
          ),
        )}
      </ul>
      <form onSubmit={send} className="mt-3 flex items-end gap-2">
        <textarea className="input min-h-[48px] flex-1" rows={2} maxLength={3000} aria-label={t(l("Your message", "رسالتك"))} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn-primary w-12 shrink-0 px-0" aria-label={t(l("Send", "إرسال"))}>
          <Send size={17} className="rtl:-scale-x-100" />
        </button>
      </form>
      {bad && <p role="alert" className="mt-2 text-sm text-rose-300">{t(l("It didn't send. Try again.", "ما انبعتت. جرّب مرة تانية."))}</p>}
    </section>
  );
}

export default function PortalPage() {
  const { t, lang } = useI18n();
  const { token } = useParams();
  const fresh = (useLocation().state as { fresh?: boolean } | null)?.fresh;
  const api = `/api/submissions/${token}`;
  const { data: v, failed, setData, reload } = useApi<View>(`${api}?lang=${lang}`, 30_000);
  const [copied, setCopied] = useState(false);
  if (!v)
    return (
      <div className="wrap pt-32">
        {failed ? (
          <Empty title={l("We couldn't open this page", "ما قدرنا نفتح هالصفحة")} text={l("Check that you copied the whole link, or contact us.", "تأكّد إنك نسخت الرابط كامل، أو تواصل معنا.")}>
            <Link to="/submit" className="btn-primary">{t(l("Suggest or sell a bot", "اقترح أو بيع بوت"))}</Link>
          </Empty>
        ) : (
          <Loading />
        )}
      </div>
    );

  const step = STEPS.findIndex((s) => s.id === v.status);
  const x = v.tests;
  const tested = x.profit != null || x.win != null || x.dd != null || x.note;
  return (
    <div className="wrap pt-28">
      {fresh && (
        <div role="status" className="mb-8 rounded-[14px] border border-emerald-400/40 bg-emerald-500/10 p-5">
          <h2 className="font-bold">{t(l("We received your bot. This is your private page.", "وصلنا البوت. وهي صفحتك الخاصة."))}</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#c4d4ea]">
            {t(l("Save the link: it's the only way back here. Don't share it, whoever has it can act for you.", "احفظ الرابط: هو الطريقة الوحيدة لترجع لهون. لا تشاركه، اللي معه الرابط بيقدر يتصرّف عنك."))}
          </p>
          <button type="button" className="btn-ghost mt-3 h-10 px-3 text-xs" onClick={() => void navigator.clipboard.writeText(window.location.href).then(() => setCopied(true))}>
            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? t(l("Copied", "انتسخ")) : t(l("Copy the link", "انسخ الرابط"))}
          </button>
        </div>
      )}
      <h1 className="h-section">
        <bdi>{v.title}</bdi>
      </h1>
      <p className="mt-2 text-sm text-mute">{[v.platform === "MQL4" ? "MetaTrader 4" : "MetaTrader 5", v.market, fmtWhen(v.createdAt, lang)].filter(Boolean).join(" · ")}</p>
      {v.status === "rejected" ? (
        <p className="mt-6 rounded-[14px] border border-ink-line bg-ink-2 p-5">{t(SYSTEM.rejected)}</p>
      ) : (
        <ol className="mt-8 grid grid-cols-3 gap-x-2 gap-y-4 sm:grid-cols-6">
          {STEPS.map((s, i) => (
            <li
              key={s.id}
              aria-current={i === step ? "step" : undefined}
              className={`border-t-2 pt-2.5 text-sm ${i < step ? "border-emerald-400/70 text-[#c4d4ea]" : i === step ? "border-aq font-bold text-white" : "border-ink-line text-mute"}`}
            >
              {t(s.t)}
            </li>
          ))}
        </ol>
      )}
      <div className="mt-8 grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-4">
          {v.agreement && <Sign v={v} api={api} reload={() => void reload()} onDone={setData} />}
          {v.signed && (
            <section className="card p-5 sm:p-6">
              <h2 className="flex items-center gap-2 text-lg font-bold">
                <Check size={20} className="shrink-0 text-emerald-300" />
                {v.signed.teamAt ? t(l("The agreement is signed by both sides", "الاتفاقية موقّعة من الطرفين")) : t(l("You signed. Waiting for AlgoQuant's signature", "وقّعت إنت. ناطرين توقيع AlgoQuant"))}
              </h2>
              <p className="mt-2 text-sm text-mute">
                {v.signed.name} · {fmtWhen(v.signed.at, lang)} · {v.share}%
              </p>
              <a href={`${api}/agreement`} target="_blank" rel="noreferrer" className="btn-ghost mt-4">
                <FileText size={16} /> {t(l("Open or print the agreement", "افتح أو اطبع الاتفاقية"))}
              </a>
            </section>
          )}
          {tested && (
            <section className="card p-5 sm:p-6">
              <h2 className="mb-4 text-lg font-bold">
                {t(l("Our test", "اختبارنا"))} {x.period && <span className="text-sm font-normal text-mute">· {x.period}</span>}
              </h2>
              <dl className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <dt className="text-xs text-mute">{t(l("Profit", "الربح"))}</dt>
                  <dd dir="ltr" className={`num text-lg font-bold ${tone(x.profit ?? 0)}`}>{x.profit == null ? "–" : pct(x.profit, 1)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-mute">{t(l("Win rate", "نسبة الربح"))}</dt>
                  <dd className="num text-lg font-bold">{x.win == null ? "–" : `${x.win}%`}</dd>
                </div>
                <div>
                  <dt className="text-xs text-mute">{t(l("Max drawdown", "أقصى تراجع"))}</dt>
                  <dd className="num text-lg font-bold">{x.dd == null ? "–" : `${x.dd}%`}</dd>
                </div>
              </dl>
              {x.note && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-[#c4d4ea]" dir="auto">{x.note}</p>}
            </section>
          )}
          {(v.status === "live" || v.sales.length > 0) && <Sales v={v} />}
          {!v.agreement && !v.signed && !tested && v.status !== "rejected" && (
            <section className="card p-5 sm:p-6">
              <h2 className="text-lg font-bold">{t(l("What happens now?", "شو بيصير هلق؟"))}</h2>
              <p className="mt-2 text-sm leading-relaxed text-mute">{t(l("We review the bot and test it on its market. The results and our offer will show here, ready to read and sign.", "منراجع البوت ومنختبره على سوقه. النتائج وعرضنا بيطلعوا هون، جاهزين للقراءة والتوقيع."))}</p>
            </section>
          )}
        </div>
        <Talk v={v} api={api} onSent={setData} />
      </div>
    </div>
  );
}
