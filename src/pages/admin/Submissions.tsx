import { Copy, Download, ExternalLink, FileSignature, Inbox, Lightbulb, Send, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Empty, Field, Modal, Segmented, Skeleton, useAction, useToast } from "./kit";
import { ago, api, fmt, send, type Json } from "./lib";
import type { Go } from "./nav";
import { tr, trx } from "./tr";

// Bots from outside developers and bot ideas from visitors (server/submissions.mjs).
const LABEL: Record<string, string> = {
  new: tr("New"), reviewing: tr("Reviewing"), testing: tr("Testing"), offer: tr("Offer sent"), signed: tr("Signed"), live: tr("Published"), rejected: tr("Declined"), planned: tr("Planned"), building: tr("Being built"),
};
const TONE: Record<string, string> = {
  new: "border-aq/40 bg-aq/15 text-aq-light",
  offer: "border-amber-400/40 bg-amber-500/15 text-amber-300",
  signed: "border-violet-400/40 bg-violet-500/15 text-violet-300",
  live: "border-emerald-400/40 bg-emerald-500/15 text-emerald-300",
};
const SYSTEM: Record<string, string> = { signed: tr("Developer signed the agreement"), countersigned: tr("AlgoQuant signed the agreement"), live: tr("Published") };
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
            { id: "bot", label: tr("Developers' bots{0}", count("bot") ? tr(" ({0} new)", count("bot")) : "") },
            { id: "idea", label: tr("Ideas{0}", count("idea") ? tr(" ({0} new)", count("idea")) : "") },
          ]}
        />
      </div>
      {!rows ? (
        <Skeleton className="h-64" />
      ) : !list.length ? (
        <div className="rounded-2xl border border-dashed border-ink-line">
          <Empty
            icon={kind === "bot" ? Inbox : Lightbulb}
            title={kind === "bot" ? tr("No bots from developers yet") : tr("No ideas yet")}
            text={kind === "bot" ? tr("They send them from “Suggest or sell a bot” on the trading site. You'll get a notification.") : tr("Ideas you mark as Planned show on the site, where visitors vote for them.")}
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
                {r.last_who === "dev" && <span className="text-xs font-bold text-aq-light">{tr("Waiting for your reply")}</span>}
                {r.kind === "bot" && r.wants_share != null && !r.offer_share && <span className="text-xs text-mute">{trx("Wants {0}%", r.wants_share)}</span>}
                {r.offer_share && <span className="text-xs text-mute">{trx("{0}% to the developer", r.offer_share)}</span>}
                {r.kind === "idea" && <span className="text-xs text-mute">{trx("{0} votes", r.votes)}</span>}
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
      <Modal open onClose={onClose} title={tr("Loading…")} wide>
        <Skeleton className="h-64" />
      </Modal>
    );

  const act = (path: string, method: string, body: object | undefined, ok: string) => run(async () => take(await api<Json>(`/submissions/${id}${path}`, send(method, body))), ok);
  const set = (k: string) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const setTest = (k: string) => (e: { target: { value: string } }) => setTests({ ...tests, [k]: e.target.value });
  const remove = () => {
    if (!confirm(tr("Delete “{0}” with its conversation and files? This cannot be undone.", s.title))) return;
    run(() => api(`/submissions/${id}`, send("DELETE")), tr("Deleted")).then((r) => r && onClose());
  };
  const portal = s.portal && `${window.location.origin.replace(/^(https?:\/\/)(ai|www)\./, "$1trading.")}${s.portal}`;
  const small = "btn-ghost h-10 px-3 text-xs";

  return (
    <Modal open onClose={onClose} title={s.title} wide>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Status s={s.status} />
          <span className="text-xs text-mute">
            #{trx("{0} · {1} · accepted the terms ({2})", s.id, fmt(s.created_at), s.terms_version)}</span>
        </div>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {(
            [
              [tr("From"), s.name],
              [tr("Contact"), [s.email, s.phone].filter(Boolean).join(" · ")],
              [tr("Market"), s.market],
              [tr("Platform"), s.kind === "bot" ? (s.platform === "MQL4" ? "MetaTrader 4" : "MetaTrader 5") : ""],
              [tr("Price they suggest"), s.kind === "bot" ? s.price : ""],
              [tr("Share they want"), s.wants_share != null ? `${s.wants_share}%` : ""],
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
            <Section title={tr("The idea, as visitors will read it")}>
              <div className="space-y-3">
                <Field label={tr("Title")}><input className="input" dir="auto" maxLength={120} value={f.title} onChange={set("title")} /></Field>
                <Field label={tr("Description")}><textarea className="input" dir="auto" rows={5} maxLength={4000} value={f.description} onChange={set("description")} /></Field>
                <button className={small} disabled={busy} onClick={() => act("", "PATCH", { title: f.title, description: f.description, market: f.market }, tr("Saved"))}>{tr("Save the wording")}</button>
              </div>
            </Section>
            <Section title={tr("What to do with it")}>
              <p className="mb-3 text-xs text-mute">{trx("Planned, Being built and Published ideas show on the site. {0} votes so far.", s.votes)}</p>
              <div className="flex flex-wrap gap-2">
                {["new", "planned", "building", "live", "rejected"].map((x) => (
                  <button key={x} disabled={busy || x === s.status} className={`${small} ${x === s.status ? "border-aq bg-aq/15" : ""}`} onClick={() => act("", "PATCH", { status: x }, tr("Marked: {0}", LABEL[x]))}>{LABEL[x]}</button>
                ))}
              </div>
            </Section>
          </>
        ) : (
          <>
            <Section title={tr("How it trades")}>
              <p className="whitespace-pre-wrap break-words text-sm text-[#c9d7ea]" dir="auto">{s.description}</p>
              {s.risk_notes && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-amber-200" dir="auto">{trx("Risk: {0}", s.risk_notes)}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                {s.file_name && <a className={small} href={`/api/admin/submissions/${id}/file`}><Download size={15} /> <bdi>{s.file_name}</bdi></a>}
                {s.test_url && <a className={small} href={s.test_url} target="_blank" rel="noreferrer noopener"><ExternalLink size={15} />{" "}{tr("Their results")}</a>}
                {portal && <button className={small} onClick={() => navigator.clipboard.writeText(portal).then(() => toast(tr("Link copied")))}><Copy size={15} />{" "}{tr("Copy their private link")}</button>}
              </div>
              {s.file_name && <p className="mt-2 text-xs text-amber-200">{tr("A file from outside: run it only on a test computer with a demo account.")}</p>}
              {["new", "reviewing", "testing"].includes(s.status) && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {["reviewing", "testing"].filter((x) => x !== s.status).map((x) => (
                    <button key={x} disabled={busy} className={small} onClick={() => act("", "PATCH", { status: x }, tr("Marked: {0}", LABEL[x]))}>{trx("Mark as {0}", LABEL[x].toLowerCase())}</button>
                  ))}
                </div>
              )}
            </Section>

            <Section title={tr("Your test results")}>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Field label={tr("Profit %")}><input className="input py-2" type="number" step="0.01" value={tests.profit} onChange={setTest("profit")} /></Field>
                <Field label={tr("Win rate %")}><input className="input py-2" type="number" step="0.01" min="0" max="100" value={tests.win} onChange={setTest("win")} /></Field>
                <Field label={tr("Drawdown %")}><input className="input py-2" type="number" step="0.01" min="0" value={tests.dd} onChange={setTest("dd")} /></Field>
                <Field label={tr("Period")}><input className="input py-2" maxLength={40} placeholder={tr("Nov 2026")} value={tests.period} onChange={setTest("period")} /></Field>
              </div>
              <div className="mt-3"><Field label={tr("Note")} hint={tr("The developer sees these results on their page.")}><textarea className="input" dir="auto" rows={2} maxLength={1500} value={tests.note} onChange={setTest("note")} /></Field></div>
              <button className={`${small} mt-3`} disabled={busy} onClick={() => act("", "PATCH", { tests }, tr("Results saved"))}>{tr("Save results")}</button>
            </Section>

            {["new", "reviewing", "testing", "offer"].includes(s.status) && (
              <Section title={s.status === "offer" ? tr("Change the offer") : tr("Accept it: send an offer")}>
                {!s.canOffer && (
                  <p className="mb-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{tr("First write the company's legal name and the governing law in Settings. They go into the agreement.")}{" "}
                    <button className="font-bold underline" onClick={() => go("settings")}>{tr("Open Settings")}</button>
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end">
                  <Field label={tr("Developer's share %")}><input className="input" type="number" min="1" max="99" value={f.share} onChange={set("share")} /></Field>
                  <Field label={tr("Price on the site")}><input className="input" maxLength={60} placeholder="$99" value={f.price} onChange={set("price")} /></Field>
                  <button className="btn-primary" disabled={busy || !f.share || !s.canOffer} onClick={() => act("/offer", "POST", { share: Number(f.share), price: f.price }, tr("Offer sent"))}><Send size={16} />{" "}{tr("Send offer")}</button>
                </div>
                {f.share && <p className="mt-2 text-xs text-mute">{trx("AlgoQuant keeps {0}%. The agreement appears on the developer's page, ready to sign.", 100 - Number(f.share))}</p>}
              </Section>
            )}

            {s.agreement && (
              <Section title={tr("Agreement")}>
                <p className="text-sm text-[#c9d7ea]">{trx("Signed by {0}, {1}. Share: {2}%.{3}", s.agreement.name, fmt(s.agreement.at), s.agreement.share, s.agreement.emailVerified ? tr(" Email confirmed.") : "")}
                  {s.agreement.passkey ? tr(" Confirmed with Face ID or fingerprint.") : ""}
                </p>
                <a className={`${small} mt-3`} href={`/api/admin/submissions/${id}/agreement`} target="_blank" rel="noreferrer"><FileSignature size={15} />{" "}{tr("Open the agreement")}</a>
                {s.agreement.teamAt ? (
                  <p className="mt-3 text-sm text-emerald-300">{trx("Signed for AlgoQuant by {0}, {1}.", s.agreement.teamName, fmt(s.agreement.teamAt))}</p>
                ) : (
                  <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                    <Field label={tr("Sign for AlgoQuant: your full name")}><input className="input" autoComplete="name" value={f.sign} onChange={set("sign")} /></Field>
                    <button className="btn-primary" disabled={busy || !f.sign.trim()} onClick={() => act("/countersign", "POST", { name: f.sign }, tr("Agreement complete"))}><FileSignature size={16} />{" "}{tr("Sign")}</button>
                  </div>
                )}
                {s.status === "signed" && s.agreement.teamAt && (
                  <button className="btn-primary mt-4" disabled={busy} onClick={() => act("/publish", "POST", undefined, "Added to Bots, hidden for now")}><Upload size={16} />{" "}{tr("Add it to the Bot Vault")}</button>
                )}
                {s.status === "live" && (
                  <p className="mt-3 text-sm text-mute">{tr("It's in Bots. New ones start hidden: add an image, then switch on “Show on site”.")}{" "}
                    <button className="font-bold text-aq-light underline" onClick={() => go("bots")}>{tr("Open Bots")}</button>
                  </p>
                )}
              </Section>
            )}
            {s.status === "live" && <Sales id={id} s={s} act={act} reload={() => run(async () => take(await api<Json>(`/submissions/${id}`)))} busy={busy} />}

            <Section title={tr("Conversation")}>
              <div ref={talk} className="max-h-72 space-y-2 overflow-y-auto">
                {!s.messages.length && <p className="text-sm text-mute">{tr("No messages yet.")}</p>}
                {s.messages.map((m: Json) =>
                  m.who === "system" ? (
                    <p key={m.id} className="text-center text-xs text-mute">{m.body.startsWith("offer:") ? tr("Offer sent: {0}%", m.body.slice(6)) : (SYSTEM[m.body] ?? LABEL[m.body] ?? m.body)}</p>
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
                <textarea className="input flex-1" dir="auto" rows={2} maxLength={3000} aria-label={tr("Your message")} placeholder={tr("Write to the developer")} value={f.text} onChange={set("text")} />
                <button className="btn-primary" disabled={busy || !f.text.trim()} onClick={() => act("/message", "POST", { text: f.text }, tr("Sent"))}><Send size={16} />{" "}{tr("Send")}</button>
              </div>
            </Section>
          </>
        )}

        <div className="flex flex-wrap justify-between gap-2 border-t border-ink-line pt-4">
          {s.kind === "bot" && !["rejected", "live"].includes(s.status) ? (
            <button className={small} disabled={busy} onClick={() => confirm(tr("Decline “{0}”? The developer will be told.", s.title)) && act("", "PATCH", { status: "rejected" }, tr("Declined"))}>{tr("Decline")}</button>
          ) : (
            <span />
          )}
          {!s.agreement && <button className={`${small} text-rose-300`} disabled={busy} onClick={remove}><Trash2 size={15} />{" "}{tr("Delete")}</button>}
        </div>
      </div>
    </Modal>
  );
}

function Sales({ id, s, act, reload, busy }: { id: string; s: Json; act: (path: string, method: string, body: object | undefined, ok: string) => Promise<unknown>; reload: () => void; busy: boolean }) {
  const { run } = useAction();
  const [f, setF] = useState({ net: "", sold_on: new Date().toISOString().slice(0, 10), note: "" });
  const owed = s.sales.reduce((n: number, x: Json) => n + (x.paid_at ? 0 : x.dev_cents), 0);
  const change = (saleId: number, method: string, body?: object) => run(() => api(`/sales/${saleId}`, send(method, body)), tr("Saved")).then(reload);
  return (
    <Section title={tr("Sales{0}", owed ? tr(": {0} to pay the developer", money(owed)) : "")}>
      <div className="grid gap-3 sm:grid-cols-[140px_160px_1fr_auto] sm:items-end">
        <Field label={tr("Received $")}><input className="input py-2" type="number" step="0.01" min="0" value={f.net} onChange={(e) => setF({ ...f, net: e.target.value })} /></Field>
        <Field label={tr("Date")}><input className="input py-2" type="date" value={f.sold_on} onChange={(e) => setF({ ...f, sold_on: e.target.value })} /></Field>
        <Field label={tr("Note")}><input className="input py-2" dir="auto" maxLength={120} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        <button className="btn-primary" disabled={busy || !(Number(f.net) > 0)} onClick={() => act("/sales", "POST", { ...f, net: Number(f.net) }, tr("Sale recorded")).then(() => setF((x) => ({ ...x, net: "", note: "" })))}>{tr("Add sale")}</button>
      </div>
      <p className="mt-2 text-xs text-mute">{tr("Write what arrived after fees and refunds. The developer sees every sale except the customer's details, so don't put names in the note.")}</p>
      <ul className="mt-3 divide-y divide-ink-line">
        {s.sales.map((x: Json) => (
          <li key={x.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
            <span className="tabular-nums text-mute">{x.sold_on}</span>
            <span className="min-w-0 flex-1 truncate" dir="auto">{x.note}</span>
            <span className="tabular-nums">{money(x.net_cents)}</span>
            <b className="tabular-nums">{trx("{0} to them", money(x.dev_cents))}</b>
            <button className="min-h-10 text-xs font-bold text-aq-light" onClick={() => change(x.id, "PATCH", { paid: !x.paid_at })}>{x.paid_at ? tr("Paid ✓") : tr("Mark paid")}</button>
            <button aria-label={tr("Delete sale")} className="grid h-10 w-10 place-items-center text-mute hover:text-rose-300" onClick={() => confirm(tr("Delete this sale?")) && change(x.id, "DELETE")}><Trash2 size={15} /></button>
          </li>
        ))}
      </ul>
    </Section>
  );
}

