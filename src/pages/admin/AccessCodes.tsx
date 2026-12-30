import { Copy, KeyRound, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Panel, useAction, useToast } from "./kit";
import { ago, api, send, num } from "./lib";
import { tr, trx } from "./tr";

type Code = { id: number; hint: string; note: string; created_at: string; used_at: string | null };
type Access = { trial: boolean; days: number; visitors: { n: number; unlocked: number; trying: number }; codes: Code[] };

/** Access codes for the trading site: one code opens the entry, stop and target on one visitor's browser for good. */
export function AccessCodes() {
  const [data, setData] = useState<Access | null>(null);
  const [note, setNote] = useState("");
  const [made, setMade] = useState("");
  const { run, busy } = useAction();
  const toast = useToast();
  const load = useCallback(() => api<Access>("/access").then(setData), []);
  useEffect(() => {
    run(load);
  }, [run, load]);

  const create = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const r = await api<{ code: string }>("/access/codes", send("POST", { note }));
      setMade(r.code);
      setNote("");
      await load();
    });
  };
  const copy = async () => {
    await navigator.clipboard?.writeText(made).catch(() => null);
    toast(tr("Code copied"));
  };
  const remove = (id: number) => {
    if (!confirm(tr("Delete this unused code?"))) return;
    run(async () => {
      await api(`/access/codes/${id}`, send("DELETE"));
      await load();
    }, tr("Code deleted"));
  };

  return (
    <Panel title={tr("Access codes")} tour="settings-access">
      <p className="text-sm text-[#c9d7ea]">{tr("When a client's free days are over, give them a code (for example once they open their Orbex account). It opens the entry, stop and target on their browser for good. Each code works once.")}</p>
      {data && (
        <p className="mt-3 text-xs text-mute">
          {trx("{0} Visitors: {1}, in their free days: {2}, unlocked: {3}.", data.trial ? tr("Trial: {0} days.", data.days) : tr("Trial is off: everyone sees everything."), num(data.visitors.n), num(data.visitors.trying), num(data.visitors.unlocked))}</p>
      )}
      <form onSubmit={create} className="mt-4 flex gap-2">
        <input className="input min-w-0 flex-1 text-sm" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder={tr("Who is it for?")} aria-label={tr("Note")} />
        <button className="btn-primary shrink-0 px-3 py-2 text-xs" disabled={busy}>
          <KeyRound size={15} />{" "}{tr("New code")}</button>
      </form>
      {made && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2.5">
          <code className="font-mono text-base font-bold tracking-widest text-emerald-200" dir="ltr">{made}</code>
          <button type="button" onClick={copy} className="btn-ghost px-2.5 py-1.5 text-xs"><Copy size={14} />{" "}{tr("Copy")}</button>
        </div>
      )}
      {made && <p className="mt-1.5 text-xs text-mute">{tr("Copy it now: for safety only its last 4 letters are kept.")}</p>}
      {data && data.codes.length > 0 && (
        <ul className="mt-4 max-h-72 space-y-1.5 overflow-auto text-sm">
          {data.codes.map((c) => (
            <li key={c.id} className="flex items-center gap-2 rounded-lg border border-ink-line px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="font-mono text-xs text-mute" dir="ltr">…{c.hint}</span> <span className="truncate">{c.note || tr("No note")}</span>
                <span className={`block text-xs ${c.used_at ? "text-emerald-300" : "text-mute"}`}>{c.used_at ? tr("Used {0}", ago(c.used_at)) : tr("Made {0}, not used yet", ago(c.created_at))}</span>
              </span>
              {!c.used_at && (
                <button type="button" onClick={() => remove(c.id)} aria-label={tr("Delete code")} className="btn-ghost px-2 py-1.5"><Trash2 size={14} /></button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
