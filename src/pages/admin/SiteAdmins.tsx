import { Copy, ExternalLink, KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Field, Panel, useAction, useToast } from "./kit";
import { ago, api, send, type Json } from "./lib";
import { adminUrl } from "./look";
import { SITE_NAME } from "./nav";
import { tr } from "./tr";

const MIN = 16;

/** 20 random letters and digits, without the ones that look alike (0 O 1 l I). */
function newPassword() {
  const set = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  // bytes past the last full round of the set are dropped, so every letter is equally likely
  while (out.length < 20) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 256 - (256 % set.length) && out.length < 20) out += set[b % set.length];
  return out.replace(/(.{5})(?=.)/g, "$1-");
}

/** The owner's username, and one admin for each site with their own address, username and password. Only the owner sees this. */
export function SiteAdmins() {
  const [rows, setRows] = useState<Json[] | null>(null);
  const { run } = useAction();
  useEffect(() => {
    run(() => api<Json[]>("/admins").then(setRows));
  }, [run]);
  if (!rows) return null;
  return (
    <Panel title={tr("Site admins")} tour="settings-admins">
      <p className="text-sm text-[#c9d7ea]">{tr("Give each site its own admin. They sign in on their site's address with their own username and password, and see only that site. You can sign in on both and see everything.")}</p>
      <div className="mt-4 space-y-3">
        {rows.map((r) => (
          <SiteAdmin key={r.site} row={r} onRows={setRows} />
        ))}
      </div>
    </Panel>
  );
}

function SiteAdmin({ row, onRows }: { row: Json; onRows: (r: Json[]) => void }) {
  const owner = row.site === "owner";
  const site = row.site as "ai" | "trading";
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(row.name as string);
  const [username, setUsername] = useState(row.username as string);
  const [password, setPassword] = useState("");
  /** What to send to the admin. The password can't be read again later, so it stays here until it is closed. */
  const [ready, setReady] = useState("");
  const { run, busy } = useAction();
  const toast = useToast();
  const label = owner ? tr("You (owner)") : SITE_NAME[site];
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const rows = await api<Json[]>(`/admins/${row.site}`, send("PUT", { name, username, password }));
      const saved = rows.find((r) => r.site === row.site)!.username as string;
      setUsername(saved);
      setReady(password ? tr("{0} admin\nLink: {1}\nUsername: {2}\nPassword: {3}", label, adminUrl(site), saved, password) : "");
      setPassword("");
      setOpen(false);
      onRows(rows);
    }, owner ? tr("Username saved") : tr("{0} admin saved", label));
  };
  const cancel = () => {
    setName(row.name);
    setUsername(row.username);
    setPassword("");
    setOpen(false);
  };
  const remove = () =>
    confirm(tr("Remove the {0} admin? They are signed out at once.", label)) &&
    run(async () => {
      onRows(await api<Json[]>(`/admins/${row.site}`, send("DELETE")));
      setReady("");
    }, tr("Removed"));
  const copy = () => navigator.clipboard.writeText(ready).then(() => toast(tr("Copied")), () => toast(tr("Couldn't copy. Select the text instead."), "error"));
  return (
    <div className="rounded-xl border border-ink-line p-3" data-admin-row={row.site}>
      <div className="flex items-center gap-2">
        <ShieldCheck size={16} className={row.on ? "text-emerald-300" : "text-mute"} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{label}{row.name && ` · ${row.name}`}</p>
          <p className="truncate text-xs text-mute">
            {row.on ? tr("Username: {0}", row.username) : tr("No admin yet")}
          </p>
          {row.on && !owner && <p className="truncate text-xs text-mute">{row.loginAt ? tr("Last sign-in {0}", ago(row.loginAt)) : tr("Hasn't signed in yet")}</p>}
        </div>
        {row.on && !owner && (
          <button type="button" onClick={remove} disabled={busy} className="grid h-10 w-10 place-items-center rounded-lg text-mute hover:text-rose-300 sm:h-8 sm:w-8" aria-label={tr("Remove the {0} admin", label)}>
            <Trash2 size={15} />
          </button>
        )}
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="btn-ghost px-3 py-2 text-xs">
            {row.on ? tr("Change") : tr("Set up")}
          </button>
        )}
      </div>
      {!owner && (
        <a href={adminUrl(site)} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-10 max-w-full items-center gap-1.5 text-xs text-aq-light hover:underline sm:min-h-0">
          <span className="truncate">{adminUrl(site).replace(/^https?:\/\//, "")}</span> <ExternalLink size={12} className="shrink-0" />
        </a>
      )}
      {ready && (
        <div className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3">
          <p className="text-xs font-semibold text-emerald-200">{tr("Copy this now. The password isn't shown again.")}</p>
          <pre className="mt-2 select-all whitespace-pre-wrap break-all font-mono text-xs text-white">{ready}</pre>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-2.5 text-xs" onClick={() => setReady("")}>{tr("Close")}</button>
            <button type="button" className="btn-primary flex-1 py-2.5 text-xs" onClick={copy}><Copy size={14} />{" "}{tr("Copy")}</button>
          </div>
        </div>
      )}
      {open && (
        <form onSubmit={save} className="mt-3 space-y-3 border-t border-ink-line/70 pt-3">
          {!owner && (
            <Field label={tr("Name")} hint={tr("Only for you, to remember who it is.")}>
              <input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          )}
          <Field label={tr("Username")} hint={tr("Small letters and digits, without spaces.")}>
            <input className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} required minLength={2} maxLength={32} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} />
          </Field>
          {!owner && (
            <>
              <Field
                label={row.on ? tr("New password") : tr("Password")}
                hint={row.on ? tr("Leave empty to keep the current one. A new one needs at least {0} characters and signs them out everywhere.", MIN) : tr("At least {0} characters.", MIN)}
              >
                <input className="input font-mono" autoComplete="off" autoCapitalize="none" spellCheck={false} required={!row.on} minLength={MIN} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <button type="button" className="btn-ghost w-full py-2.5 text-xs" onClick={() => setPassword(newPassword())}>
                <KeyRound size={14} />{" "}{tr("Make a strong password")}</button>
            </>
          )}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-2.5 text-xs" onClick={cancel}>{tr("Cancel")}</button>
            <button className="btn-primary flex-1 py-2.5 text-xs" disabled={busy}>{tr("Save")}</button>
          </div>
        </form>
      )}
    </div>
  );
}
