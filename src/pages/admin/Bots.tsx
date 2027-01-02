import { Bot, Download, FileCode2, ImageOff, Lock, Pencil, Plus, Save, Trash2, TrendingUp, Users } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { BotFiles } from "./BotFiles";
import { Empty, Field, Modal, Skeleton, Toggle, useAction } from "./kit";
import { api, send, type Json } from "./lib";
import { PushPrompt, type PushDraft } from "./push";
import { tr, trx } from "./tr";

const emptyBot = {
  name: "", platform: "MQL5", market: "", style: "both", desc_en: "", desc_ar: "", file_url: "", image_url: "", visible: true, sort: 0,
  profit_pct: "", win_rate: "", max_dd: "", results_period: "", developer: "", price: "",
};
/** Numbers come back as null when empty; the form works with strings. */
const toForm = (b: Json) => ({ ...b, visible: !!b.visible, profit_pct: b.profit_pct ?? "", win_rate: b.win_rate ?? "", max_dd: b.max_dd ?? "", results_period: b.results_period ?? "" });
const signed = (n: number) => `${n > 0 ? "+" : ""}${n}%`;

export function Bots() {
  const [bots, setBots] = useState<Json[] | null>(null);
  const [edit, setEdit] = useState<Json | null>(null);
  const [prompt, setPrompt] = useState<PushDraft | null>(null);
  /** The notification of a bot just added, kept until its window closes. */
  const [later, setLater] = useState<PushDraft | null>(null);
  const { run, busy } = useAction();
  const load = useCallback(() => run(() => api<Json[]>("/bots").then(setBots)), [run]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    const res = await run(() => (edit.id ? api<Json>(`/bots/${edit.id}`, send("PUT", edit)) : api<Json>("/bots", send("POST", edit))), tr("Bot saved"));
    if (!res) return;
    load();
    if (edit.id) {
      setEdit(null);
      if (res.push) setPrompt(res.push);
    } else {
      // a new bot: stay here for its files, and offer the notification once those are done
      setEdit({ ...edit, id: res.id });
      setLater(res.push ?? null);
    }
  };
  const close = useCallback(() => {
    setEdit(null);
    setLater(null);
    if (later) setPrompt(later);
  }, [later]);
  const del = (b: Json) => {
    if (!confirm(tr("Delete “{0}”? This cannot be undone.", b.name))) return;
    run(() => api(`/bots/${b.id}`, send("DELETE")), tr("Bot deleted")).then(load);
  };
  const toggle = (b: Json) => {
    setBots((bs) => bs?.map((x) => (x.id === b.id ? { ...x, visible: b.visible ? 0 : 1 } : x)) ?? null);
    run(() => api<Json>(`/bots/${b.id}`, send("PUT", { ...toForm(b), visible: !b.visible })), b.visible ? tr("Hidden from the site") : tr("Now showing on the site")).then(
      (res) => res?.push && setPrompt(res.push),
    );
  };
  const set = (k: string) => (e: { target: { value: string } }) => setEdit({ ...edit, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-mute">
          {bots ? tr("{0} showing · {1} hidden", bots.filter((b) => b.visible).length, bots.filter((b) => !b.visible).length) : tr("Loading…")}
        </p>
        <button data-tour="bots-add" className="btn-primary px-4 py-2.5" onClick={() => setEdit({ ...emptyBot, sort: (bots?.length ?? 0) + 1 })}>
          <Plus size={16} />{" "}{tr("Add bot")}</button>
      </div>

      {!bots ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : bots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-line">
          <Empty icon={Bot} title={tr("No bots yet")} text={tr("The Bot Vault shows “coming soon” until you add one.")}>
            <button className="btn-primary px-4 py-2.5" onClick={() => setEdit({ ...emptyBot })}>
              <Plus size={16} />{" "}{tr("Add your first bot")}</button>
          </Empty>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {bots.map((b) => (
            <article key={b.id} className={`flex flex-col overflow-hidden rounded-2xl border bg-ink-3/80 transition ${b.visible ? "border-ink-line hover:border-aq/50" : "border-dashed border-ink-line opacity-70"}`}>
              <div className="relative aspect-[16/9] bg-ink">
                {b.image_url ? (
                  <img src={b.image_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                ) : (
                  <div className="grid h-full place-items-center text-mute">
                    <ImageOff size={22} />
                  </div>
                )}
                <span className="absolute start-3 top-3 rounded-md bg-ink/80 px-2 py-0.5 text-[12px] sm:text-[11px] font-bold text-aq-light backdrop-blur">{b.platform}</span>
                {!b.visible && <span className="absolute end-3 top-3 rounded-md bg-ink/80 px-2 py-0.5 text-[12px] sm:text-[11px] font-bold text-amber-300 backdrop-blur">{tr("Hidden")}</span>}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="font-bold">{b.name}</p>
                <p className="text-xs text-mute">{trx("{0} · order {1}", b.market || tr("Any market"), b.sort)}</p>
                <p dir="auto" className="mt-2 line-clamp-2 text-sm text-[#c9d7ea]">{b.desc_en || b.desc_ar || tr("No description yet.")}</p>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-mute">
                  <span className={`inline-flex items-center gap-1 ${b.files ? "" : "text-amber-300"}`}><FileCode2 size={13} /> {b.files ? tr("{0} file{1}", b.files, b.files === 1 ? "" : "s") : tr("No files yet")}</span>
                  <span className="inline-flex items-center gap-1"><Users size={13} /> {trx("{0} customer{1}", b.customers, b.customers === 1 ? "" : "s")}</span>
                  {!!b.locked && <span className={`inline-flex items-center gap-1 ${b.lock_seen_at ? "text-emerald-300" : "text-amber-300"}`}><Lock size={13} /> {b.lock_seen_at ? tr("Locked") : tr("Lock not seen working yet")}</span>}
                </p>
                {b.profit_pct != null && (
                  <p className="mt-2 inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-mute">
                    <TrendingUp size={13} className={b.profit_pct >= 0 ? "text-emerald-300" : "text-rose-300"} />
                    <b dir="ltr" className={b.profit_pct >= 0 ? "text-emerald-300" : "text-rose-300"}>{signed(b.profit_pct)}</b>
                    {b.results_period && <span>· {b.results_period}</span>}
                    {b.win_rate != null && <span>{trx("· win {0}%", b.win_rate)}</span>}
                  </p>
                )}
                <div className="mt-auto flex items-center gap-1 pt-4">
                  <label className="me-auto inline-flex min-h-10 cursor-pointer sm:min-h-0 items-center gap-2 text-xs font-semibold text-mute">
                    <input type="checkbox" checked={!!b.visible} onChange={() => toggle(b)} className="h-4 w-4 accent-aq" />{" "}{tr("Show on site")}</label>
                  {b.file_url && (
                    <a href={b.file_url} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 hover:bg-white/5 hover:text-white" aria-label={tr("Download file")}>
                      <Download size={16} />
                    </a>
                  )}
                  <button className="grid h-10 w-10 place-items-center rounded-lg text-aq-light sm:h-9 sm:w-9 hover:bg-aq/10" onClick={() => setEdit(toForm(b))} aria-label={tr("Edit")}>
                    <Pencil size={16} />
                  </button>
                  <button className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 hover:bg-rose-500/10 hover:text-rose-300" onClick={() => del(b)} aria-label={tr("Delete")}>
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={!!edit} onClose={close} title={edit?.id ? tr("Edit {0}", edit.name) : tr("Add bot")} wide>
        {edit && (
          <div className="space-y-4">
          {edit.id && <BotFiles key={edit.id} bot={edit} onChange={load} />}
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Name")}>
                <input className="input" required value={edit.name} onChange={set("name")} />
              </Field>
              <Field label={tr("Platform")}>
                <Select value={edit.platform} onChange={(value) => set("platform")({ target: { value } })} options={[{ value: "MQL4", label: "MQL4 (MetaTrader 4)" }, { value: "MQL5", label: "MQL5 (MetaTrader 5)" }]} />
              </Field>
              <Field label={tr("Market")} hint={tr("e.g. XAUUSD, EURUSD")}>
                <input className="input" dir="ltr" value={edit.market} onChange={set("market")} />
              </Field>
              <Field label={tr("Trading style")} hint={tr("Visitors only see the bots of the style they picked.")}>
                <Select value={edit.style ?? "both"} onChange={(value) => set("style")({ target: { value } })} options={[{ value: "both", label: tr("All styles") }, { value: "scalp", label: tr("Scalping") }, { value: "day", label: tr("Day trader") }, { value: "swing", label: tr("Long-term trader") }]} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Description (English)")}>
                <textarea dir="ltr" className="input" rows={4} value={edit.desc_en} onChange={set("desc_en")} />
              </Field>
              <Field label="الوصف (عربي)">
                <textarea className="input" rows={4} dir="rtl" value={edit.desc_ar} onChange={set("desc_ar")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Price")} hint={tr("Empty or “Free”: anyone with an account gets it. With a price, the card shows an Order button and you give the bot under Customers.")}>
                <input className="input" maxLength={60} value={edit.price ?? ""} onChange={set("price")} placeholder="$99" />
              </Field>
              <Field label={tr("Developer")} hint={tr("Shown as “By …”. Empty for your own bots.")}>
                <input className="input" maxLength={120} value={edit.developer ?? ""} onChange={set("developer")} />
              </Field>
              <Field label={tr("Download link (optional)")} hint={tr("Only for a bot kept somewhere else. Uploaded files are used first, and they need an account.")}>
                <input className="input" dir="ltr" value={edit.file_url} onChange={set("file_url")} placeholder="https://…" />
              </Field>
              <Field label={tr("Image link")} hint={tr("Backtest screenshot shown on the card.")}>
                <input className="input" dir="ltr" value={edit.image_url} onChange={set("image_url")} placeholder="https://…" />
              </Field>
            </div>
            {edit.image_url && <img src={edit.image_url} alt={tr("Preview")} className="max-h-48 rounded-xl border border-ink-line object-contain" />}
            <fieldset className="rounded-2xl border border-ink-line p-4">
              <legend className="px-1 text-xs font-bold uppercase tracking-wider text-mute">{tr("Results (optional)")}</legend>
              <div className="grid gap-4 sm:grid-cols-4">
                <Field label={tr("Profit %")}>
                  <input className="input py-2" type="number" step="0.01" dir="ltr" value={edit.profit_pct} onChange={set("profit_pct")} placeholder="12.4" />
                </Field>
                <Field label={tr("Win rate %")}>
                  <input className="input py-2" type="number" step="0.01" min="0" max="100" dir="ltr" value={edit.win_rate} onChange={set("win_rate")} placeholder="68" />
                </Field>
                <Field label={tr("Max drawdown %")}>
                  <input className="input py-2" type="number" step="0.01" min="0" dir="ltr" value={edit.max_dd} onChange={set("max_dd")} placeholder="6.1" />
                </Field>
                <Field label={tr("Period")}>
                  <input className="input py-2" dir="ltr" maxLength={40} value={edit.results_period} onChange={set("results_period")} placeholder={tr("Nov 2026")} />
                </Field>
              </div>
              <p className="mt-2 text-xs text-mute">{tr("Shown on the bot card. When you change them, you'll be asked whether to notify visitors who follow bot results.")}</p>
            </fieldset>
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_140px]">
              <Toggle checked={!!edit.visible} onChange={(v) => setEdit({ ...edit, visible: v })} label={tr("Show on website")} hint={tr("Hidden bots stay saved here.")} />
              <Field label={tr("Order")}>
                <input className="input py-2" type="number" value={edit.sort} onChange={set("sort")} />
              </Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-ink-line pt-4">
              <button type="button" className="btn-ghost px-4 py-2.5" onClick={close}>
                {edit.id ? tr("Close") : tr("Cancel")}
              </button>
              <button className="btn-primary px-4 py-2.5" disabled={busy}>
                <Save size={16} /> {edit.id ? tr("Save bot") : tr("Save and add its files")}
              </button>
            </div>
          </form>
          </div>
        )}
      </Modal>
      <PushPrompt draft={prompt} onClose={() => setPrompt(null)} />
    </div>
  );
}
