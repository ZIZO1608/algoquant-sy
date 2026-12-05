import { Database, Download, ExternalLink, Save } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Field, Panel, Skeleton, useAction, useToast } from "./kit";
import { api, send, type Json } from "./lib";

export function Settings() {
  const [s, setS] = useState<Json | null>(null);
  const [saved, setSaved] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const toast = useToast();
  useEffect(() => {
    run(() =>
      api<Json>("/settings").then((v) => {
        setS(v);
        setSaved(v);
      }),
    );
  }, [run]);
  if (!s) return <Skeleton className="h-96 max-w-3xl" />;

  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  const set = (k: string) => (e: { target: { value: string } }) => setS({ ...s, [k]: e.target.value });
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api("/settings", send("PUT", s));
      setSaved(s);
    }, "Settings saved");
  };
  const backup = async () => {
    const res = await fetch("/api/admin/backup", { credentials: "same-origin" });
    if (!res.ok) return toast("Backup failed", "error");
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: `algoquant-backup-${new Date().toISOString().slice(0, 10)}.db` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Backup downloaded");
  };

  return (
    <div className="grid max-w-5xl gap-5 xl:grid-cols-[1fr_320px]">
      <form onSubmit={save} className="space-y-5">
        <Panel title="Orbex">
          <Field label="Referral link" hint="Every “Open Orbex account” button on the trading site uses this link. Clicks are counted in Overview.">
            <div className="flex gap-2">
              <input className="input" dir="ltr" value={s.orbex_referral_url} onChange={set("orbex_referral_url")} placeholder="https://…" type="url" />
              {s.orbex_referral_url && (
                <a href={s.orbex_referral_url} target="_blank" rel="noreferrer" className="btn-ghost shrink-0 px-3" aria-label="Open link">
                  <ExternalLink size={16} />
                </a>
              )}
            </div>
          </Field>
          <div className="mt-5">
            <Field label="Free practice trades" hint="How many demo trades before the Orbex button appears.">
              <input className="input max-w-[140px]" type="number" min={1} max={50} value={s.practice_trades} onChange={set("practice_trades")} />
            </Field>
          </div>
        </Panel>

        <Panel title="Contact details">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="WhatsApp number" hint="With country code, e.g. +963 9xx xxx xxx">
              <input className="input" dir="ltr" value={s.whatsapp} onChange={set("whatsapp")} />
            </Field>
            <Field label="Email">
              <input className="input" dir="ltr" value={s.email} onChange={set("email")} type="email" />
            </Field>
            <Field label="Instagram">
              <input className="input" dir="ltr" value={s.instagram} onChange={set("instagram")} placeholder="@algoquant" />
            </Field>
          </div>
        </Panel>

        <Panel title="Algo AI guide">
          <Field label="Model (OpenRouter)" hint="Leave empty to use OPENROUTER_MODEL from the server. Examples: openai/gpt-4o-mini, google/gemini-2.0-flash-001">
            <input className="input" dir="ltr" value={s.openrouter_model} onChange={set("openrouter_model")} />
          </Field>
        </Panel>

        <div className="sticky bottom-4 z-20 flex items-center gap-3 rounded-2xl border border-ink-line bg-ink-2/95 p-3 backdrop-blur">
          <p className="flex-1 ps-2 text-sm text-mute">{dirty ? "You have unsaved changes" : "All changes saved"}</p>
          <button className="btn-primary px-5 py-2.5" disabled={!dirty || busy}>
            <Save size={16} /> Save settings
          </button>
        </div>
      </form>

      <div className="space-y-5">
        <Panel title="Data & backup">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-aq/10 text-aq-light">
              <Database size={18} />
            </span>
            <p className="text-sm text-[#c9d7ea]">Download a full copy of the database: leads, chats, bots, prices, stats and settings. Keep one before big changes.</p>
          </div>
          <button type="button" onClick={backup} className="btn-ghost mt-4 w-full py-2.5 text-xs">
            <Download size={15} /> Download backup
          </button>
        </Panel>
        <Panel title="Sites">
          <ul className="space-y-2 text-sm">
            {[
              ["AI site", "ai"],
              ["Trading site", "trading"],
            ].map(([label, sub]) => {
              const host = window.location.hostname.replace(/^(ai|trading|www)\./, "");
              const local = /^(localhost|127\.)/.test(host);
              const href = local ? `/?site=${sub}` : `https://${sub}.${host}`;
              return (
                <li key={sub}>
                  <a href={href} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl border border-ink-line px-3 py-2.5 hover:border-aq/50">
                    {label} <ExternalLink size={14} className="text-mute" />
                  </a>
                </li>
              );
            })}
          </ul>
        </Panel>
      </div>
    </div>
  );
}
