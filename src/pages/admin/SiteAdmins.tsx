import { Copy, ExternalLink, KeyRound, ShieldCheck, Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Field, Panel, useAction, useToast } from "./kit";
import { ago, api, send, type Json } from "./lib";
import { adminUrl } from "./look";
import { SITE_NAME } from "./nav";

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
    <Panel title="Site admins" tour="settings-admins">
      <p className="text-sm text-[#c9d7ea]">
        Give each site its own admin. They sign in on their site's address with their own username and password, and see only that site. You can sign in on both and see everything.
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
  const label = owner ? "You (owner)" : SITE_NAME[site];
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const rows = await api<Json[]>(`/admins/${row.site}`, send("PUT", { name, username, password }));
      const saved = rows.find((r) => r.site === row.site)!.username as string;
      setUsername(saved);
      setReady(password ? `${label} admin\nLink: ${adminUrl(site)}\nUsername: ${saved}\nPassword: ${password}` : "");
      setPassword("");
      setOpen(false);
      onRows(rows);
    }, owner ? "Username saved" : `${label} admin saved`);
  };
  const cancel = () => {
    setName(row.name);
    setUsername(row.username);
    setPassword("");
    setOpen(false);
  };
  const remove = () =>
    confirm(`Remove the ${label} admin? They are signed out at once.`) &&
    run(async () => {
      onRows(await api<Json[]>(`/admins/${row.site}`, send("DELETE")));
      setReady("");
    }, "Removed");
  const copy = () => navigator.clipboard.writeText(ready).then(() => toast("Copied"), () => toast("Couldn't copy. Select the text instead.", "error"));
  return (
    <div className="rounded-xl border border-ink-line p-3" data-admin-row={row.site}>
      <div className="flex items-center gap-2">
        <ShieldCheck size={16} className={row.on ? "text-emerald-300" : "text-mute"} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{label}{row.name && ` · ${row.name}`}</p>
          <p className="truncate text-xs text-mute">
            {row.on ? `Username: ${row.username}` : "No admin yet"}
          </p>
          {row.on && !owner && <p className="truncate text-xs text-mute">{row.loginAt ? `Last sign-in ${ago(row.loginAt)}` : "Hasn't signed in yet"}</p>}
        </div>
        {row.on && !owner && (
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
      {!owner && (
        <a href={adminUrl(site)} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-10 max-w-full items-center gap-1.5 text-xs text-aq-light hover:underline sm:min-h-0">
          <span className="truncate">{adminUrl(site).replace(/^https?:\/\//, "")}</span> <ExternalLink size={12} className="shrink-0" />
        </a>
      )}
      {ready && (
        <div className="mt-3 rounded-lg border border-emerald-400/30 bg-emerald-400/10 p-3">
          <p className="text-xs font-semibold text-emerald-200">Copy this now. The password isn't shown again.</p>
          <pre className="mt-2 select-all whitespace-pre-wrap break-all font-mono text-xs text-white">{ready}</pre>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-2.5 text-xs" onClick={() => setReady("")}>Close</button>
            <button type="button" className="btn-primary flex-1 py-2.5 text-xs" onClick={copy}><Copy size={14} /> Copy</button>
          </div>
        </div>
      )}
      {open && (
        <form onSubmit={save} className="mt-3 space-y-3 border-t border-ink-line/70 pt-3">
          {!owner && (
            <Field label="Name" hint="Only for you, to remember who it is.">
              <input className="input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
          )}
          <Field label="Username" hint="Small letters and digits, without spaces.">
            <input className="input" autoComplete="off" autoCapitalize="none" spellCheck={false} required minLength={2} maxLength={32} value={username} onChange={(e) => setUsername(e.target.value.toLowerCase())} />
          </Field>
          {!owner && (
            <>
              <Field
                label={row.on ? "New password" : "Password"}
                hint={row.on ? `Leave empty to keep the current one. A new one needs at least ${MIN} characters and signs them out everywhere.` : `At least ${MIN} characters.`}
              >
                <input className="input font-mono" autoComplete="off" autoCapitalize="none" spellCheck={false} required={!row.on} minLength={MIN} maxLength={200} value={password} onChange={(e) => setPassword(e.target.value)} />
              </Field>
              <button type="button" className="btn-ghost w-full py-2.5 text-xs" onClick={() => setPassword(newPassword())}>
                <KeyRound size={14} /> Make a strong password
              </button>
            </>
          )}
          <div className="flex gap-2">
            <button type="button" className="btn-ghost flex-1 py-2.5 text-xs" onClick={cancel}>Cancel</button>
            <button className="btn-primary flex-1 py-2.5 text-xs" disabled={busy}>Save</button>
          </div>
        </form>
      )}
    </div>
  );
}
