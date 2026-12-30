import { Ban, Bot, Copy, KeyRound, Plus, RotateCcw, Search, Undo2, Users } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { Empty, Field, Modal, Panel, Skeleton, useAction, useToast } from "./kit";
import { ago, api, fmt, num, send, type Json } from "./lib";
import { tr, trx } from "./tr";

/** People with an account on the trading site, and which bots each of them has. */
export function Customers() {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Json | null>(null);
  const [open, setOpen] = useState<Json | null>(null);
  const { run } = useAction();
  const load = useCallback(() => run(() => api<Json>(`/accounts?q=${encodeURIComponent(q.trim())}&page=${page}`).then(setData)), [run, q, page]);
  useEffect(() => {
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);
  const close = useCallback(() => setOpen(null), []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[200px] flex-1" data-tour="customers-search">
          <Search size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input className="input ps-10" placeholder={tr("Search name or email…")} aria-label={tr("Search customers")} value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
        </div>
        <p className="text-sm text-mute">{data ? tr("{0} account{1}", num(data.total), data.total === 1 ? "" : "s") : tr("Loading…")}</p>
      </div>
      {data && !data.mail && (
        <p className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">{tr("Email isn't set up on this server, so new customers aren't asked for the code that confirms their address. If someone forgets their password, open them here and copy a reset link.")}</p>
      )}
      <Panel pad={false}>
        {!data ? (
          <Skeleton className="m-4 h-40" />
        ) : data.items.length === 0 ? (
          <Empty icon={Users} title={q ? tr("Nobody matches") : tr("No accounts yet")} text={q ? tr("Try another name or email.") : tr("People show up here when they create an account on the trading site.")} />
        ) : (
          <ul className="divide-y divide-ink-line/50">
            {(data.items as Json[]).map((a) => (
              <li key={a.id}>
                <button onClick={() => setOpen(a)} className="flex w-full items-center gap-3 px-4 py-3 text-start hover:bg-white/[0.03] sm:px-5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-aq/15 text-sm font-bold text-aq-light">{a.name.slice(0, 1).toUpperCase()}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-left text-sm font-semibold" dir="auto">{a.name}</span>
                    <span className="block truncate text-left text-xs text-mute" dir="ltr">{a.email}</span>
                  </span>
                  {a.blocked_at ? (
                    <span className="rounded-full border border-rose-400/40 px-2 py-0.5 text-xs font-bold text-rose-300">{tr("Blocked")}</span>
                  ) : (
                    !a.verified_at && data.mail && <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-xs font-bold text-amber-300">{tr("Email not confirmed")}</span>
                  )}
                  <span className="hidden w-32 text-end text-xs text-mute sm:block">{trx("seen {0}", ago(a.seen_at))}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      {data && data.pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button className="btn-ghost px-4 py-2 text-xs" disabled={page <= 1} onClick={() => setPage(page - 1)}>{tr("Previous")}</button>
          <span className="tabular-nums text-mute">{page} / {data.pages}</span>
          <button className="btn-ghost px-4 py-2 text-xs" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>{tr("Next")}</button>
        </div>
      )}
      <Modal open={!!open} onClose={close} title={open?.name ?? ""} wide>
        {open && <Customer key={open.id} account={open} onChange={(patch) => (setOpen({ ...open, ...patch }), load())} />}
      </Modal>
    </div>
  );
}

const REFUSED: Record<string, string> = { broker: "refused: not at an allowed broker", ended: "refused: access ended", account: "refused" };

function Customer({ account: a, onChange }: { account: Json; onChange: (patch: Json) => void }) {
  const [grants, setGrants] = useState<Json[] | null>(null);
  const [bots, setBots] = useState<Json[]>([]);
  const [link, setLink] = useState("");
  const [f, setF] = useState({ botId: "", maxAccounts: "1", days: "", note: "" });
  const { run, busy } = useAction();
  const toast = useToast();
  useEffect(() => {
    run(async () => {
      const [g, b] = await Promise.all([api<Json[]>(`/accounts/${a.id}/bots`), api<Json[]>("/bots")]);
      setGrants(g);
      setBots(b);
    });
  }, [run, a.id]);

  const block = () => {
    const on = !a.blocked_at;
    if (on && !confirm(tr("Block {0}? They are signed out everywhere and their locked bots stop opening trades within a day.", a.email))) return;
    run(async () => {
      await api(`/accounts/${a.id}/block`, send("POST", { on }));
      onChange({ blocked_at: on ? new Date().toISOString() : null });
    }, on ? tr("Blocked") : tr("Unblocked"));
  };
  const reset = () => run(async () => setLink((await api<Json>(`/accounts/${a.id}/reset-link`, send("POST"))).link));
  const give = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      setGrants(await api<Json[]>(`/accounts/${a.id}/bots`, send("POST", { ...f, botId: Number(f.botId) })));
      setF({ botId: "", maxAccounts: "1", days: "", note: "" });
    }, tr("Saved. They see it under My bots."));
  };
  const act = (g: Json, what: "revoke" | "reset") => {
    const ask = what === "revoke" ? tr("Take “{0}” back from {1}?", g.bot, a.email) : tr("Forget the MetaTrader numbers of “{0}”? The customer can then add a new one right away.", g.bot);
    if (confirm(ask)) run(async () => setGrants(await api<Json[]>(`/grants/${g.id}/${what}`, send("POST"))), what === "revoke" ? tr("Taken back") : tr("Numbers cleared"));
  };
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-52 text-sm">
          <p className="break-all font-semibold" dir="ltr">{a.email}</p>
          <p className="text-xs text-mute">{trx("Joined {0} · {1} · terms {2}", fmt(a.created_at), a.verified_at ? tr("email confirmed") : tr("email not confirmed"), a.terms_version)}
          </p>
        </div>
        <button className="btn-ghost px-3 py-2.5 text-xs" onClick={reset} disabled={busy}>
          <KeyRound size={14} />{" "}{tr("Password link")}</button>
        <button className="btn-ghost px-3 py-2.5 text-xs" onClick={block} disabled={busy}>
          <Ban size={14} /> {a.blocked_at ? tr("Unblock") : tr("Block")}
        </button>
      </div>
      {link && (
        <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/10 p-3 text-xs">
          <p className="text-emerald-200">{tr("Send this only to the customer. Whoever opens it can choose a new password for the account. It works once.")}</p>
          <div className="mt-2 flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all" dir="ltr">{link}</code>
            <button className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-white/10" aria-label={tr("Copy the link")} onClick={() => navigator.clipboard?.writeText(link).then(() => toast(tr("Copied")), () => toast(tr("Copy it by hand"), "error"))}>
              <Copy size={15} />
            </button>
          </div>
        </div>
      )}

      <div>
        <p className="mb-2 text-xs font-bold uppercase tracking-wider text-mute">{tr("Their bots")}</p>
        {!grants ? (
          <Skeleton className="h-20" />
        ) : grants.length === 0 ? (
          <p className="rounded-xl border border-dashed border-ink-line p-4 text-center text-sm text-mute">{tr("None yet. Free bots show up here when they get one; paid ones you give below.")}</p>
        ) : (
          <ul className="space-y-2">
            {grants.map((g) => (
              <li key={g.id} className={`rounded-xl border border-ink-line p-3 ${g.active ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <Bot size={16} className="text-aq-light" />
                  <p className="min-w-0 flex-1 basis-40 text-sm font-semibold">{g.bot}</p>
                  <span className={`text-xs font-bold ${g.active ? "text-emerald-300" : "text-mute"}`}>{g.revoked_at ? tr("Taken back") : g.active ? tr("Active") : tr("Ended")}</span>
                  {!g.revoked_at && (
                    <>
                      {(g.accounts as Json[]).length > 0 && (
                        <button className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-aq-light hover:underline sm:min-h-0" onClick={() => act(g, "reset")} disabled={busy}>
                          <RotateCcw size={13} />{" "}{tr("Clear numbers")}</button>
                      )}
                      <button className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-rose-300 hover:underline sm:min-h-0" onClick={() => act(g, "revoke")} disabled={busy}>
                        <Undo2 size={13} />{" "}{tr("Take back")}</button>
                    </>
                  )}
                </div>
                <p className="mt-1 text-xs text-mute">
                  {trx("{0} · {1} MetaTrader account{2} · downloaded {3}×{4}", g.expires_at ? tr("Until {0}", fmt(g.expires_at)) : tr("No end"), g.max_accounts, g.max_accounts === 1 ? "" : "s", num(g.downloads), g.note && ` · ${g.note}`)}
                </p>
                {(g.accounts as Json[]).filter((x) => !x.removed_at).map((x) => (
                  <p key={x.login} className="mt-1 text-xs text-[#c9d7ea]">
                    <span className="font-semibold tabular-nums">{x.login}</span>{" "}
                    {x.seen_at ? tr("· {0}{1} · checked in {2}", x.server || tr("server unknown"), x.demo ? tr(" (demo)") : "", ago(x.seen_at)) : tr("· the bot hasn't checked in")}
                    {x.refused && <span className="text-rose-300"> · {REFUSED[x.refused] ?? tr("refused")}</span>}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={give} className="space-y-3 rounded-2xl border border-ink-line p-4">
        <p className="text-sm font-bold">{tr("Give a bot, or change one they have")}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={tr("Bot")}>
            <Select
              value={f.botId}
              onChange={(botId) => setF({ ...f, botId })}
              options={[{ value: "", label: tr("Choose…") }, ...bots.map((b) => ({ value: String(b.id), label: `${b.name} (${b.platform === "MQL4" ? "MT4" : "MT5"})${b.files ? "" : tr(" · no files yet")}`, disabled: !b.files }))]}
            />
          </Field>
          <Field label={tr("Note for you")} hint={tr("e.g. how they paid. The customer doesn't see it.")}>
            <input className="input" maxLength={200} value={f.note} onChange={set("note")} />
          </Field>
          <Field label={tr("MetaTrader accounts")} hint={tr("How many account numbers it may run on. Counts for locked bots.")}>
            <input className="input" type="number" min={1} max={20} required value={f.maxAccounts} onChange={set("maxAccounts")} />
          </Field>
          <Field label={tr("Days")} hint={tr("Counted from today. Empty: no end.")}>
            <input className="input" type="number" min={1} max={3650} value={f.days} onChange={set("days")} />
          </Field>
        </div>
        <button className="btn-primary px-4 py-2.5 text-xs" disabled={busy || !f.botId}>
          <Plus size={15} />{" "}{tr("Give this bot")}</button>
      </form>
    </div>
  );
}
