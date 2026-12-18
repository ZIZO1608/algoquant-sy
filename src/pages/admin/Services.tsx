import { Pencil, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Empty, Field, Modal, Panel, Skeleton, Toggle, useAction } from "./kit";
import { api, send, type Json } from "./lib";
import { PushPrompt, type PushDraft } from "./push";

const CATEGORIES = [
  { id: "agents", label: "AI Agents", page: "/agents" },
  { id: "systems", label: "Core Systems", page: "/systems" },
  { id: "websites", label: "Websites", page: "/websites" },
  { id: "automations", label: "Automations", page: "/automations" },
];
const emptyService = { category: "agents", title_en: "", title_ar: "", tag_en: "", tag_ar: "", desc_en: "", desc_ar: "", price_en: "", price_ar: "", visible: true, sort: 0 };

/** Services added to the AI site from here show after the built-in ones on their page, marked "New". */
export function Services() {
  const [list, setList] = useState<Json[] | null>(null);
  const [edit, setEdit] = useState<Json | null>(null);
  const [prompt, setPrompt] = useState<PushDraft | null>(null);
  const { run, busy } = useAction();
  const load = useCallback(() => run(() => api<Json[]>("/services").then(setList)), [run]);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    const res = await run(() => (edit.id ? api<Json>(`/services/${edit.id}`, send("PUT", edit)) : api<Json>("/services", send("POST", edit))), "Service saved");
    if (res) {
      setEdit(null);
      load();
      if (res.push) setPrompt(res.push);
    }
  };
  const del = (s: Json) => {
    if (!confirm(`Delete “${s.title_en || s.title_ar}”? This cannot be undone.`)) return;
    run(() => api(`/services/${s.id}`, send("DELETE")), "Service deleted").then(load);
  };
  const toggle = (s: Json) => {
    setList((xs) => xs?.map((x) => (x.id === s.id ? { ...x, visible: s.visible ? 0 : 1 } : x)) ?? null);
    run(() => api<Json>(`/services/${s.id}`, send("PUT", { ...s, visible: !s.visible })), s.visible ? "Hidden from the site" : "Now showing on the site").then(
      (res) => res?.push && setPrompt(res.push),
    );
  };
  const set = (k: string) => (e: { target: { value: string } }) => setEdit({ ...edit, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="basis-full text-sm text-mute sm:flex-1 sm:basis-0">Add new services to the AI site. They show on their page after the built-in ones, and you can tell subscribers about them.</p>
        <button data-tour="services-add" className="btn-primary px-4 py-2.5" onClick={() => setEdit({ ...emptyService, sort: (list?.length ?? 0) + 1 })}>
          <Plus size={16} /> Add service
        </button>
      </div>

      {!list ? (
        <Skeleton className="h-48" />
      ) : list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ink-line">
          <Empty icon={Sparkles} title="No added services yet" text="The six agents, CRM/ERP/POS, websites and automations are built in. Add anything new here.">
            <button className="btn-primary px-4 py-2.5" onClick={() => setEdit({ ...emptyService })}>
              <Plus size={16} /> Add your first service
            </button>
          </Empty>
        </div>
      ) : (
        CATEGORIES.filter((c) => list.some((s) => s.category === c.id)).map((c) => (
          <Panel key={c.id} title={`${c.label} · ${c.page}`} pad={false}>
            <ul className="divide-y divide-ink-line/60">
              {list
                .filter((s) => s.category === c.id)
                .map((s) => (
                  <li key={s.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 sm:flex-nowrap ${s.visible ? "" : "opacity-60"}`}>
                    <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                      <p className="font-semibold sm:truncate">
                        {s.title_en || s.title_ar}
                        {s.title_ar && s.title_en && <span className="text-sm font-normal text-mute max-sm:block max-sm:text-left sm:ml-2" dir="rtl">{s.title_ar}</span>}
                      </p>
                      <p className="line-clamp-2 text-xs text-mute sm:block sm:truncate">{[s.price_en && `From ${s.price_en}`, s.desc_en || s.desc_ar].filter(Boolean).join(" · ") || "No description yet."}</p>
                    </div>
                    <label className="me-auto inline-flex min-h-10 cursor-pointer sm:me-0 sm:min-h-0 items-center gap-2 text-xs font-semibold text-mute">
                      <input type="checkbox" checked={!!s.visible} onChange={() => toggle(s)} className="h-4 w-4 accent-[#089bfb]" /> Show
                    </label>
                    <button className="grid h-10 w-10 place-items-center rounded-lg text-aq-light sm:h-9 sm:w-9 hover:bg-aq/10" onClick={() => setEdit({ ...s, visible: !!s.visible })} aria-label="Edit">
                      <Pencil size={16} />
                    </button>
                    <button className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 hover:bg-rose-500/10 hover:text-rose-300" onClick={() => del(s)} aria-label="Delete">
                      <Trash2 size={16} />
                    </button>
                  </li>
                ))}
            </ul>
          </Panel>
        ))
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.title_en || edit.title_ar}` : "Add service"} wide>
        {edit && (
          <form onSubmit={save} className="space-y-4">
            <Field label="Page">
              <select className="input" value={edit.category} onChange={set("category")}>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label} ({c.page})
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Name (English)">
                <input className="input" maxLength={80} value={edit.title_en} onChange={set("title_en")} placeholder="Gym Agent" />
              </Field>
              <Field label="الاسم (عربي)">
                <input className="input" dir="rtl" maxLength={80} value={edit.title_ar} onChange={set("title_ar")} placeholder="Gym Agent" />
              </Field>
              <Field label="Label (English)" hint="Optional, e.g. who it's for">
                <input className="input" maxLength={60} value={edit.tag_en} onChange={set("tag_en")} placeholder="Gyms & studios" />
              </Field>
              <Field label="التصنيف (عربي)">
                <input className="input" dir="rtl" maxLength={60} value={edit.tag_ar} onChange={set("tag_ar")} placeholder="نوادي رياضية" />
              </Field>
              <Field label="Description (English)">
                <textarea className="input" rows={3} maxLength={600} value={edit.desc_en} onChange={set("desc_en")} />
              </Field>
              <Field label="الوصف (عربي)">
                <textarea className="input" rows={3} dir="rtl" maxLength={600} value={edit.desc_ar} onChange={set("desc_ar")} />
              </Field>
              <Field label="Price (English)" hint="Empty shows “Ask for a quote”.">
                <input className="input" dir="ltr" maxLength={80} value={edit.price_en} onChange={set("price_en")} placeholder="$150 / month" />
              </Field>
              <Field label="السعر (عربي)">
                <input className="input" dir="rtl" maxLength={80} value={edit.price_ar} onChange={set("price_ar")} placeholder="150$ / شهرياً" />
              </Field>
            </div>
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_140px]">
              <Toggle checked={!!edit.visible} onChange={(v) => setEdit({ ...edit, visible: v })} label="Show on website" hint="Hidden services stay saved here." />
              <Field label="Order">
                <input className="input py-2" type="number" value={edit.sort} onChange={set("sort")} />
              </Field>
            </div>
            <div className="flex justify-end gap-2 border-t border-ink-line pt-4">
              <button type="button" className="btn-ghost px-4 py-2.5" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <button className="btn-primary px-4 py-2.5" disabled={busy}>
                <Save size={16} /> Save service
              </button>
            </div>
          </form>
        )}
      </Modal>
      <PushPrompt draft={prompt} onClose={() => setPrompt(null)} />
    </div>
  );
}
