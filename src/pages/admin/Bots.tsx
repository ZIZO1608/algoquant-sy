import { Bot, Download, FileCode2, ImageOff, Lock, Pencil, Plus, Save, Trash2, TrendingUp, Users } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { BotFiles } from "./BotFiles";
import { Empty, Field, Modal, Skeleton, Toggle, useAction } from "./kit";
import { api, send, type Json } from "./lib";
import { PushPrompt, type PushDraft } from "./push";

const emptyBot = {
  name: "", platform: "MQL5", market: "", desc_en: "", desc_ar: "", file_url: "", image_url: "", visible: true, sort: 0,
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
    const res = await run(() => (edit.id ? api<Json>(`/bots/${edit.id}`, send("PUT", edit)) : api<Json>("/bots", send("POST", edit))), "Bot saved");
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
    if (!confirm(`Delete “${b.name}”? This cannot be undone.`)) return;
    run(() => api(`/bots/${b.id}`, send("DELETE")), "Bot deleted").then(load);
  };
  const toggle = (b: Json) => {
    setBots((bs) => bs?.map((x) => (x.id === b.id ? { ...x, visible: b.visible ? 0 : 1 } : x)) ?? null);
    run(() => api<Json>(`/bots/${b.id}`, send("PUT", { ...toForm(b), visible: !b.visible })), b.visible ? "Hidden from the site" : "Now showing on the site").then(
      (res) => res?.push && setPrompt(res.push),
    );
  };
  const set = (k: string) => (e: { target: { value: string } }) => setEdit({ ...edit, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-mute">
          {bots ? `${bots.filter((b) => b.visible).length} showing · ${bots.filter((b) => !b.visible).length} hidden` : "Loading…"}
        </p>
        <button data-tour="bots-add" className="btn-primary px-4 py-2.5" onClick={() => setEdit({ ...emptyBot, sort: (bots?.length ?? 0) + 1 })}>
          <Plus size={16} /> Add bot
        </button>
      </div>

      {!bots ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-64" />
          ))}
        </div>
      ) : bots.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-line">
          <Empty icon={Bot} title="No bots yet" text="The Bot Vault shows “coming soon” until you add one.">
            <button className="btn-primary px-4 py-2.5" onClick={() => setEdit({ ...emptyBot })}>
              <Plus size={16} /> Add your first bot
            </button>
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
                {!b.visible && <span className="absolute end-3 top-3 rounded-md bg-ink/80 px-2 py-0.5 text-[12px] sm:text-[11px] font-bold text-amber-300 backdrop-blur">Hidden</span>}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="font-bold">{b.name}</p>
                <p className="text-xs text-mute">{b.market || "Any market"} · order {b.sort}</p>
                <p className="mt-2 line-clamp-2 text-sm text-[#c9d7ea]">{b.desc_en || b.desc_ar || "No description yet."}</p>
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-mute">
                  <span className={`inline-flex items-center gap-1 ${b.files ? "" : "text-amber-300"}`}><FileCode2 size={13} /> {b.files ? `${b.files} file${b.files === 1 ? "" : "s"}` : "No files yet"}</span>
                  <span className="inline-flex items-center gap-1"><Users size={13} /> {b.customers} customer{b.customers === 1 ? "" : "s"}</span>
                  {!!b.locked && <span className={`inline-flex items-center gap-1 ${b.lock_seen_at ? "text-emerald-300" : "text-amber-300"}`}><Lock size={13} /> {b.lock_seen_at ? "Locked" : "Lock not seen working yet"}</span>}
                </p>
                {b.profit_pct != null && (
                  <p className="mt-2 inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-mute">
                    <TrendingUp size={13} className={b.profit_pct >= 0 ? "text-emerald-300" : "text-rose-300"} />
                    <b className={b.profit_pct >= 0 ? "text-emerald-300" : "text-rose-300"}>{signed(b.profit_pct)}</b>
                    {b.results_period && <span>· {b.results_period}</span>}
                    {b.win_rate != null && <span>· win {b.win_rate}%</span>}
                  </p>
                )}
                <div className="mt-auto flex items-center gap-1 pt-4">
                  <label className="me-auto inline-flex min-h-10 cursor-pointer sm:min-h-0 items-center gap-2 text-xs font-semibold text-mute">
                    <input type="checkbox" checked={!!b.visible} onChange={() => toggle(b)} className="h-4 w-4 accent-[#089bfb]" /> Show on site
                  </label>
                  {b.file_url && (
                    <a href={b.file_url} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 hover:bg-white/5 hover:text-white" aria-label="Download file">
                      <Download size={16} />
                    </a>
                  )}
                  <button className="grid h-10 w-10 place-items-center rounded-lg text-aq-light sm:h-9 sm:w-9 hover:bg-aq/10" onClick={() => setEdit(toForm(b))} aria-label="Edit">
                    <Pencil size={16} />
                  </button>
                  <button className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 hover:bg-rose-500/10 hover:text-rose-300" onClick={() => del(b)} aria-label="Delete">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={!!edit} onClose={close} title={edit?.id ? `Edit ${edit.name}` : "Add bot"} wide>
        {edit && (
          <div className="space-y-4">
          {edit.id && <BotFiles key={edit.id} bot={edit} onChange={load} />}
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Name">
                <input className="input" required value={edit.name} onChange={set("name")} />
              </Field>
              <Field label="Platform">
                <Select value={edit.platform} onChange={(value) => set("platform")({ target: { value } })} options={[{ value: "MQL4", label: "MQL4 (MetaTrader 4)" }, { value: "MQL5", label: "MQL5 (MetaTrader 5)" }]} />
              </Field>
              <Field label="Market" hint="e.g. XAUUSD, EURUSD">
                <input className="input" dir="ltr" value={edit.market} onChange={set("market")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Description (English)">
                <textarea className="input" rows={4} value={edit.desc_en} onChange={set("desc_en")} />
              </Field>
              <Field label="الوصف (عربي)">
                <textarea className="input" rows={4} dir="rtl" value={edit.desc_ar} onChange={set("desc_ar")} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Price" hint="Empty or “Free”: anyone with an account gets it. With a price, the card shows an Order button and you give the bot under Customers.">
                <input className="input" maxLength={60} value={edit.price ?? ""} onChange={set("price")} placeholder="$99" />
              </Field>
              <Field label="Developer" hint="Shown as “By …”. Empty for your own bots.">
                <input className="input" maxLength={120} value={edit.developer ?? ""} onChange={set("developer")} />
              </Field>
              <Field label="Download link (optional)" hint="Only for a bot kept somewhere else. Uploaded files are used first, and they need an account.">
                <input className="input" dir="ltr" value={edit.file_url} onChange={set("file_url")} placeholder="https://…" />
              </Field>
              <Field label="Image link" hint="Backtest screenshot shown on the card.">
                <input className="input" dir="ltr" value={edit.image_url} onChange={set("image_url")} placeholder="https://…" />
              </Field>
            </div>
            {edit.image_url && <img src={edit.image_url} alt="Preview" className="max-h-48 rounded-xl border border-ink-line object-contain" />}
            <fieldset className="rounded-2xl border border-ink-line p-4">
              <legend className="px-1 text-xs font-bold uppercase tracking-wider text-mute">Results (optional)</legend>
              <div className="grid gap-4 sm:grid-cols-4">
                <Field label="Profit %">
                  <input className="input py-2" type="number" step="0.01" dir="ltr" value={edit.profit_pct} onChange={set("profit_pct")} placeholder="12.4" />
                </Field>
                <Field label="Win rate %">
                  <input className="input py-2" type="number" step="0.01" min="0" max="100" dir="ltr" value={edit.win_rate} onChange={set("win_rate")} placeholder="68" />
                </Field>
                <Field label="Max drawdown %">
                  <input className="input py-2" type="number" step="0.01" min="0" dir="ltr" value={edit.max_dd} onChange={set("max_dd")} placeholder="6.1" />
                </Field>
                <Field label="Period">
                  <input className="input py-2" dir="ltr" maxLength={40} value={edit.results_period} onChange={set("results_period")} placeholder="Nov 2026" />
                </Field>
              </div>
              <p className="mt-2 text-xs text-mute">Shown on the bot card. When you change them, you'll be asked whether to notify visitors who follow bot results.</p>
            </fieldset>
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_140px]">
              <Toggle checked={!!edit.visible} onChange={(v) => setEdit({ ...edit, visible: v })} label="Show on website" hint="Hidden bots stay saved here." />
              <Field label="Order">
                <input className="input py-2" type="number" value={edit.sort} onChange={set("sort")} />
              </Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-ink-line pt-4">
              <button type="button" className="btn-ghost px-4 py-2.5" onClick={close}>
                {edit.id ? "Close" : "Cancel"}
              </button>
              <button className="btn-primary px-4 py-2.5" disabled={busy}>
                <Save size={16} /> {edit.id ? "Save bot" : "Save and add its files"}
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
