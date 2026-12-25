import { ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Field, Panel, useAction } from "./kit";
import { ago, api, send, type Json } from "./lib";
import { SITE_NAME } from "./nav";

const MIN = 16;

/** One admin for each site, with their own password. Only the owner sees this. */
export function SiteAdmins() {
  const [rows, setRows] = useState<Json[] | null>(null);
  const { run } = useAction();
  useEffect(() => {
    run(() => api<Json[]>("/admins").then(setRows));
  }, [run]);
  if (!rows) return null;
  return (
    <Panel title="Site admins" tour="settings-admins">
      <p className="text-sm text-[#c9d7ea]">
        Give each site its own admin. They sign in on this same page with their own password and see only their site. You keep seeing everything.
      </p>
      <div className="mt-4 space-y-3">
        {rows.map((r) => (
          <SiteAdmin key={r.site} row={r} onRows={setRows} />
        ))}
      </div>
    </Panel>
  );
}

function SiteAdmin({ row, onRows }: { row: Json; onRows: (r: Json[]) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(row.name as string);
  const [password, setPassword] = useState("");
  const { run, busy } = useAction();
  const label = SITE_NAME[row.site as "ai" | "trading"];
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      onRows(await api<Json[]>(`/admins/${row.site}`, send("PUT", { name, password })));
      setPassword("");
      setOpen(false);
    }, `${label} admin saved`);
  };
  const remove = () =>
    confirm(`Remove the ${label} admin? They are signed out at once.`) && run(async () => onRows(await api<Json[]>(`/admins/${row.site}`, send("DELETE"))), "Removed");
  return (
    <div className="rounded-xl border border-ink-line p-3">
      <div className="flex items-center gap-2">
        <ShieldCheck size={16} className={row.on ? "text-emerald-300" : "text-mute"} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{label}{row.name && ` · ${row.name}`}</p>
          <p className="text-xs text-mute">{!row.on ? "No admin yet" : row.loginAt ? `Last sign-in ${ago(row.loginAt)}` : "Hasn't signed in yet"}</p>
        </div>
        {row.on && (
          <button type="button" onClick={remove} disabled={busy} className="grid h-10 w-10 place-items-center rounded-lg text-mute hover:text-rose-300 sm:h-8 sm:w-8" aria-label={`Remove the ${label} admin`}>
            <Trash2 size={15} />
          </button>
        )}
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="btn-ghost px-3 py-2 text-xs">
            {row.on ? "Change" : "Set up"}
          </button>
        )}
      </div>
      {open && (
        <form onSubmit={save} className="mt-3 space-y-3 border-t border-ink-line/70 pt-3">
          <Field label="Name" hint="Only for you, to remember who it is.">
            <input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={row.on ? "New password" : "Password"} hint={`At least ${MIN} characters, and not the same as another admin's. Saving signs them out everywhere.`}>
            <input className="input" type="password" autoComplete="new-password" required minLength={MIN} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-2.5 text-xs" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary flex-1 py-2.5 text-xs" disabled={busy || password.length < MIN}>Save</button>
          </div>
        </form>
      )}
    </div>
  );
}
