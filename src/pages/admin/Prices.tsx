import { RotateCcw, Save } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Panel, Skeleton, useAction } from "./kit";
import { api, send, type Json } from "./lib";
import { PushPrompt, type PushDraft } from "./push";
import { tr, trx } from "./tr";

const GROUPS: { title: string; keys: [string, string][] }[] = [
  {
    title: tr("AI Agents"),
    keys: [
      ["agent_dine", "Dine Agent"],
      ["agent_stay", "Stay Agent"],
      ["agent_route", "Route Agent"],
      ["agent_care", "Care Agent"],
      ["agent_retail", "Retail Agent"],
      ["agent_persona", "Persona Agent"],
    ],
  },
  {
    title: tr("Core Systems"),
    keys: [
      ["core_crm", "Core CRM"],
      ["core_erp", "Core ERP"],
      ["core_pos", "Core POS"],
    ],
  },
  {
    title: tr("Websites"),
    keys: [
      ["launch_landing", "Landing Page"],
      ["launch_company", "Company Website"],
      ["launch_store", "E-commerce Store"],
      ["launch_menu", "Digital Menu"],
    ],
  },
  {
    title: tr("Automations"),
    keys: [
      ["reach_comment_dm", "Comment-to-DM"],
      ["reach_auto_replies", "Auto Replies"],
      ["reach_lead_capture", "Lead Capture"],
      ["reach_followups", "Follow-up Flows"],
      ["social_agent", "Social Agent"],
    ],
  },
];

export function Prices() {
  const [saved, setSaved] = useState<Record<string, Json> | null>(null);
  const [rows, setRows] = useState<Record<string, Json>>({});
  const [prompt, setPrompt] = useState<PushDraft | null>(null);
  const { run, busy } = useAction();
  useEffect(() => {
    run(() =>
      api<Json[]>("/prices").then((list) => {
        const m = Object.fromEntries(list.map((r) => [r.key, r]));
        setSaved(m);
        setRows(m);
      }),
    );
  }, [run]);

  const dirty = useMemo(() => !!saved && Object.keys(rows).some((k) => rows[k].value_en !== saved[k]?.value_en || rows[k].value_ar !== saved[k]?.value_ar), [rows, saved]);
  const set = (key: string, field: "value_en" | "value_ar", v: string) => setRows((r) => ({ ...r, [key]: { ...(r[key] ?? { key, value_en: "", value_ar: "" }), [field]: v } }));
  const save = () =>
    run(async () => {
      const res = await api<Json>("/prices", send("PUT", Object.values(rows)));
      setSaved(rows);
      if (res.push) setPrompt(res.push);
    }, tr("Prices saved"));

  if (!saved) return <Skeleton className="h-96" />;
  const filled = Object.values(rows).filter((r) => r.value_en || r.value_ar).length;

  return (
    <div className="space-y-5 pb-20">
      <p className="text-sm text-mute">{trx("Shown as “From …” on each service card. Leave empty to show “Ask for a quote”. {0} of {1} have a price.", <b className="text-white">{filled}</b>, Object.keys(rows).length)}</p>
      {GROUPS.map((g, i) => (
        <Panel key={g.title} title={g.title} pad={false} tour={i === 0 ? "prices-group" : undefined}>
          <div className="divide-y divide-ink-line/60">
            {g.keys.map(([key, label]) => {
              const r = rows[key] ?? { value_en: "", value_ar: "" };
              return (
                <div key={key} className="grid items-center gap-2 px-5 py-3 sm:grid-cols-[180px_1fr_1fr] sm:gap-4">
                  <p className="text-sm font-semibold">
                    {label}
                    {!r.value_en && !r.value_ar && <span className="ms-2 text-[12px] sm:text-[11px] font-normal text-mute">{tr("quote")}</span>}
                  </p>
                  <input className="input py-2" dir="ltr" value={r.value_en} onChange={(e) => set(key, "value_en", e.target.value)} placeholder="$150 / month" aria-label={tr("{0} price in English", label)} />
                  <input className="input py-2" dir="rtl" value={r.value_ar} onChange={(e) => set(key, "value_ar", e.target.value)} placeholder="150$ / شهرياً" aria-label={tr("{0} price in Arabic", label)} />
                </div>
              );
            })}
          </div>
        </Panel>
      ))}

      <div className={`fixed inset-x-0 bottom-0 z-30 border-t border-ink-line bg-ink-2/95 backdrop-blur transition lg:start-[264px] ${dirty ? "translate-y-0" : "translate-y-full"}`}>
        <div className="flex items-center gap-2 px-4 py-3 sm:gap-3 sm:px-8">
          <p className="flex-1 text-xs font-semibold sm:text-sm">{tr("You have unsaved price changes")}</p>
          <button className="btn-ghost whitespace-nowrap px-3 py-2.5 text-xs sm:px-4" onClick={() => setRows(saved)}>
            <RotateCcw size={14} />{" "}{tr("Discard")}</button>
          <button className="btn-primary whitespace-nowrap px-3 py-2.5 text-xs sm:px-4" onClick={save} disabled={busy}>
            <Save size={14} />{" "}{tr("Save prices")}</button>
        </div>
      </div>
      <PushPrompt draft={prompt} onClose={() => setPrompt(null)} />
    </div>
  );
}
