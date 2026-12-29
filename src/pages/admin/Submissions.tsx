import { Copy, Download, ExternalLink, FileSignature, Inbox, Lightbulb, Send, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, Field, Modal, Segmented, Skeleton, useAction, useToast } from "./kit";
import { ago, api, fmt, send, type Json } from "./lib";
import type { Go } from "./nav";

// Bots from outside developers and bot ideas from visitors (server/submissions.mjs).
const LABEL: Record<string, string> = {
  new: "New", reviewing: "Reviewing", testing: "Testing", offer: "Offer sent", signed: "Signed", live: "Published", rejected: "Declined", planned: "Planned", building: "Being built",
};
const TONE: Record<string, string> = {
  new: "border-aq/40 bg-aq/15 text-aq-light",
  offer: "border-amber-400/40 bg-amber-500/15 text-amber-300",
  signed: "border-violet-400/40 bg-violet-500/15 text-violet-300",
  live: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300",
};
const SYSTEM: Record<string, string> = { signed: "Developer signed the agreement", countersigned: "AlgoQuant signed the agreement", live: "Published" };
const money = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
const Status = ({ s }: { s: string }) => <span className={`rounded-md border px-2 py-0.5 text-xs font-bold ${TONE[s] ?? "border-ink-line bg-white/5 text-mute"}`}>{LABEL[s] ?? s}</span>;

export function Submissions({ go, onChange }: { go: Go; onChange: () => void }) {
  const [params, setParams] = useSearchParams();
  const open = params.get("sub");
  const [rows, setRows] = useState<Json[] | null>(null);
  const [kind, setKind] = useState<"bot" | "idea">("bot");
  const { run } = useAction();
  const load = useCallback(() => run(() => api<Json[]>("/submissions").then(setRows)).then(onChange), [run, onChange]);
  useEffect(() => {
    load();
  }, [load]);
  const select = useCallback((id: string | null) => setParams(id ? { tab: "submissions", sub: id } : { tab: "submissions" }), [setParams]);
  const close = useCallback(() => {
    select(null);
    load();
  }, [select, load]);
  const list = rows?.filter((r) => r.kind === kind) ?? [];
  const count = (k: string) => rows?.filter((r) => r.kind === k && r.status === "new").length ?? 0;

  return (
    <div className="space-y-4">
      <div data-tour="subs-kind" className="w-fit">
        <Segmented
          value={kind}
          onChange={setKind}
          options={[
            { id: "bot", label: `Developers' bots${count("bot") ? ` (${count("bot")} new)` : ""}` },
            { id: "idea", label: `Ideas${count("idea") ? ` (${count("idea")} new)` : ""}` },
          ]}
        />
      </div>
      {!rows ? (
        <Skeleton className="h-64" />
      ) : !list.length ? (
        <div className="rounded-2xl border border-dashed border-ink-line">
          <Empty
            icon={kind === "bot" ? Inbox : Lightbulb}
            title={kind === "bot" ? "No bots from developers yet" : "No ideas yet"}
            text={kind === "bot" ? "They send them from “Suggest or sell a bot” on the trading site. You'll get a notification." : "Ideas you mark as Planned show on the site, where visitors vote for them."}
          />
        </div>
      ) : (
        <ul className="divide-y divide-ink-line overflow-hidden rounded-2xl border border-ink-line bg-ink-3/80">
          {list.map((r) => (
            <li key={r.id}>
              <button onClick={() => select(String(r.id))} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 text-start hover:bg-white/[0.04]">
                <span className="min-w-0 flex-1 basis-48">
                  <b className="block truncate" dir="auto">{r.title}</b>
                  <span className="text-xs text-mute">
                    {[r.name, r.market, r.kind === "bot" && (r.platform === "MQL4" ? "MT4" : "MT5")].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {r.last_who === "dev" && <span className="text-xs font-bold text-aq-light">Waiting for your reply</span>}
                {r.kind === "bot" && r.wants_share != null && !r.offer_share && <span className="text-xs text-mute">Wants {r.wants_share}%</span>}
                {r.offer_share && <span className="text-xs text-mute">{r.offer_share}% to the developer</span>}
                {r.kind === "idea" && <span className="text-xs text-mute">{r.votes} votes</span>}
                <Status s={r.status} />
                <span className="w-24 text-end text-xs text-mute">{ago(r.created_at)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && <Detail key={open} id={open} onClose={close} go={go} />}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-ink-line pt-5">
      <h3 className="mb-3 text-sm font-bold">{title}</h3>
      {children}
    </section>
  );
}

function Detail({ id, onClose, go }: { id: string; onClose: () => void; go: Go }) {
  const [s, setS] = useState<Json | null>(null);
  const [f, setF] = useState<Json>({ share: "", price: "", text: "", sign: "", title: "", description: "", market: "" });
  const [tests, setTests] = useState<Json>({ profit: "", win: "", dd: "", period: "", note: "" });
  const { run, busy } = useAction();
  const toast = useToast();
  const talk = useRef<HTMLDivElement>(null);
  const take = useCallback((d: Json) => {
    setS(d);
    setF((x) => ({ ...x, share: d.offer_share ?? d.wants_share ?? "", price: d.price ?? "", text: "", title: d.title, description: d.description, market: d.market }));
    setTests({ profit: d.tests.profit ?? "", win: d.tests.win ?? "", dd: d.tests.dd ?? "", period: d.tests.period ?? "", note: d.tests.note ?? "" });
  }, []);
  useEffect(() => {
    run(() => api<Json>(`/submissions/${id}`).then(take)).then(() => undefined);
  }, [id, run, take]);
  useEffect(() => {
    if (talk.current) talk.current.scrollTop = talk.current.scrollHeight;
  }, [s?.messages?.length]);
  if (!s)
    return (
      <Modal open onClose={onClose} title="Loading…" wide>
        <Skeleton className="h-64" />
      </Modal>
    );

  const act = (path: string, method: string, body: object | undefined, ok: string) => run(async () => take(await api<Json>(`/submissions/${id}${path}`, send(method, body))), ok);
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const setTest = (k: string) => (e: { target: { value: string } }) => setTests({ ...tests, [k]: e.target.value });
  const remove = () => {
    if (!confirm(`Delete “${s.title}” with its conversation and files? This cannot be undone.`)) return;
    run(() => api(`/submissions/${id}`, send("DELETE")), "Deleted").then((r) => r && onClose());
  };
  const portal = s.portal && `${window.location.origin.replace(/^(https?:\/\/)(ai|www)\./, "$1trading.")}${s.portal}`;
  const small = "btn-ghost h-10 px-3 text-xs";

  return (
    <Modal open onClose={onClose} title={s.title} wide>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Status s={s.status} />
          <span className="text-xs text-mute">
            #{s.id} · {fmt(s.created_at)} · accepted the terms ({s.terms_version})
          </span>
        </div>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {(
            [
              ["From", s.name],
              ["Contact", [s.email, s.phone].filter(Boolean).join(" · ")],
              ["Market", s.market],
              ["Platform", s.kind === "bot" ? (s.platform === "MQL4" ? "MetaTrader 4" : "MetaTrader 5") : ""],
              ["Price they suggest", s.kind === "bot" ? s.price : ""],
              ["Share they want", s.wants_share != null ? `${s.wants_share}%` : ""],
            ] as [string, string][]
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-mute">{k}</dt>
                <dd dir="auto" className="break-words text-start">{v}</dd>
              </div>
            ))}
        </dl>

        {s.kind === "idea" ? (
          <>
            <Section title="The idea, as visitors will read it">
              <div className="space-y-3">
                <Field label="Title"><input className="input" dir="auto" maxLength={120} value={f.title} onChange={set("title")} /></Field>
                <Field label="Description"><textarea className="input" dir="auto" rows={5} maxLength={4000} value={f.description} onChange={set("description")} /></Field>
                <button className={small} disabled={busy} onClick={() => act("", "PATCH", { title: f.title, description: f.description, market: f.market }, "Saved")}>Save the wording</button>
              </div>
            </Section>
            <Section title="What to do with it">
              <p className="mb-3 text-xs text-mute">Planned, Being built and Published ideas show on the site. {s.votes} votes so far.</p>
              <div className="flex flex-wrap gap-2">
                {["new", "planned", "building", "live", "rejected"].map((x) => (
                  <button key={x} disabled={busy || x === s.status} className={`${small} ${x === s.status ? "border-aq bg-aq/15" : ""}`} onClick={() => act("", "PATCH", { status: x }, `Marked: ${LABEL[x]}`)}>{LABEL[x]}</button>
                ))}
              </div>
            </Section>
          </>
        ) : (
          <>
            <Section title="How it trades">
              <p className="whitespace-pre-wrap break-words text-sm text-[#c9d7ea]" dir="auto">{s.description}</p>
              {s.risk_notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-amber-200" dir="auto">Risk: {s.risk_notes}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {s.file_name && <a className={small} href={`/api/admin/submissions/${id}/file`}><Download size={15} /> <bdi>{s.file_name}</bdi></a>}
                {s.test_url && <a className={small} href={s.test_url} target="_blank" rel="noreferrer noopener"><ExternalLink size={15} /> Their results</a>}
                {portal && <button className={small} onClick={() => navigator.clipboard.writeText(portal).then(() => toast("Link copied"))}><Copy size={15} /> Copy their private link</button>}
              </div>
              {s.file_name && <p className="mt-2 text-xs text-amber-200">A file from outside: run it only on a test computer with a demo account.</p>}
              {["new", "reviewing", "testing"].includes(s.status) && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {["reviewing", "testing"].filter((x) => x !== s.status).map((x) => (
                    <button key={x} disabled={busy} className={small} onClick={() => act("", "PATCH", { status: x }, `Marked: ${LABEL[x]}`)}>Mark as {LABEL[x].toLowerCase()}</button>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Your test results">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label="Profit %"><input className="input py-2" type="number" step="0.01" value={tests.profit} onChange={setTest("profit")} /></Field>
                <Field label="Win rate %"><input className="input py-2" type="number" step="0.01" min="0" max="100" value={tests.win} onChange={setTest("win")} /></Field>
                <Field label="Drawdown %"><input className="input py-2" type="number" step="0.01" min="0" value={tests.dd} onChange={setTest("dd")} /></Field>
                <Field label="Period"><input className="input py-2" maxLength={40} placeholder="Nov 2026" value={tests.period} onChange={setTest("period")} /></Field>
              </div>
              <div className="mt-3"><Field label="Note" hint="The developer sees these results on their page."><textarea className="input" dir="auto" rows={2} maxLength={1500} value={tests.note} onChange={setTest("note")} /></Field></div>
              <button className={`${small} mt-3`} disabled={busy} onClick={() => act("", "PATCH", { tests }, "Results saved")}>Save results</button>
            </Section>

            {["new", "reviewing", "testing", "offer"].includes(s.status) && (
              <Section title={s.status === "offer" ? "Change the offer" : "Accept it: send an offer"}>
                {!s.canOffer && (
                  <p className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                    First write the company's legal name and the governing law in Settings. They go into the agreement.{" "}
                    <button className="font-bold underline" onClick={() => go("settings")}>Open Settings</button>
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
                  <Field label="Developer's share %"><input className="input" type="number" min="1" max="99" value={f.share} onChange={set("share")} /></Field>
                  <Field label="Price on the site"><input className="input" maxLength={60} placeholder="$99" value={f.price} onChange={set("price")} /></Field>
                  <button className="btn-primary" disabled={busy || !f.share || !s.canOffer} onClick={() => act("/offer", "POST", { share: Number(f.share), price: f.price }, "Offer sent")}><Send size={16} /> Send offer</button>
                </div>
                {f.share && <p className="mt-2 text-xs text-mute">AlgoQuant keeps {100 - Number(f.share)}%. The agreement appears on the developer's page, ready to sign.</p>}
              </Section>
            )}

            {s.agreement && (
              <Section title="Agreement">
                <p className="text-sm text-[#c9d7ea]">
                  Signed by {s.agreement.name}, {fmt(s.agreement.at)}. Share: {s.agreement.share}%.
                  {s.agreement.emailVerified ? " Email confirmed." : ""}
                  {s.agreement.passkey ? " Confirmed with Face ID or fingerprint." : ""}
                </p>
                <a className={`${small} mt-3`} href={`/api/admin/submissions/${id}/agreement`} target="_blank" rel="noreferrer"><FileSignature size={15} /> Open the agreement</a>
                {s.agreement.teamAt ? (
                  <p className="mt-3 text-sm text-emerald-300">Signed for AlgoQuant by {s.agreement.teamName}, {fmt(s.agreement.teamAt)}.</p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <Field label="Sign for AlgoQuant: your full name"><input className="input" autoComplete="name" value={f.sign} onChange={set("sign")} /></Field>
                    <button className="btn-primary" disabled={busy || !f.sign.trim()} onClick={() => act("/countersign", "POST", { name: f.sign }, "Agreement complete")}><FileSignature size={16} /> Sign</button>
                  </div>
                )}
                {s.status === "signed" && s.agreement.teamAt && (
                  <button className="btn-primary mt-4" disabled={busy} onClick={() => act("/publish", "POST", undefined, "Added to Bots, hidden for now")}><Upload size={16} /> Add it to the Bot Vault</button>
                )}
                {s.status === "live" && (
                  <p className="mt-3 text-sm text-mute">
                    It's in Bots. New ones start hidden: add an image, then switch on “Show on site”.{" "}
                    <button className="font-bold text-aq-light underline" onClick={() => go("bots")}>Open Bots</button>
                  </p>
                )}
              </Section>
            )}
            {s.status === "live" && <Sales id={id} s={s} act={act} reload={() => run(async () => take(await api<Json>(`/submissions/${id}`)))} busy={busy} />}

            <Section title="Conversation">
              <div ref={talk} className="max-h-72 space-y-2 overflow-y-auto">
                {!s.messages.length && <p className="text-sm text-mute">No messages yet.</p>}
                {s.messages.map((m: Json) =>
                  m.who === "system" ? (
                    <p key={m.id} className="text-center text-xs text-mute">{m.body.startsWith("offer:") ? `Offer sent: ${m.body.slice(6)}%` : (SYSTEM[m.body] ?? LABEL[m.body] ?? m.body)}</p>
                  ) : (
                    <div key={m.id} className={`flex ${m.who === "team" ? "justify-end" : ""}`}>
                      <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm ${m.who === "team" ? "bg-aq/20" : "bg-ink-3"}`}>
                        <p className="whitespace-pre-wrap break-words" dir="auto">{m.body}</p>
                        <p className="mt-1 text-xs text-mute">{m.who === "team" ? "AlgoQuant" : s.name} · {ago(m.created_at)}</p>
                      </div>
                    </div>
                  ),
                )}
              </div>
              <div className="mt-3 flex items-end gap-2">
                <textarea className="input flex-1" dir="auto" rows={2} maxLength={3000} aria-label="Your message" placeholder="Write to the developer" value={f.text} onChange={set("text")} />
                <button className="btn-primary" disabled={busy || !f.text.trim()} onClick={() => act("/message", "POST", { text: f.text }, "Sent")}><Send size={16} /> Send</button>
              </div>
            </Section>
          </>
        )}

        <div className="flex flex-wrap justify-between gap-2 border-t border-ink-line pt-4">
          {s.kind === "bot" && !["rejected", "live"].includes(s.status) ? (
            <button className={small} disabled={busy} onClick={() => confirm(`Decline “${s.title}”? The developer will be told.`) && act("", "PATCH", { status: "rejected" }, "Declined")}>Decline</button>
          ) : (
            <span />
          )}
          {!s.agreement && <button className={`${small} text-rose-300`} disabled={busy} onClick={remove}><Trash2 size={15} /> Delete</button>}
        </div>
      </div>
    </Modal>
  );
}

function Sales({ id, s, act, reload, busy }: { id: string; s: Json; act: (path: string, method: string, body: object | undefined, ok: string) => Promise<unknown>; reload: () => void; busy: boolean }) {
  const { run } = useAction();
  const [f, setF] = useState({ net: "", sold_on: new Date().toISOString().slice(0, 10), note: "" });
  const owed = s.sales.reduce((n: number, x: Json) => n + (x.paid_at ? 0 : x.dev_cents), 0);
  const change = (saleId: number, method: string, body?: object) => run(() => api(`/sales/${saleId}`, send(method, body)), "Saved").then(reload);
  return (
    <Section title={`Sales${owed ? `: ${money(owed)} to pay the developer` : ""}`}>
      <div className="grid gap-3 sm:grid-cols-[140px_160px_1fr_auto] sm:items-end">
        <Field label="Received $"><input className="input py-2" type="number" step="0.01" min="0" value={f.net} onChange={(e) => setF({ ...f, net: e.target.value })} /></Field>
        <Field label="Date"><input className="input py-2" type="date" value={f.sold_on} onChange={(e) => setF({ ...f, sold_on: e.target.value })} /></Field>
        <Field label="Note"><input className="input py-2" dir="auto" maxLength={120} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <button className="btn-primary" disabled={busy || !(Number(f.net) > 0)} onClick={() => act("/sales", "POST", { ...f, net: Number(f.net) }, "Sale recorded").then(() => setF((x) => ({ ...x, net: "", note: "" })))}>Add sale</button>
      </div>
      <p className="mt-2 text-xs text-mute">Write what arrived after fees and refunds. The developer sees every sale except the customer's details, so don't put names in the note.</p>
      <ul className="mt-3 divide-y divide-ink-line">
        {s.sales.map((x: Json) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
            <span className="tabular-nums text-mute">{x.sold_on}</span>
            <span className="min-w-0 flex-1 truncate" dir="auto">{x.note}</span>
            <span className="tabular-nums">{money(x.net_cents)}</span>
            <b className="tabular-nums">{money(x.dev_cents)} to them</b>
            <button className="min-h-10 text-xs font-bold text-aq-light" onClick={() => change(x.id, "PATCH", { paid: !x.paid_at })}>{x.paid_at ? "Paid ✓" : "Mark paid"}</button>
            <button aria-label="Delete sale" className="grid h-10 w-10 place-items-center text-mute hover:text-rose-300" onClick={() => confirm("Delete this sale?") && change(x.id, "DELETE")}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

