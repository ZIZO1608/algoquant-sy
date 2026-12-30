import { Copy, Download, ExternalLink, Inbox, Mail, Search, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Empty, Field, Modal, Panel, Segmented, Skeleton, useAction, useToast } from "./kit";
import { downloadExcel } from "./excel";
import { ago, api, contactLinks, emailOf, fmt, LEAD_STATUSES, send, statusOf, type Json } from "./lib";
import { useRole, type Go } from "./nav";
import { tr, trx } from "./tr";

function parseDetails(raw?: string): { q: string; a: string }[] {
  try {
    const rows = JSON.parse(raw || "[]");
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function LeadDetail({ lead, onChanged, onDeleted, onEmail }: { lead: Json; onChanged: (patch: Json) => void; onDeleted: () => void; onEmail: () => void }) {
  const toast = useToast();
  const { run, busy } = useAction();
  const [notes, setNotes] = useState(lead.notes || "");
  useEffect(() => setNotes(lead.notes || ""), [lead.id, lead.notes]);
  const details = parseDetails(lead.details);

  const setStatus = (status: string) =>
    run(async () => {
      await api(`/leads/${lead.id}`, send("PATCH", { status }));
      onChanged({ status });
    }, tr("Marked as {0}", statusOf(status).label));
  const saveNotes = () =>
    run(async () => {
      await api(`/leads/${lead.id}`, send("PATCH", { notes }));
      onChanged({ notes });
    }, tr("Notes saved"));
  const del = () => {
    if (!confirm(tr("Delete the lead from {0} permanently?", lead.name))) return;
    run(async () => {
      await api(`/leads/${lead.id}`, send("DELETE"));
      onDeleted();
    }, tr("Lead deleted"));
  };

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-aq/15 text-lg font-bold text-aq-light">{lead.name.slice(0, 1).toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold">{lead.name}</p>
          <p className="break-all text-sm text-aq-light" dir="ltr">
            {lead.contact}
          </p>
          <p className="mt-0.5 text-xs text-mute">
            {trx("{0} · {1} site · {2}", fmt(lead.created_at), lead.site === "trading" ? tr("Trading") : tr("AI"), lead.lang === "ar" ? tr("Arabic") : tr("English"))}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {emailOf(lead.contact) && (
          <button className="btn-primary px-3 py-2 text-xs" onClick={onEmail}>
            <Mail size={14} />{" "}{tr("Email")}</button>
        )}
        {contactLinks(lead.contact).map((l) => (
          <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className="btn-ghost px-3 py-2 text-xs">
            <ExternalLink size={14} /> {l.label}
          </a>
        ))}
        <button
          className="btn-ghost px-3 py-2 text-xs"
          onClick={() => navigator.clipboard.writeText(lead.contact).then(() => toast(tr("Contact copied")))}
        >
          <Copy size={14} />{" "}{tr("Copy")}</button>
      </div>

      <Field label={tr("Status")}>
        <div className="flex flex-wrap gap-2">
          {LEAD_STATUSES.map((s) => (
            <button
              key={s.id}
              disabled={busy}
              onClick={() => setStatus(s.id)}
              className={`min-h-10 rounded-full border px-3.5 py-1.5 text-xs font-bold transition sm:min-h-0 sm:px-3 ${lead.status === s.id ? s.tone + " ring-2 ring-aq/30" : "border-ink-line text-mute hover:text-white"}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </Field>

      {lead.service && (
        <Field label={tr("Service")}>
          <p className="text-sm">{lead.service}</p>
        </Field>
      )}

      {details.length > 0 && (
        <Field label={tr("Quote answers")}>
          <dl className="grid gap-x-4 gap-y-2 rounded-xl border border-ink-line bg-ink/60 p-3 text-sm sm:grid-cols-[minmax(0,12rem)_1fr]">
            {details.map((d, i) => (
              <div key={i} className="contents">
                <dt className="text-left text-mute" dir="auto">{d.q}</dt>
                <dd className="whitespace-pre-wrap text-left text-[#c9d7ea]" dir="auto">{d.a}</dd>
              </div>
            ))}
          </dl>
        </Field>
      )}

      {lead.message && (
        <Field label={tr("Message")}>
          <p className="whitespace-pre-wrap rounded-xl border border-ink-line bg-ink/60 p-3 text-left text-sm text-[#c9d7ea]" dir="auto">{lead.message}</p>
        </Field>
      )}

      <Field label={tr("Private notes")} hint={tr("Only visible here. Call outcomes, budget, next step…")}>
        <textarea className="input text-left" dir="auto" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={tr("Add a note")} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary px-4 py-2.5" disabled={busy || notes === (lead.notes || "")} onClick={saveNotes}>{tr("Save notes")}</button>
        <button className="ms-auto inline-flex min-h-10 items-center sm:min-h-0 gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/10" onClick={del}>
          <Trash2 size={14} />{" "}{tr("Delete lead")}</button>
      </div>
    </div>
  );
}

export function Leads({ openId, initialStatus, onCount, go }: { openId?: string; initialStatus?: string; onCount: () => void; go: Go }) {
  const [rows, setRows] = useState<Json[] | null>(null);
  const [q, setQ] = useState("");
  // ?status=new comes from the "leads waiting" reminder
  const [status, setStatus] = useState<string>(() => (initialStatus && LEAD_STATUSES.some((s) => s.id === initialStatus) ? initialStatus : "all"));
  const role = useRole();
  const [site, setSite] = useState<string>("all");
  const [open, setOpen] = useState<number | null>(openId ? Number(openId) : null);
  const { run } = useAction();

  const load = useCallback(() => run(() => api<Json[]>("/leads").then(setRows)), [run]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (openId) setOpen(Number(openId));
  }, [openId]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        (status === "all" || r.status === status) &&
        (site === "all" || r.site === site) &&
        (!needle || [r.name, r.contact, r.service, r.message, r.notes, r.details].some((v) => String(v || "").toLowerCase().includes(needle))),
    );
  }, [rows, q, status, site]);

  const count = (id: string) => (rows ?? []).filter((r) => r.status === id).length;
  const current = rows?.find((r) => r.id === open) ?? null;

  const exportExcel = () => {
    const tone: Record<string, [string, string]> = {
      new: ["FFDCEFFF", "FF0566C4"],
      contacted: ["FFEDE7FE", "FF5B21B6"],
      qualified: ["FFFEF3C7", "FF92400E"],
      won: ["FFD1FAE5", "FF065F46"],
      lost: ["FFEEF1F5", "FF64748B"],
    };
    const tally = (key: (r: Json) => string) => {
      const m = new Map<string, number>();
      filtered.forEach((r) => m.set(key(r) || "(none)", (m.get(key(r) || "(none)") ?? 0) + 1));
      return [...m].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n, n / filtered.length] as [string, number, number]);
    };
    const filters = [site === "all" ? tr("All sites") : site === "ai" ? tr("AI site") : tr("Trading site"), status === "all" ? tr("All statuses") : statusOf(status).label, q.trim() && tr("Search \"{0}\"", q.trim())].filter(Boolean);
    const d = new Date();
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const cols3 = [
      { header: "", width: 30 },
      { header: tr("Leads"), width: 12, center: true },
      { header: tr("Share"), width: 12, center: true, numFmt: "0%" },
    ];
    return downloadExcel(
      `algoquant-leads-${day}.xlsx`,
      {
        title: tr("Leads"),
        columns: [
          { header: tr("Date"), width: 20 },
          { header: tr("Name"), width: 22, wrap: true },
          { header: tr("Contact"), width: 24 },
          { header: tr("Service"), width: 24, wrap: true },
          { header: tr("Site"), width: 10 },
          { header: tr("Language"), width: 11 },
          { header: tr("Status"), width: 13, center: true },
          { header: tr("Message"), width: 48, wrap: true },
          { header: tr("Answers"), width: 48, wrap: true },
          { header: tr("Notes"), width: 32, wrap: true },
        ],
        rows: filtered.map((r) => {
          const link = contactLinks(String(r.contact || ""))[0];
          const [fill, color] = tone[r.status] ?? tone.new;
          return [
            new Date(r.created_at),
            r.name,
            link ? { text: r.contact, link: link.href } : r.contact,
            r.service,
            r.site === "trading" ? tr("Trading") : tr("AI"),
            r.lang === "ar" ? tr("Arabic") : tr("English"),
            { text: statusOf(r.status).label, fill, color },
            r.message,
            parseDetails(r.details).map((d) => `${d.q}: ${d.a}`).join("\n"),
            r.notes || "",
          ];
        }),
      },
      tr("Exported {0}  ·  {1} lead{2}  ·  {3}", fmt(new Date().toISOString()), filtered.length, filtered.length === 1 ? "" : "s", filters.join("  ·  ")),
      [
        { title: tr("By status"), columns: [{ ...cols3[0], header: tr("Status") }, cols3[1], cols3[2]], rows: tally((r) => statusOf(r.status).label) },
        { title: tr("By site"), columns: [{ ...cols3[0], header: tr("Site") }, cols3[1], cols3[2]], rows: tally((r) => (r.site === "trading" ? tr("Trading") : tr("AI"))) },
        { title: tr("By service"), columns: [{ ...cols3[0], header: tr("Service") }, cols3[1], cols3[2]], rows: tally((r) => r.service) },
      ],
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div data-tour="leads-search" className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-mute" />
          <input className="input ps-10" placeholder={tr("Search name, contact, service, notes…")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {role === "owner" && (
          <Segmented
            value={site}
            onChange={setSite}
            options={[
              { id: "all", label: tr("All sites") },
              { id: "ai", label: tr("AI") },
              { id: "trading", label: tr("Trading") },
            ]}
          />
        )}
        <button data-tour="leads-export" className="btn-ghost px-4 py-2.5 text-xs" onClick={exportExcel} disabled={!filtered.length}>
          <Download size={15} />{" "}{tr("Export Excel")}</button>
      </div>

      <div data-tour="leads-status" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {[{ id: "all", label: tr("All"), tone: "" }, ...LEAD_STATUSES].map((s) => {
          const n = s.id === "all" ? rows?.length ?? 0 : count(s.id);
          const on = status === s.id;
          return (
            <button
              key={s.id}
              onClick={() => setStatus(s.id)}
              className={`inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 sm:min-h-0 text-xs font-bold transition ${on ? "border-aq bg-aq/15 text-white" : "border-ink-line text-mute hover:text-white"}`}
            >
              {s.label}
              <span className={`rounded-md px-1.5 py-0.5 text-[12px] sm:text-[10px] tabular-nums ${on ? "bg-aq-strong text-white" : "bg-white/5"}`}>{n}</span>
            </button>
          );
        })}
      </div>

      <Panel pad={false} tour="leads-list">
        {!rows ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }, (_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Empty icon={Inbox} title={rows.length ? tr("No leads match") : tr("No leads yet")} text={rows.length ? tr("Try another search or filter.") : tr("Quote requests from the AI site land here, and you get a phone alert for each one.")} />
        ) : (
          <ul className="divide-y divide-ink-line/60">
            {filtered.map((r) => {
              const st = statusOf(r.status);
              return (
                <li key={r.id} className="flex items-center">
                  <button onClick={() => setOpen(r.id)} className="grid min-w-0 flex-1 grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3 text-start transition hover:bg-white/[0.03] sm:grid-cols-[auto_minmax(0,1.3fr)_minmax(0,1fr)_auto_auto] sm:px-5">
                    <span className="relative grid h-10 w-10 place-items-center rounded-full bg-aq/15 font-bold text-aq-light">
                      {r.name.slice(0, 1).toUpperCase()}
                      {r.status === "new" && <span className="absolute -end-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-ink-3 bg-aq" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-left text-sm font-semibold" dir="auto">{r.name}</span>
                      <span className="block truncate text-xs text-mute" dir="ltr">
                        {r.contact}
                      </span>
                    </span>
                    <span className="hidden min-w-0 sm:block">
                      <span className="block truncate text-left text-sm text-[#c9d7ea]" dir="auto">{r.service || tr("General enquiry")}</span>
                      <span className="block text-xs text-mute">{r.site === "trading" ? tr("Trading") : tr("AI")} · {r.lang === "ar" ? tr("Arabic") : tr("English")}</span>
                    </span>
                    <span className={`justify-self-end rounded-full border px-2.5 py-0.5 text-[12px] sm:text-[11px] font-bold ${st.tone}`}>{st.label}</span>
                    <span className="hidden w-24 text-end text-xs text-mute sm:block">{ago(r.created_at)}</span>
                  </button>
                  {emailOf(r.contact) ? (
                    <button
                      onClick={() => go("email", { lead: String(r.id) })}
                      className="me-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 transition hover:bg-aq/10 hover:text-aq-light sm:me-3"
                      aria-label={tr("Email {0}", r.name)}
                      title={tr("Email")}
                    >
                      <Mail size={16} />
                    </button>
                  ) : (
                    <span className="me-2 w-10 shrink-0 sm:me-3 sm:w-9" />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Modal open={!!current} onClose={() => setOpen(null)} title={tr("Lead")} wide>
        {current && (
          <LeadDetail
            lead={current}
            onChanged={(patch) => {
              setRows((rs) => rs?.map((r) => (r.id === current.id ? { ...r, ...patch } : r)) ?? null);
              onCount();
            }}
            onEmail={() => go("email", { lead: String(current.id) })}
            onDeleted={() => {
              setRows((rs) => rs?.filter((r) => r.id !== current.id) ?? null);
              setOpen(null);
              onCount();
            }}
          />
        )}
      </Modal>
    </div>
  );
}
