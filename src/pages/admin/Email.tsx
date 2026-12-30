import { ChevronLeft, ChevronRight, FlaskConical, Mail, Search, Send, TriangleAlert, UserPlus, Users, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { Select } from "../../components/Select";
import { Empty, Field, Modal, Panel, Segmented, Skeleton, useAction, useToast } from "./kit";
import { ago, api, emailOf, fmt, isEmail, send, type Json } from "./lib";
import { tr, trx } from "./tr";

type Lang = "en" | "ar";
type Recipient = { email: string; name: string; leadId?: number };
type Preset = { label: string; en: { subject: string; body: string }; ar: { subject: string; body: string } };
type Setup = { templates: Record<string, Preset>; mailEnabled: boolean; team: string; maxRecipients: number };

const SUBJECT_MAX = 200;
const BODY_MAX = 20000;

/** Leads that have an email in their contact, newest first. */
type EmailLead = { id: number; name: string; email: string; service: string; lang: Lang; created_at: string };
const toEmailLeads = (rows: Json[]): EmailLead[] =>
  rows
    .map((r) => ({ id: r.id, name: r.name, email: emailOf(r.contact), service: r.service || "", lang: (r.lang === "ar" ? "ar" : "en") as Lang, created_at: r.created_at }))
    .filter((r) => r.email);

// ---------------- recipients ----------------
function RecipientInput({ value, onChange, max }: { value: Recipient[]; onChange: (v: Recipient[]) => void; max: number }) {
  const [text, setText] = useState("");
  const toast = useToast();

  /** Adds every address in `raw` (comma, space, semicolon or new line between them). */
  const add = (raw: string) => {
    const parts = raw.split(/[\s,;]+/).map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return;
    const bad = parts.filter((p) => !isEmail(p));
    const have = new Set(value.map((r) => r.email.toLowerCase()));
    const fresh: Recipient[] = [];
    for (const p of parts.filter(isEmail)) {
      if (have.has(p.toLowerCase())) continue;
      have.add(p.toLowerCase());
      fresh.push({ email: p, name: "" });
    }
    if (fresh.length) onChange([...value, ...fresh]);
    if (bad.length) toast(tr("Not an email address: {0}{1}", bad.slice(0, 3).join(", "), bad.length > 3 ? "…" : ""), "error");
    setText(bad.join(", "));
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(text);
    } else if (e.key === "Backspace" && !text && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text");
    if (/[\s,;]/.test(pasted.trim())) {
      e.preventDefault();
      add(`${text} ${pasted}`);
    }
  };

  return (
    <div className={`flex min-h-[3rem] flex-wrap items-center gap-1.5 rounded-xl border bg-ink px-2.5 py-2 focus-within:border-aq ${value.length > max ? "border-rose-400/60" : "border-ink-line"}`}>
      {value.map((r) => (
        <span key={r.email} className="inline-flex max-w-full items-center gap-1 rounded-full border border-aq/30 bg-aq/10 py-1 pe-1 ps-3 text-xs font-semibold text-aq-light" title={r.email} dir="ltr">
          <span className="truncate">{r.name ? `${r.name} · ${r.email}` : r.email}</span>
          <button onClick={() => onChange(value.filter((x) => x.email !== r.email))} className="-my-1 grid h-10 w-10 shrink-0 place-items-center rounded-full sm:my-0 sm:h-5 sm:w-5 hover:bg-white/10" aria-label={tr("Remove {0}", r.email)}>
            <X size={12} />
          </button>
        </span>
      ))}
      <input
        className="min-w-[10rem] flex-1 bg-transparent px-1.5 py-1 text-base text-white sm:text-sm placeholder:text-mute/60 focus:outline-none"
        placeholder={value.length ? tr("Add another…") : tr("name@example.com, then Enter")}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKey}
        onPaste={onPaste}
        onBlur={() => text.trim() && add(text)}
        inputMode="email"
        autoComplete="off"
        dir="ltr"
      />
    </div>
  );
}

function LeadPicker({ open, onClose, leads, chosen, onAdd }: { open: boolean; onClose: () => void; leads: EmailLead[] | null; chosen: Recipient[]; onAdd: (r: Recipient[]) => void }) {
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (open) {
      setQ("");
      setPicked(new Set());
    }
  }, [open]);
  const already = useMemo(() => new Set(chosen.map((r) => r.email.toLowerCase())), [chosen]);
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (leads ?? []).filter((l) => !n || [l.name, l.email, l.service].some((v) => v.toLowerCase().includes(n)));
  }, [leads, q]);
  const toggle = (id: number) =>
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const selectable = list.filter((l) => !already.has(l.email.toLowerCase()));
  const allOn = selectable.length > 0 && selectable.every((l) => picked.has(l.id));

  return (
    <Modal open={open} onClose={onClose} title={tr("Pick from Leads")} wide>
      <div className="space-y-3">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input className="input ps-10" placeholder={tr("Search name, email, service…")} value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
        </div>
        {!leads ? (
          <Skeleton className="h-40" />
        ) : list.length === 0 ? (
          <Empty icon={Users} title={leads.length ? tr("No leads match") : tr("No leads with an email yet")} text={leads.length ? tr("Try another search.") : tr("Leads who type an email in the quote form show up here.")} />
        ) : (
          <>
            <label className="flex min-h-10 items-center gap-3 px-1 sm:min-h-0 text-xs font-bold text-mute">
              <input
                type="checkbox"
                className="h-4 w-4 accent-aq"
                checked={allOn}
                onChange={() => setPicked((s) => (allOn ? new Set([...s].filter((id) => !selectable.some((l) => l.id === id))) : new Set([...s, ...selectable.map((l) => l.id)])))}
              />{trx("Select all {0} shown", selectable.length)}</label>
            <ul className="max-h-[50dvh] divide-y divide-ink-line/60 overflow-y-auto rounded-xl border border-ink-line">
              {list.map((l) => {
                const added = already.has(l.email.toLowerCase());
                return (
                  <li key={l.id}>
                    <label className={`flex items-center gap-3 px-3 py-2.5 ${added ? "opacity-50" : "cursor-pointer hover:bg-white/[0.03]"}`}>
                      <input type="checkbox" className="h-4 w-4 shrink-0 accent-aq" disabled={added} checked={added || picked.has(l.id)} onChange={() => toggle(l.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-left text-sm font-semibold" dir="auto">{l.name}</span>
                        <span className="block truncate text-xs text-mute" dir="ltr">
                          {l.email}
                        </span>
                      </span>
                      <span className="hidden min-w-0 max-w-[40%] text-end sm:block">
                        <span className="block truncate text-xs text-[#c9d7ea]">{l.service || tr("General enquiry")}</span>
                        <span className="block text-[12px] sm:text-[11px] text-mute">
                          {l.lang === "ar" ? tr("Arabic") : tr("English")} · {added ? tr("added") : ago(l.created_at)}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <button className="btn-ghost px-4 py-2.5 text-xs" onClick={onClose}>{tr("Cancel")}</button>
          <button
            className="btn-primary px-4 py-2.5 text-xs"
            disabled={!picked.size}
            onClick={() => {
              onAdd((leads ?? []).filter((l) => picked.has(l.id)).map((l) => ({ email: l.email, name: l.name, leadId: l.id })));
              onClose();
            }}
          >
            <UserPlus size={15} />{" "}{trx("Add {0} {1}", picked.size || "", picked.size === 1 ? tr("lead") : tr("leads"))}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------- compose ----------------
function Compose({ setup, leadId }: { setup: Setup; leadId?: string }) {
  const toast = useToast();
  const { run, busy } = useAction();
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [lang, setLang] = useState<Lang>("en");
  const [template, setTemplate] = useState("blank");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [leads, setLeads] = useState<EmailLead[] | null>(null);
  const [picker, setPicker] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [preview, setPreview] = useState("");
  const [previewSubject, setPreviewSubject] = useState("");
  const [previewErr, setPreviewErr] = useState("");
  const startedFromLead = useRef(false);

  useEffect(() => {
    api<Json[]>("/leads")
      .then((rows) => setLeads(toEmailLeads(rows)))
      .catch(() => setLeads([]));
  }, []);

  const applyTemplate = useCallback(
    (id: string, l: Lang) => {
      const t = setup.templates[id];
      if (!t) return;
      setTemplate(id);
      setSubject(t[l].subject);
      setBody(t[l].body);
    },
    [setup.templates],
  );

  // ?lead=ID from the Leads page: that lead, in their language, with the follow-up template
  useEffect(() => {
    if (!leadId || !leads || startedFromLead.current) return;
    startedFromLead.current = true;
    const lead = leads.find((l) => l.id === Number(leadId));
    if (!lead) {
      toast(tr("That lead has no email address."), "error");
      return;
    }
    setRecipients([{ email: lead.email, name: lead.name, leadId: lead.id }]);
    setLang(lead.lang);
    applyTemplate("followup", lead.lang);
  }, [leadId, leads, applyTemplate, toast]);

  // switching language swaps the preset text, unless it was edited
  const changeLang = (next: Lang) => {
    const t = setup.templates[template];
    if (t && subject === t[lang].subject && body === t[lang].body) {
      setSubject(t[next].subject);
      setBody(t[next].body);
    }
    setLang(next);
  };
  const changeTemplate = (id: string) => {
    const t = setup.templates[template];
    const edited = (subject || body) && !(t && subject === t[lang].subject && body === t[lang].body);
    if (edited && !confirm(tr("Replace what you wrote with this template?"))) return;
    applyTemplate(id, lang);
  };

  // live preview, with the first recipient's name and service
  const first = recipients[0];
  const firstService = first?.leadId ? leads?.find((l) => l.id === first.leadId)?.service ?? "" : "";
  useEffect(() => {
    if (!subject.trim() || !body.trim()) {
      setPreview("");
      setPreviewSubject("");
      setPreviewErr("");
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      api<{ html: string; subject: string }>("/email/preview", { ...send("POST", { subject, body, lang, name: first?.name ?? "", service: firstService }), signal: ctrl.signal })
        .then((r) => {
          setPreview(r.html);
          setPreviewSubject(r.subject);
          setPreviewErr("");
        })
        .catch((e) => !ctrl.signal.aborted && setPreviewErr(e instanceof Error ? e.message : tr("Preview failed")));
    }, 400);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [subject, body, lang, first?.name, firstService]);

  const tooMany = recipients.length > setup.maxRecipients;
  const formError =
    !subject.trim() ? tr("Write a subject.") : subject.length > SUBJECT_MAX ? tr("Subject is over {0} characters.", SUBJECT_MAX) : !body.trim() ? tr("Write a message.") : body.length > BODY_MAX ? tr("Message is over {0} characters.", BODY_MAX.toLocaleString()) : "";
  const canSend = setup.mailEnabled && !formError && recipients.length > 0 && !tooMany;

  const sendTest = () =>
    run(async () => {
      const r = await api<{ to: string }>("/email/test", send("POST", { subject, body, lang, name: first?.name ?? "" }));
      toast(tr("Test sent to {0}", r.to));
    });
  const sendAll = () =>
    run(async () => {
      const r = await api<{ queued: number; skipped: string[] }>("/email/send", send("POST", { recipients, subject, body, lang, template }));
      setConfirming(false);
      toast(tr("Sending to {0} {1}. Follow it in History.", r.queued, r.queued === 1 ? tr("person") : tr("people")));
      if (r.skipped.length) toast(tr("Skipped: {0}", r.skipped.join(", ")), "error");
      setRecipients([]);
    });

  const dir = lang === "ar" ? "rtl" : "ltr";
  const seconds = Math.ceil(recipients.length * 1.5);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Panel title={tr("Compose")}>
        <div className="space-y-4">
          <div data-tour="email-to"><Field label={tr("To")} hint={tooMany ? <span className="text-rose-300">{trx("At most {0} people per send.", setup.maxRecipients)}</span> : tr("Type an address and press Enter or comma. Each person gets their own copy.")}>
            <RecipientInput value={recipients} onChange={setRecipients} max={setup.maxRecipients} />
          </Field></div>
          <div className="flex flex-wrap items-center gap-2">
            <button className="btn-ghost px-3.5 py-2 text-xs" onClick={() => setPicker(true)}>
              <Users size={15} />{" "}{tr("Pick from Leads")}</button>
            {recipients.length > 0 && (
              <button className="min-h-10 rounded-xl px-3 py-2 text-xs font-bold text-mute hover:text-white sm:min-h-0" onClick={() => setRecipients([])}>{tr("Clear all")}</button>
            )}
            <span className={`ms-auto rounded-full border px-3 py-1 text-xs font-bold tabular-nums ${tooMany ? "border-rose-400/50 text-rose-300" : "border-ink-line text-mute"}`}>
              {trx("{0} / {1} recipients", recipients.length, setup.maxRecipients)}</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
            <Field label={tr("Language")}>
              <Segmented<Lang>
                value={lang}
                onChange={changeLang}
                options={[
                  { id: "en", label: "EN" },
                  { id: "ar", label: "AR" },
                ]}
              />
            </Field>
            <Field label={tr("Template")}>
              <Select className="input py-2.5" value={template} onChange={changeTemplate} options={Object.entries(setup.templates).map(([id, t]) => ({ value: id, label: tr(t.label) }))} />
            </Field>
          </div>

          <Field label={tr("Subject")} hint={<span className="tabular-nums">{subject.length} / {SUBJECT_MAX}</span>}>
            <input className="input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={SUBJECT_MAX} dir={dir} placeholder={lang === "ar" ? "عنوان الإيميل" : tr("Email subject")} />
          </Field>
          <Field
            label={tr("Message")}
            hint={
              <>{trx("Plain text: line breaks are kept. {0} becomes each person's first name and {1} the service from their lead.", <code className="text-aq-light">{"{{name}}"}</code>, <code className="text-aq-light">{"{{service}}"}</code>)}</>
            }
          >
            <textarea className="input min-h-[14rem] leading-relaxed" rows={10} value={body} onChange={(e) => setBody(e.target.value)} maxLength={BODY_MAX} dir={dir} placeholder={lang === "ar" ? "اكتب رسالتك هون…" : tr("Write your message…")} />
          </Field>

          <div data-tour="email-actions" className="flex flex-col-reverse gap-2 border-t border-ink-line/70 pt-4 sm:flex-row sm:items-center">
            <button className="btn-ghost px-4 py-2.5 text-xs" disabled={busy || !setup.mailEnabled || !!formError} onClick={sendTest} title={tr("Sends one copy to {0}", setup.team)}>
              <FlaskConical size={15} />{" "}{tr("Send test to me")}</button>
            {formError && (subject || body) && <p className="text-xs text-mute sm:ms-2">{formError}</p>}
            <button className="btn-primary px-5 py-2.5 sm:ms-auto" disabled={busy || !canSend} onClick={() => setConfirming(true)}>
              <Send size={15} />{" "}{trx("Send to {0} {1}", recipients.length, recipients.length === 1 ? tr("person") : tr("people"))}
            </button>
          </div>
        </div>
      </Panel>

      <Panel
        tour="email-preview"
        title={tr("Preview")}
        action={<span className="truncate text-xs text-mute">{first ? tr("As {0} sees it", first.name || first.email) : tr("Add a recipient to preview their name")}</span>}
        pad={false}
        className="xl:sticky xl:top-24 xl:self-start"
      >
        {preview ? (
          <iframe title={tr("Email preview")} srcDoc={preview} sandbox="" className="block h-[70dvh] min-h-[420px] w-full rounded-b-2xl bg-[#050b18]" />
        ) : (
          <Empty icon={Mail} title={previewErr || tr("Nothing to preview yet")} text={previewErr ? undefined : tr("Pick a template or write a subject and a message.")} />
        )}
      </Panel>

      <LeadPicker
        open={picker}
        onClose={() => setPicker(false)}
        leads={leads}
        chosen={recipients}
        onAdd={(rs) => {
          const have = new Set(recipients.map((r) => r.email.toLowerCase()));
          setRecipients([...recipients, ...rs.filter((r) => !have.has(r.email.toLowerCase()))]);
        }}
      />

      <Modal open={confirming} onClose={() => !busy && setConfirming(false)} title={tr("Send this email?")}>
        <div className="space-y-4 text-sm">
          <p>
            {trx("{0} {1} will each get their own copy of:", <b>{recipients.length}</b>, recipients.length === 1 ? tr("person") : tr("people"))}</p>
          <p className="rounded-xl border border-ink-line bg-ink/60 p-3 font-semibold" dir={dir}>
            {previewSubject || subject}
          </p>
          {/\{\{\s*(name|service)\s*\}\}/i.test(subject) && first && (
            <p className="-mt-2 text-xs text-mute">{trx("As {0} will see it. Each person gets their own name{1}.", first.name || first.email, /service/i.test(subject) ? tr(" and service") : "")}</p>
          )}
          <ul className="max-h-40 space-y-1 overflow-y-auto text-xs text-mute" dir="ltr">
            {recipients.map((r) => (
              <li key={r.email} className="truncate">
                {r.name ? `${r.name} · ` : ""}
                {r.email}
              </li>
            ))}
          </ul>
          <p className="text-xs text-mute">{trx("They go out one by one, about {0} in all. This can't be undone.", seconds < 60 ? tr("{0} seconds", seconds) : tr("{0} minutes", Math.ceil(seconds / 60)))}</p>
          <div className="flex justify-end gap-2">
            <button className="btn-ghost px-4 py-2.5 text-xs" disabled={busy} onClick={() => setConfirming(false)}>{tr("Cancel")}</button>
            <button className="btn-primary px-5 py-2.5" disabled={busy} onClick={sendAll}>
              <Send size={15} /> {busy ? tr("Sending…") : tr("Send now")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

// ---------------- history ----------------
function StatusBadge({ status, error }: { status: string; error?: string }) {
  const ok = status === "sent";
  return (
    <span
      title={!ok && error ? error : undefined}
      className={`inline-flex shrink-0 rounded-full border px-2.5 py-0.5 text-[12px] sm:text-[11px] font-bold ${ok ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300" : "cursor-help border-rose-400/40 bg-rose-500/15 text-rose-300"}`}
    >
      {ok ? tr("Sent") : tr("Failed")}
    </span>
  );
}

function History() {
  const [q, setQ] = useState("");
  const [needle, setNeedle] = useState("");
  const [status, setStatus] = useState<"all" | "sent" | "failed">("all");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Json[]; total: number; pages: number } | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [detail, setDetail] = useState<Json | null>(null);
  const { run } = useAction();

  useEffect(() => {
    const t = setTimeout(() => {
      setNeedle(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    const p = new URLSearchParams({ page: String(page) });
    if (needle) p.set("q", needle);
    if (status !== "all") p.set("status", status);
    return api<{ items: Json[]; total: number; pages: number }>(`/emails?${p}`).then(setData);
  }, [page, needle, status]);

  useEffect(() => {
    run(load);
    // emails from a recent send keep arriving for a while
    const t = setInterval(() => document.visibilityState === "visible" && load().catch(() => null), 6000);
    return () => clearInterval(t);
  }, [load, run]);

  useEffect(() => {
    setDetail(null);
    if (openId !== null) run(() => api<Json>(`/emails/${openId}`).then(setDetail));
  }, [openId, run]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input className="input ps-10" placeholder={tr("Search address or subject…")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Segmented
          value={status}
          onChange={(v) => {
            setStatus(v);
            setPage(1);
          }}
          options={[
            { id: "all", label: tr("All") },
            { id: "sent", label: tr("Sent") },
            { id: "failed", label: tr("Failed") },
          ]}
        />
      </div>

      <Panel pad={false}>
        {!data ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : data.items.length === 0 ? (
          <Empty icon={Mail} title={needle || status !== "all" ? tr("No emails match") : tr("No emails sent yet")} text={needle || status !== "all" ? tr("Try another search or filter.") : tr("Emails you send from Compose show up here, one row per person.")} />
        ) : (
          <>
            <div className="hidden grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.4fr)_5rem] gap-4 border-b border-ink-line/70 px-5 py-2.5 text-[12px] sm:text-[11px] font-bold uppercase tracking-wider text-mute md:grid">
              <span>{tr("Date")}</span>
              <span>{tr("To")}</span>
              <span>{tr("Subject")}</span>
              <span className="text-end">{tr("Status")}</span>
            </div>
            <ul className="divide-y divide-ink-line/60">
              {data.items.map((r) => (
                <li key={r.id}>
                  <button
                    onClick={() => setOpenId(r.id)}
                    className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0.5 px-4 py-3 text-start transition hover:bg-white/[0.03] md:grid-cols-[9rem_minmax(0,1fr)_minmax(0,1.4fr)_5rem] md:gap-4 md:px-5"
                  >
                    <span className="order-3 col-span-2 text-xs text-mute md:order-none md:col-span-1" title={fmt(r.created_at)}>
                      {ago(r.created_at)}
                    </span>
                    <span className="order-1 min-w-0 md:order-none">
                      <span className="block truncate text-sm font-semibold" dir="ltr">
                        {r.to_addr}
                      </span>
                      {r.to_name && <span className="hidden truncate text-xs text-mute md:block">{r.to_name}</span>}
                    </span>
                    <span className="order-4 col-span-2 truncate text-sm text-[#c9d7ea] md:order-none md:col-span-1" dir="auto">
                      {r.subject}
                    </span>
                    <span className="order-2 justify-self-end md:order-none">
                      <StatusBadge status={r.status} error={r.error} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {data.pages > 1 && (
              <footer className="flex items-center justify-between gap-3 border-t border-ink-line/70 px-4 py-3 text-xs text-mute sm:px-5">
                <span className="tabular-nums">{trx("Page {0} of {1} · {2} emails", page, data.pages, data.total)}</span>
                <span className="flex gap-2">
                  <button className="btn-ghost px-3 py-2 text-xs" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label={tr("Previous page")}>
                    <ChevronLeft size={15} />
                  </button>
                  <button className="btn-ghost px-3 py-2 text-xs" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} aria-label={tr("Next page")}>
                    <ChevronRight size={15} />
                  </button>
                </span>
              </footer>
            )}
          </>
        )}
      </Panel>

      <Modal open={openId !== null} onClose={() => setOpenId(null)} title={tr("Email")} wide>
        {!detail ? (
          <Skeleton className="h-64" />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="break-words font-bold" dir="auto">
                  {detail.subject}
                </p>
                <p className="mt-0.5 break-all text-sm text-aq-light" dir="ltr">
                  {detail.to_name ? `${detail.to_name} · ` : ""}
                  {detail.to_addr}
                </p>
                <p className="mt-0.5 text-xs text-mute">
                  {fmt(detail.created_at)} · {detail.lang === "ar" ? tr("Arabic") : tr("English")}
                  {detail.template ? ` · ${detail.template}` : ""}
                </p>
              </div>
              <StatusBadge status={detail.status} error={detail.error} />
            </div>
            {detail.status === "failed" && detail.error && (
              <p className="flex items-start gap-2 rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                <TriangleAlert size={15} className="mt-px shrink-0" /> <span className="break-words">{detail.error}</span>
              </p>
            )}
            <iframe title={tr("Sent email")} srcDoc={detail.html} sandbox="" className="block h-[65dvh] w-full rounded-xl border border-ink-line bg-[#050b18]" />
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------- page ----------------
export function Email({ leadId }: { leadId?: string }) {
  const [tab, setTab] = useState<"compose" | "history">("compose");
  const [setup, setSetup] = useState<Setup | null>(null);
  const { run } = useAction();

  useEffect(() => {
    run(() => api<Setup>("/email/templates").then(setSetup));
  }, [run]);

  return (
    <div className="space-y-4">
      <div data-tour="email-tabs" className="w-fit">
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { id: "compose", label: tr("Compose") },
          { id: "history", label: tr("History") },
        ]}
      />
      </div>

      {setup && !setup.mailEnabled && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-sm text-amber-100">
          <TriangleAlert size={18} className="mt-0.5 shrink-0 text-amber-300" />
          <div>
            <p className="font-bold">{tr("Email is off on the server")}</p>
            <p className="mt-0.5 text-amber-100/80">{trx("Set {0} and {1} in the server's environment variables (Coolify), then redeploy. You can still write and preview emails, but nothing can be sent until then.", <code className="font-bold">SMTP_USER</code>, <code className="font-bold">SMTP_PASS</code>)}</p>
          </div>
        </div>
      )}

      {/* both stay mounted so a draft survives a look at History */}
      <div className={tab === "compose" ? "" : "hidden"}>{setup ? <Compose setup={setup} leadId={leadId} /> : <Skeleton className="h-96" />}</div>
      {tab === "history" && <History />}
    </div>
  );
}
