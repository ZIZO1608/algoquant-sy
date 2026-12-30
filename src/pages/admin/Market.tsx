import { FlaskConical, NotebookPen, Pencil, Plus, RefreshCw, Save, Sparkles, Target, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { MarketIcon } from "../../components/MarketIcon";
import { Select } from "../../components/Select";
import { Empty, Field, Modal, Panel, Skeleton, Toggle, useAction } from "./kit";
import { ago, api, fmt, send, type Json } from "./lib";
import type { Go } from "./nav";
import { tr, trx } from "./tr";

// What the trading site tells visitors about the market: opportunities, the market view, and extra indicators.
const px = (v: number | null) => (v == null ? "–" : v.toLocaleString("en-US", { maximumFractionDigits: v < 10 ? 5 : 2 }));
const small = "btn-ghost h-10 px-3 text-xs";
const OPP: Record<string, string> = { draft: tr("Waiting for you"), open: tr("Open"), target: tr("Reached target"), stop: tr("Hit stop"), expired: tr("Time ran out"), closed: tr("Closed"), hidden: tr("Discarded") };

export function Opportunities({ go }: { go: Go }) {
  const [d, setD] = useState<Json | null>(null);
  const [form, setForm] = useState<Json | null>(null);
  const [note, setNote] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const load = useCallback(() => run(() => api<Json>("/opportunities").then(setD)), [run]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!d?.running) return;
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [d?.running, load]);
  if (!d) return <Skeleton className="h-96" />;
  const act = (id: number, body: object, ok: string) => run(() => api(`/opportunities/${id}`, send("PATCH", body)), ok).then(load);
  const create = (e: FormEvent) => {
    e.preventDefault();
    run(() => api("/opportunities", send("POST", form)), tr("Opportunity added")).then((r) => {
      if (!r) return;
      setForm(null);
      load();
    });
  };
  const set = (k: string) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const last = form && d.markets.find((m: Json) => m.id === form.symbol)?.last;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 basis-60 text-sm text-mute">{trx("The site checks 11 markets every hour. {0}", d.running ? tr("Checking now…") : d.updatedAt ? tr("Last check {0}.", ago(d.updatedAt)) : tr("No check yet."))}{" "}
          <button className="font-bold text-aq-light" onClick={() => go("settings")}>{tr("Publish by itself or after your approval")}</button>
        </p>
        <button data-tour="opps-check" className={small} disabled={busy || d.running} onClick={() => run(() => api("/opportunities/refresh", send("POST")), tr("Checking the markets")).then(load)}><RefreshCw size={15} />{" "}{tr("Check now")}</button>
        <button data-tour="opps-add" className="btn-primary" onClick={() => setForm({ symbol: "XAUUSD", tf: "H4", side: "buy", entry: "", stop: "", target: "", note_en: "", note_ar: "", notify: false })}><Plus size={16} />{" "}{tr("Add your own")}</button>
      </div>
      {!d.items.length ? (
        <div className="rounded-2xl border border-dashed border-ink-line"><Empty icon={Target} title={tr("No opportunities yet")} text={tr("They appear when several profitable indicators agree, or when you add one.")} /></div>
      ) : (
        <ul data-tour="opps-list" className="divide-y divide-ink-line overflow-hidden rounded-2xl border border-ink-line bg-ink-3/80">
          {d.items.map((o: Json) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5 text-sm">
              <span className="min-w-0 flex-1 basis-52">
                <b>{o.symbol}</b> {o.tf} <b className={o.side === 1 ? "text-emerald-300" : "text-rose-300"}>{o.side === 1 ? tr("Buy") : tr("Sell")}</b>
                <span className="block text-xs text-mute">{o.source === "admin" ? tr("Added by you") : tr("{0} of {1} indicators agree", o.agree, o.total)} · {fmt(o.opened_at)}</span>
              </span>
              <span className="text-xs tabular-nums text-mute">{trx("Entry {0} · Stop {1} · Target {2}", px(o.entry), px(o.stop), px(o.target))}</span>
              <span className={`text-xs font-bold ${o.status === "draft" ? "text-amber-300" : o.status === "target" ? "text-emerald-300" : o.status === "stop" ? "text-rose-300" : "text-mute"}`}>
                {OPP[o.status]} {o.result_pct != null && `${o.result_pct > 0 ? "+" : ""}${o.result_pct}%`}
              </span>
              <span className="flex gap-2">
                {o.status === "draft" && <button className="btn-primary h-10 px-3 text-xs" disabled={busy} onClick={() => act(o.id, { action: "publish" }, tr("Published"))}>{tr("Publish")}</button>}
                {o.status === "draft" && <button className={small} disabled={busy} onClick={() => act(o.id, { action: "discard" }, tr("Discarded"))}>{tr("Discard")}</button>}
                {["draft", "open"].includes(o.status) && <button className={small} onClick={() => setNote({ id: o.id, name: `${o.symbol} ${o.tf}`, note_en: o.note_en, note_ar: o.note_ar })}><NotebookPen size={15} />{" "}{tr("Note")}</button>}
                {o.status === "open" && <button className={small} disabled={busy} onClick={() => confirm(tr("Close {0} at the last price? Its result stays on the site.", o.symbol)) && act(o.id, { action: "close" }, tr("Closed"))}>{tr("Close")}</button>}
              </span>
            </li>
          ))}
        </ul>
      )}

      <Modal open={!!note} onClose={() => setNote(null)} title={tr("Note on {0}", note?.name ?? "")}>
        {note && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); act(note.id, { action: "note", note_en: note.note_en, note_ar: note.note_ar }, tr("Note saved")).then(() => setNote(null)); }}>
            <Field label={tr("English")}><textarea dir="ltr" className="input" rows={3} maxLength={600} value={note.note_en} onChange={(e) => setNote({ ...note, note_en: e.target.value })} /></Field>
            <Field label="عربي"><textarea className="input" dir="rtl" rows={3} maxLength={600} value={note.note_ar} onChange={(e) => setNote({ ...note, note_ar: e.target.value })} /></Field>
            <button className="btn-primary w-full" disabled={busy}><Save size={16} />{" "}{tr("Save note")}</button>
          </form>
        )}
      </Modal>
      <Modal open={!!form} onClose={() => setForm(null)} title={tr("Add an opportunity")}>
        {form && (
          <form className="space-y-4" onSubmit={create}>
            <div className="grid grid-cols-3 gap-3">
              <Field label={tr("Market")}><Select withIcon value={form.symbol} onChange={(value) => set("symbol")({ target: { value } })} options={d.markets.map((m: Json) => ({ value: m.id, label: m.id, icon: <MarketIcon id={m.id} /> }))} /></Field>
              <Field label={tr("Timeframe")}><Select value={form.tf} onChange={(value) => set("tf")({ target: { value } })} options={["H1", "H4", "D1"].map((x) => ({ value: x, label: x }))} /></Field>
              <Field label={tr("Side")}><Select value={form.side} onChange={(value) => set("side")({ target: { value } })} options={[{ value: "buy", label: tr("Buy") }, { value: "sell", label: tr("Sell") }]} /></Field>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {([["entry", tr("Entry")], ["stop", tr("Stop")], ["target", tr("Target")]] as const).map(([k, label]) => <Field key={k} label={label}><input className="input" type="number" step="any" min="0" required value={form[k]} onChange={set(k)} /></Field>)}
            </div>
            {last != null && <p className="text-xs text-mute">{trx("Last price on our feed: {0}", px(last))}</p>}
            <Field label={tr("Note (English)")}><textarea dir="ltr" className="input" rows={2} maxLength={600} value={form.note_en} onChange={set("note_en")} /></Field>
            <Field label="ملاحظة (عربي)"><textarea className="input" dir="rtl" rows={2} maxLength={600} value={form.note_ar} onChange={set("note_ar")} /></Field>
            <Toggle checked={form.notify} onChange={(v) => setForm({ ...form, notify: v })} label={tr("Notify visitors who follow opportunities")} />
            <button className="btn-primary w-full" disabled={busy}><Plus size={16} />{" "}{tr("Add it to the site")}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function MarketView({ go }: { go: Go }) {
  const [d, setD] = useState<Json | null>(null);
  const [note, setNote] = useState({ text: "", until: "" });
  const [edit, setEdit] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const load = useCallback(() => run(() => api<Json>("/brief").then(setD)), [run]);
  useEffect(() => {
    load();
  }, [load]);
  if (!d) return <Skeleton className="h-96" />;
  const save = (b: Json, body: object, ok: string) => run(() => api(`/brief/${b.id}`, send("PATCH", body)), ok).then(load);
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 basis-60 text-sm text-mute">{tr("Written twice a day (06:00 and 13:00 UTC) from real prices, tested indicators and your notes. The site writes the numbers; the AI adds what your notes say.")}{" "}
            {!d.ai && <>{tr("Notes need an AI key.")}{" "}<button className="font-bold text-aq-light" onClick={() => go("settings")}>{tr("Add the key")}</button></>}
          </p>
          <button data-tour="brief-write" className="btn-primary" disabled={busy || d.writing} onClick={() => run(() => api("/brief/write", send("POST")), tr("New market view ready")).then(load)}><Sparkles size={16} /> {busy ? tr("Writing…") : tr("Write a new one")}</button>
        </div>
        {!d.items.length && <div className="rounded-2xl border border-dashed border-ink-line"><Empty icon={Sparkles} title={tr("Nothing written yet")} text={tr("Press “Write a new one”, or wait for the next run.")} /></div>}
        {d.items.map((b: Json) => (
          <Panel
            key={b.id}
            title={<>{fmt(b.created_at)} <span className={`ms-2 text-xs ${b.status === "draft" ? "text-amber-300" : "text-mute"}`}>{b.status === "draft" ? tr("Draft: visitors don't see it") : tr("Published")}</span></>}
            action={
              <span className="flex gap-2">
                <button className={small} onClick={() => setEdit({ id: b.id, headline: { ...b.body.headline }, summary: { ...b.body.summary } })}><Pencil size={14} />{" "}{tr("Edit")}</button>
                <button className={b.status === "draft" ? "btn-primary h-10 px-3 text-xs" : small} disabled={busy} onClick={() => save(b, { status: b.status === "draft" ? "published" : "draft" }, b.status === "draft" ? tr("Published") : tr("Hidden from the site"))}>{b.status === "draft" ? tr("Publish") : tr("Hide")}</button>
              </span>
            }
          >
            <div className="grid gap-5 text-sm sm:grid-cols-2">
              <div dir="ltr"><p className="font-bold">{b.body.headline.en}</p><p className="mt-1 whitespace-pre-line text-mute">{b.body.summary.en}</p></div>
              <div dir="rtl"><p className="font-bold">{b.body.headline.ar}</p><p className="mt-1 whitespace-pre-line text-mute">{b.body.summary.ar}</p></div>
            </div>
          </Panel>
        ))}
      </div>
      <Panel title={tr("Teach the AI: your notes")} tour="brief-notes">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => api("/brief/notes", send("POST", note)), tr("Saved. The next market view will use it.")).then((r) => { if (r) { setNote({ text: "", until: "" }); load(); } }); }}>
          <Field label={tr("News, levels or your opinion")} hint={tr("Any language. The market view and the Algo chat use it.")}><textarea className="input" dir="auto" rows={4} maxLength={1000} value={note.text} onChange={(e) => setNote({ ...note, text: e.target.value })} placeholder={tr("Fed decision tonight at 18:00 UTC. Careful with gold.")} /></Field>
          <Field label={tr("Use it until")} hint={tr("Empty: until you delete it.")}><input className="input" type="date" value={note.until} onChange={(e) => setNote({ ...note, until: e.target.value })} /></Field>
          <button className="btn-primary w-full" disabled={busy || !note.text.trim()}><Plus size={16} />{" "}{tr("Add note")}</button>
        </form>
        <ul className="mt-5 divide-y divide-ink-line">
          {d.notes.map((n: Json) => (
            <li key={n.id} className="flex items-start gap-2 py-3 text-sm">
              <span className="min-w-0 flex-1"><span className="block whitespace-pre-wrap break-words" dir="auto">{n.text}</span><span className="text-xs text-mute">{n.until ? tr("Until {0}", n.until) : tr("No end date")}</span></span>
              <button aria-label={tr("Delete note")} className="grid h-10 w-10 shrink-0 place-items-center text-mute hover:text-rose-300" onClick={() => run(() => api(`/brief/notes/${n.id}`, send("DELETE")), tr("Note deleted")).then(load)}><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      </Panel>
      <Modal open={!!edit} onClose={() => setEdit(null)} title={tr("Edit the market view")} wide>
        {edit && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save(edit, { headline: edit.headline, summary: edit.summary }, tr("Saved")).then(() => setEdit(null)); }}>
            {(["en", "ar"] as const).map((g) => (
              <div key={g} dir={g === "ar" ? "rtl" : "ltr"} className="space-y-3">
                <Field label={g === "en" ? tr("Headline") : "العنوان"}><input className="input" required maxLength={90} value={edit.headline[g]} onChange={(e) => setEdit({ ...edit, headline: { ...edit.headline, [g]: e.target.value } })} /></Field>
                <Field label={g === "en" ? tr("Text") : "النص"}><textarea className="input" required rows={5} maxLength={700} value={edit.summary[g]} onChange={(e) => setEdit({ ...edit, summary: { ...edit.summary, [g]: e.target.value } })} /></Field>
              </div>
            ))}
            <button className="btn-primary w-full" disabled={busy}><Save size={16} />{" "}{tr("Save")}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}

const emptyInd = { name_en: "", name_ar: "", desc_en: "", desc_ar: "", source: "Orbex", market: "", platform: "MT5", link_url: "", image_url: "", visible: true, sort: 0 };
export function Catalog() {
  const [rows, setRows] = useState<Json[] | null>(null);
  const [edit, setEdit] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const load = useCallback(() => run(() => api<Json[]>("/indicator-catalog").then(setRows)), [run]);
  useEffect(() => {
    load();
  }, [load]);
  const set = (k: string) => (e: { target: { value: string } }) => setEdit({ ...edit, [k]: e.target.value });
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(() => api(edit!.id ? `/indicator-catalog/${edit!.id}` : "/indicator-catalog", send(edit!.id ? "PUT" : "POST", edit)), tr("Indicator saved")).then((r) => {
      if (!r) return;
      setEdit(null);
      load();
    });
  };
  if (!rows) return <Skeleton className="h-64" />;
  const add = () => setEdit({ ...emptyInd, sort: rows.length + 1 });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1 basis-60 text-sm text-mute">{tr("Indicators you add by hand, from Orbex or your own. They show under the Indicator Lab, in search and in favourites.")}</p>
        <button data-tour="catalog-add" className="btn-primary" onClick={add}><Plus size={16} />{" "}{tr("Add indicator")}</button>
      </div>
      {!rows.length ? (
        <div className="rounded-2xl border border-dashed border-ink-line"><Empty icon={FlaskConical} title={tr("No extra indicators yet")} text={tr("The tested indicators are already on the site. Add others here with a name, a picture and a link.")} /></div>
      ) : (
        <ul className="divide-y divide-ink-line overflow-hidden rounded-2xl border border-ink-line bg-ink-3/80">
          {rows.map((r) => (
            <li key={r.id} className={`flex items-center gap-3 px-5 py-3 text-sm ${r.visible ? "" : "opacity-60"}`}>
              <span className="min-w-0 flex-1"><b className="block truncate">{r.name_en || r.name_ar}</b><span className="text-xs text-mute">{[r.platform, r.source, r.market, !r.visible && tr("Hidden")].filter(Boolean).join(" · ")}</span></span>
              <button aria-label={tr("Edit")} className="grid h-10 w-10 place-items-center text-aq-light" onClick={() => setEdit({ ...r, visible: !!r.visible })}><Pencil size={16} /></button>
              <button aria-label={tr("Delete")} className="grid h-10 w-10 place-items-center text-mute hover:text-rose-300" onClick={() => confirm(tr("Delete “{0}”?", r.name_en || r.name_ar)) && run(() => api(`/indicator-catalog/${r.id}`, send("DELETE")), tr("Deleted")).then(load)}><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? tr("Edit indicator") : tr("Add indicator")} wide>
        {edit && (
          <form className="space-y-4" onSubmit={save}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Name (English)")}><input dir="ltr" className="input" maxLength={80} value={edit.name_en} onChange={set("name_en")} /></Field>
              <Field label="الاسم (عربي)"><input className="input" dir="rtl" maxLength={80} value={edit.name_ar} onChange={set("name_ar")} /></Field>
              <Field label={tr("Description (English)")}><textarea dir="ltr" className="input" rows={3} maxLength={800} value={edit.desc_en} onChange={set("desc_en")} /></Field>
              <Field label="الوصف (عربي)"><textarea className="input" dir="rtl" rows={3} maxLength={800} value={edit.desc_ar} onChange={set("desc_ar")} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label={tr("Platform")}><Select value={edit.platform} onChange={(value) => set("platform")({ target: { value } })} options={["MT5", "MT4", "TradingView"].map((x) => ({ value: x, label: x }))} /></Field>
              <Field label={tr("Source")}><input className="input" maxLength={60} value={edit.source} onChange={set("source")} /></Field>
              <Field label={tr("Market")}><input className="input" maxLength={80} placeholder={tr("All markets")} value={edit.market} onChange={set("market")} /></Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={tr("Link")} hint={tr("Where to get it. Starts with https://")}><input className="input" value={edit.link_url} onChange={set("link_url")} /></Field>
              <Field label={tr("Picture link")}><input className="input" value={edit.image_url} onChange={set("image_url")} /></Field>
            </div>
            <div className="grid items-end gap-4 sm:grid-cols-[1fr_140px]">
              <Toggle checked={edit.visible} onChange={(v) => setEdit({ ...edit, visible: v })} label={tr("Show on website")} />
              <Field label={tr("Order")}><input className="input py-2" type="number" value={edit.sort} onChange={set("sort")} /></Field>
            </div>
            <button className="btn-primary w-full" disabled={busy}><Save size={16} />{" "}{tr("Save indicator")}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}
