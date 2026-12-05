import { Bot, Download, ImageOff, Pencil, Plus, Save, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Empty, Field, Modal, Skeleton, Toggle, useAction } from "./kit";
import { api, send, type Json } from "./lib";

const emptyBot = { name: "", platform: "MQL5", market: "", desc_en: "", desc_ar: "", file_url: "", image_url: "", visible: true, sort: 0 };

export function Bots() {
  const [bots, setBots] = useState<Json[] | null>(null);
  const [edit, setEdit] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const load = useCallback(() => run(() => api<Json[]>("/bots").then(setBots)), [run]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    const ok = await run(async () => {
      if (edit.id) await api(`/bots/${edit.id}`, send("PUT", edit));
      else await api("/bots", send("POST", edit));
      return true;
    }, "Bot saved");
    if (ok) {
      setEdit(null);
      load();
    }
  };
  const del = (b: Json) => {
    if (!confirm(`Delete “${b.name}”? This cannot be undone.`)) return;
    run(() => api(`/bots/${b.id}`, send("DELETE")), "Bot deleted").then(load);
  };
  const toggle = (b: Json) => {
    setBots((bs) => bs?.map((x) => (x.id === b.id ? { ...x, visible: b.visible ? 0 : 1 } : x)) ?? null);
    run(() => api(`/bots/${b.id}`, send("PUT", { ...b, visible: !b.visible })), b.visible ? "Hidden from the site" : "Now showing on the site");
  };
  const set = (k: string) => (e: { target: { value: string } }) => setEdit({ ...edit, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-mute">
          {bots ? `${bots.filter((b) => b.visible).length} showing · ${bots.filter((b) => !b.visible).length} hidden` : "Loading…"}
        </p>
        <button className="btn-primary px-4 py-2.5" onClick={() => setEdit({ ...emptyBot, sort: (bots?.length ?? 0) + 1 })}>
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
                <span className="absolute start-3 top-3 rounded-md bg-ink/80 px-2 py-0.5 text-[11px] font-bold text-aq-light backdrop-blur">{b.platform}</span>
                {!b.visible && <span className="absolute end-3 top-3 rounded-md bg-ink/80 px-2 py-0.5 text-[11px] font-bold text-amber-300 backdrop-blur">Hidden</span>}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="font-bold">{b.name}</p>
                <p className="text-xs text-mute">{b.market || "Any market"} · order {b.sort}</p>
                <p className="mt-2 line-clamp-2 text-sm text-[#c9d7ea]">{b.desc_en || b.desc_ar || "No description yet."}</p>
                <div className="mt-auto flex items-center gap-1 pt-4">
                  <label className="me-auto inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-mute">
                    <input type="checkbox" checked={!!b.visible} onChange={() => toggle(b)} className="h-4 w-4 accent-[#089bfb]" /> Show on site
                  </label>
                  {b.file_url && (
                    <a href={b.file_url} target="_blank" rel="noreferrer" className="grid h-9 w-9 place-items-center rounded-lg text-mute hover:bg-white/5 hover:text-white" aria-label="Download file">
                      <Download size={16} />
                    </a>
                  )}
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-aq-light hover:bg-aq/10" onClick={() => setEdit({ ...b, visible: !!b.visible })} aria-label="Edit">
                    <Pencil size={16} />
                  </button>
                  <button className="grid h-9 w-9 place-items-center rounded-lg text-mute hover:bg-rose-500/10 hover:text-rose-300" onClick={() => del(b)} aria-label="Delete">
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.name}` : "Add bot"} wide>
        {edit && (
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Name">
                <input className="input" required value={edit.name} onChange={set("name")} />
              </Field>
              <Field label="Platform">
                <select className="input" value={edit.platform} onChange={set("platform")}>
                  <option value="MQL4">MQL4 (MetaTrader 4)</option>
                  <option value="MQL5">MQL5 (MetaTrader 5)</option>
                </select>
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
              <Field label="Download link" hint=".ex4 / .ex5 file or a page. Empty hides the download button.">
                <input className="input" dir="ltr" value={edit.file_url} onChange={set("file_url")} placeholder="https://…" />
              </Field>
              <Field label="Image link" hint="Backtest screenshot shown on the card.">
                <input className="input" dir="ltr" value={edit.image_url} onChange={set("image_url")} placeholder="https://…" />
              </Field>
            </div>
            {edit.image_url && <img src={edit.image_url} alt="Preview" className="max-h-48 rounded-xl border border-ink-line object-contain" />}
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_140px]">
              <Toggle checked={!!edit.visible} onChange={(v) => setEdit({ ...edit, visible: v })} label="Show on website" hint="Hidden bots stay saved here." />
              <Field label="Order">
                <input className="input py-2" type="number" value={edit.sort} onChange={set("sort")} />
              </Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-ink-line pt-4">
              <button type="button" className="btn-ghost px-4 py-2.5" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <button className="btn-primary px-4 py-2.5" disabled={busy}>
                <Save size={16} /> Save bot
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
