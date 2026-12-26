import { Check, Copy, Download, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Select } from "../../components/Select";
import { PageHero } from "../../components/ui";
import { l, useI18n, type L } from "../../lib/i18n";
import { play } from "../../lib/sound";
import { Dialog, Empty, Field, fmtPx, fmtWhen, Loading, LOAD_FAILED, marketName, Risk, Side, useApi } from "./bits";

type Order = { id: number; opportunityId: number; symbol: string; side: 1 | -1; status: "queued" | "filled" | "rejected" | "expired" | "cancelled"; ticket: string; price: number | null; message: string; createdAt: string };
type View = {
  on: boolean; download: string;
  link: { account: string; riskPct: number; maxOpen: number; demo: boolean | null; server: string; balance: number | null; equity: number | null; currency: string; seenAt: string | null; online: boolean } | null;
  orders: Order[]; key?: string;
};
const STATUS: Record<Order["status"], { t: L; c: string }> = {
  queued: { t: l("Waiting for MetaTrader", "ناطرة MetaTrader"), c: "text-amber-300" },
  filled: { t: l("Opened", "انفتحت"), c: "text-emerald-300" },
  rejected: { t: l("Refused", "انرفضت"), c: "text-rose-300" },
  expired: { t: l("Expired, not sent", "خلص وقتها، ما انبعتت"), c: "text-mute" },
  cancelled: { t: l("Cancelled", "ملغية"), c: "text-mute" },
};
const STEPS: L[] = [
  l("Download the AlgoQuant Connector. In MetaTrader 5 choose File → Open Data Folder, and put it in MQL5 → Experts.", "نزّل AlgoQuant Connector. بـ MetaTrader 5 اختار File ثم Open Data Folder، وحطّه بـ MQL5 ثم Experts."),
  l("In MetaTrader 5 open Tools → Options → Expert Advisors, allow WebRequest, and add this address:", "بـ MetaTrader 5 افتح Tools ثم Options ثم Expert Advisors، واسمح بـ WebRequest، وضيف هالعنوان:"),
  l("Drag the connector onto any chart, paste your key, and turn on Algo Trading. This page shows “Connected” within a minute.", "اسحب البرنامج على أي شارت، والصق المفتاح، وشغّل Algo Trading. خلال دقيقة بيطلع هون «متصل»."),
];

function CopyBox({ value }: { value: string }) {
  const { t } = useI18n();
  const [ok, setOk] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-ink-line bg-ink p-1.5 ps-3" dir="ltr">
      <code className="min-w-0 flex-1 break-all text-start text-sm text-white">{value}</code>
      <button type="button" className="btn-ghost h-10 shrink-0 px-3 text-xs" onClick={() => void navigator.clipboard.writeText(value).then(() => (setOk(true), window.setTimeout(() => setOk(false), 1800)))}>
        {ok ? <Check size={15} /> : <Copy size={15} />} {ok ? t(l("Copied", "انتسخ")) : t(l("Copy", "نسخ"))}
      </button>
    </div>
  );
}

export default function ConnectPage() {
  const { t, lang } = useI18n();
  const { data, failed, setData } = useApi<View>("/api/my/mt5", 10_000);
  const [f, setF] = useState({ account: "", risk: "0.5", max: "3" });
  const [key, setKey] = useState("");
  const [err, setErr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [off, setOff] = useState(false);
  const call = async (method: string, path = "", body?: object) => {
    setBusy(true);
    setErr(false);
    const r = await fetch(`/api/my/mt5${path}`, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined }).catch(() => null);
    setBusy(false);
    const j: View | null = r?.ok ? await r.json() : null;
    if (!j) return setErr(true);
    if (j.key) setKey(j.key);
    setData(j);
    play("save");
  };
  const link = data?.link;
  return (
    <>
      <PageHero title={l("Connect your MetaTrader 5", "اربط MetaTrader 5 تبعك")} lead={l("Accept an opportunity here and it opens on your own account, with the risk you choose. Without giving anyone your password.", "اقبل الفرصة هون وبتنفتح بحسابك، بالمخاطرة اللي بتختارها. وبدون ما تعطي كلمة السر لحدا.")} />
      <section className="wrap">
        {!data ? (
          failed ? <Empty title={LOAD_FAILED} /> : <Loading />
        ) : !data.on ? (
          <Empty title={l("This is coming soon", "هالميزة جايّة قريباً")} text={l("We're still testing it on demo accounts. Meanwhile you can follow the opportunities and save alerts.", "لسا عم نجرّبها على حسابات تجريبية. لحتى تجهز، فيك تتابع الفرص وتحفظ تنبيهات.")}>
            <Link to="/opportunities" className="btn-primary">{t(l("See the opportunities", "شوف الفرص"))}</Link>
          </Empty>
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.3fr_1fr]">
            <div className="space-y-4">
              {link && (
                <div className="card p-5 sm:p-6">
                  <div className="flex items-center gap-2.5" aria-live="polite">
                    <span className={`h-2.5 w-2.5 rounded-full ${link.online ? "animate-pulse bg-emerald-400" : "bg-mute"}`} />
                    <h2 className="flex-1 text-lg font-bold">{link.online ? t(l("Connected", "متصل")) : link.seenAt ? t(l("Offline. Open MetaTrader 5", "مو متصل. افتح MetaTrader 5")) : t(l("Waiting for the connector", "ناطرين برنامج الربط"))}</h2>
                    {link.demo != null && <span className={`chip ${link.demo ? "" : "border-amber-300/40 text-amber-200"}`}>{link.demo ? t(l("Demo account", "حساب تجريبي")) : t(l("Real account", "حساب حقيقي"))}</span>}
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                    {([[l("Account", "الحساب"), link.account], [l("Balance", "الرصيد"), link.balance == null ? "–" : `${fmtPx(link.balance)} ${link.currency}`], [l("Risk per trade", "المخاطرة بالصفقة"), `${link.riskPct}%`], [l("Open trades at most", "أكتر شي صفقات مفتوحة"), String(link.maxOpen)]] as [L, string][]).map(([k, v]) => (
                      <div key={k.en}><dt className="text-xs text-mute">{t(k)}</dt><dd dir="ltr" className="num mt-0.5 font-semibold rtl:text-right">{v}</dd></div>
                    ))}
                  </dl>
                  <button type="button" onClick={() => setOff(true)} className="btn-ghost mt-5 px-4 text-xs">{t(l("Disconnect", "افصل الربط"))}</button>
                </div>
              )}
              {key && (
                <div className="rounded-[14px] border border-aq/50 bg-aq/10 p-5 sm:p-6">
                  <h2 className="mb-1 font-bold">{t(l("Your link key", "مفتاح الربط تبعك"))}</h2>
                  <p className="mb-3 text-sm text-[#c4d4ea]">{t(l("Copy it now: we show it once. Don't give it to anyone.", "انسخه هلق: منعرضه مرة وحدة. لا تعطيه لحدا."))}</p>
                  <CopyBox value={key} />
                </div>
              )}
              {(!link || !link.online) && (
                <form
                  className="card space-y-4 p-5 sm:p-6"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void call("POST", "", { account: f.account, riskPct: Number(f.risk), maxOpen: Number(f.max) });
                  }}
                >
                  <h2 className="text-lg font-bold">{link ? t(l("Make a new key", "اعمل مفتاح جديد")) : t(l("1. Your account", "1. حسابك"))}</h2>
                  <Field label={t(l("MetaTrader 5 account number", "رقم حساب MetaTrader 5"))} hint={t(l("The number you log in with. Only this account can use your key.", "الرقم اللي بتسجّل دخول فيه. بس هالحساب بيقدر يستخدم المفتاح."))}>
                    <input className="input num" dir="ltr" inputMode="numeric" required pattern="\d{4,12}" value={f.account} onChange={(e) => setF({ ...f, account: e.target.value.replace(/\D/g, "") })} />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={t(l("Risk per trade", "المخاطرة بالصفقة"))}>
                      <Select value={f.risk} onChange={(risk) => setF({ ...f, risk })} options={["0.25", "0.5", "1", "2"].map((x) => ({ value: x, label: `${x}%` }))} />
                    </Field>
                    <Field label={t(l("Open trades at most", "أكتر شي صفقات"))}>
                      <Select value={f.max} onChange={(max) => setF({ ...f, max })} options={["1", "2", "3", "5", "10"].map((x) => ({ value: x, label: x }))} />
                    </Field>
                  </div>
                  {err && <p role="alert" className="text-sm text-rose-300">{t(l("That didn't work. Check the account number and try again.", "ما زبطت. تأكّد من رقم الحساب وجرّب مرة تانية."))}</p>}
                  <button className="btn-primary w-full" disabled={busy}>{t(l("Get my key", "أعطيني المفتاح"))}</button>
                </form>
              )}
              {data.orders.length > 0 && (
                <div className="card p-5 sm:p-6">
                  <h2 className="mb-2 text-lg font-bold">{t(l("Orders you accepted", "الأوامر اللي قبلتها"))}</h2>
                  <ul>
                    {data.orders.map((o) => (
                      <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-ink-line py-3 text-sm last:border-0">
                        <MarketIcon id={o.symbol} /><span className="font-semibold">{t(marketName(o.symbol))}</span><Side side={o.side} />
                        <span className={STATUS[o.status].c}>{t(STATUS[o.status].t)}</span>
                        {o.price ? <bdi dir="ltr" className="num text-mute">{fmtPx(o.price)}</bdi> : null}
                        <span className="ms-auto text-xs text-mute">{fmtWhen(o.createdAt, lang)}</span>
                        {o.status === "queued" && <button type="button" onClick={() => void call("POST", `/orders/${o.id}/cancel`)} className="btn-ghost h-9 px-3 text-xs">{t(l("Cancel", "إلغاء"))}</button>}
                        {o.status === "rejected" && o.message && <span className="basis-full text-xs text-mute" dir="auto">{o.message}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <div className="space-y-4">
              <div className="card p-5 sm:p-6">
                <h2 className="mb-4 text-lg font-bold">{t(l("Set it up once", "التركيب مرة وحدة"))}</h2>
                <ol className="space-y-4 text-sm leading-relaxed text-[#c4d4ea]">
                  {STEPS.map((s, i) => (
                    <li key={i} className="flex gap-3">
                      <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full border border-aq/40 text-xs text-aq-light">{i + 1}</span>
                      <div className="min-w-0 flex-1 space-y-2">
                        <p>{t(s)}</p>
                        {i === 0 && (data.download ? <a href={data.download} className="btn-ghost h-10 px-3 text-xs"><Download size={15} /> {t(l("Download the connector", "نزّل برنامج الربط"))}</a> : <p className="text-xs text-amber-200">{t(l("The download isn't here yet. Ask us for it.", "رابط التنزيل لسا ما انضاف. اطلبه منا."))}</p>)}
                        {i === 1 && <CopyBox value={window.location.origin} />}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="card p-5 sm:p-6">
                <h2 className="mb-3 flex items-center gap-2 font-bold"><ShieldCheck size={18} className="text-aq-light" /> {t(l("What it can and can't do", "شو بيقدر وشو ما بيقدر"))}</h2>
                <ul className="list-disc space-y-2 ps-5 text-sm leading-relaxed text-mute">
                  <li>{t(l("It opens only the opportunities you accept, always with a stop and a target.", "بيفتح بس الفرص اللي بتقبلها، ودايماً مع وقف وهدف."))}</li>
                  <li>{t(l("It starts on demo accounts only. Real trading needs you to switch it on inside MetaTrader.", "بيشتغل بالبداية على الحساب التجريبي بس. الحقيقي لازم تسمح فيه إنت من جوا MetaTrader."))}</li>
                  <li>{t(l("It can't withdraw money, and we never see your password.", "ما بيقدر يسحب مصاري، ونحنا ما منشوف كلمة السر أبداً."))}</li>
                  <li>{t(l("MetaTrader 5 has to be open on your computer or VPS.", "لازم MetaTrader 5 يكون مفتوح على جهازك أو على VPS."))}</li>
                </ul>
              </div>
            </div>
          </div>
        )}
        <Risk />
      </section>
      {off && (
        <Dialog title={t(l("Disconnect MetaTrader 5?", "تفصل MetaTrader 5؟"))} onClose={() => setOff(false)}>
          <p className="text-sm leading-relaxed text-[#c4d4ea]">{t(l("The key stops working and the order list here is deleted. Trades already open stay open in MetaTrader.", "المفتاح بيبطّل يشتغل وقائمة الأوامر هون بتنحذف. الصفقات المفتوحة بتضل مفتوحة بـ MetaTrader."))}</p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn flex-1 bg-rose-600 text-white hover:bg-rose-700" onClick={() => void call("DELETE").then(() => (setKey(""), setOff(false)))}>{t(l("Disconnect", "افصل"))}</button>
            <button type="button" className="btn-ghost flex-1" onClick={() => setOff(false)}>{t(l("Keep it", "خلّيه"))}</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
