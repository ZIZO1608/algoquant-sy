import { BarChart3, Bot, DollarSign, Inbox, LogOut, MessageSquare, Pencil, Plus, Save, Settings, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Logo } from "../../components/ui";

type Json = Record<string, any>;

async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    credentials: "same-origin",
  });
  if (res.status === 401) throw new Error("unauthorized");
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Error ${res.status}`);
  return res.json();
}

const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute">{hint}</span>}
    </label>
  );
}

function Toast({ msg }: { msg: string }) {
  if (!msg) return null;
  return <div className="fixed bottom-5 start-1/2 z-50 -translate-x-1/2 rounded-xl border border-aq/50 bg-ink-2 px-5 py-3 text-sm font-semibold shadow-2xl">{msg}</div>;
}

// ---------------- Overview ----------------
function Overview() {
  const [days, setDays] = useState(30);
  const [s, setS] = useState<Json | null>(null);
  useEffect(() => {
    api(`/stats?days=${days}`).then(setS).catch(() => setS(null));
  }, [days]);
  if (!s) return <p className="text-mute">Loading…</p>;
  const tiles = [
    ["Page views", s.totals.pageviews ?? 0],
    ["Visitors (consented)", s.totals.visitors ?? 0],
    ["Orbex clicks", s.totals.orbex_clicks ?? 0],
    ["Practice trades", s.totals.practice_trades ?? 0],
    ["Leads", s.leads],
    ["Algo chats", s.chats],
  ];
  const max = Math.max(1, ...s.byDay.map((d: Json) => d.n));
  return (
    <div className="space-y-6">
      <div className="flex gap-2">
        {[7, 30, 90].map((d) => (
          <button key={d} onClick={() => setDays(d)} className={`rounded-lg border px-3 py-1.5 text-sm font-bold ${days === d ? "border-aq bg-aq/15" : "border-ink-line text-mute"}`}>
            {d} days
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map(([k, v]) => (
          <div key={k} className="card p-4">
            <p className="text-xs text-mute">{k}</p>
            <p className="text-2xl font-extrabold tabular-nums">{Number(v).toLocaleString()}</p>
          </div>
        ))}
      </div>
      <div className="card">
        <p className="mb-4 font-bold">Page views per day</p>
        <div className="flex h-40 items-end gap-1">
          {s.byDay.length === 0 && <p className="text-sm text-mute">No data yet.</p>}
          {s.byDay.map((d: Json) => (
            <div key={d.day} className="group relative flex-1">
              <div className="rounded-t bg-gradient-to-t from-aq-deep to-aq-light" style={{ height: `${(d.n / max) * 150}px` }} />
              <span className="pointer-events-none absolute -top-7 start-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-ink px-2 py-0.5 text-xs group-hover:block">
                {d.day}: {d.n}
              </span>
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Table title="Top pages" rows={s.topPages.map((r: Json) => [`${r.site} ${r.path}`, r.n])} />
        <Table title="By site" rows={s.bySite.map((r: Json) => [r.site, r.n])} />
        <Table title="Referrers" rows={s.referrers.map((r: Json) => [r.ref, r.n])} />
        <Table title="Countries · Devices" rows={[...s.countries.map((r: Json) => [r.country, r.n]), ...s.devices.map((r: Json) => [r.device, r.n])]} />
      </div>
      <p className="text-xs text-mute">
        Cookie choices: {s.totals.consent_accepted ?? 0} accepted · {s.totals.consent_essential ?? 0} essential only. Visitor details (device, country, referrer) are only recorded for visitors who accepted.
      </p>
    </div>
  );
}

function Table({ title, rows }: { title: string; rows: (string | number)[][] }) {
  return (
    <div className="card">
      <p className="mb-3 font-bold">{title}</p>
      {rows.length === 0 ? (
        <p className="text-sm text-mute">No data yet.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {rows.map(([k, v], i) => (
            <li key={i} className="flex justify-between gap-4 border-b border-ink-line/50 pb-1.5">
              <span className="truncate text-[#c9d7ea]">{k}</span>
              <span className="font-bold tabular-nums">{v}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------------- Settings ----------------
function SettingsTab({ toast }: { toast: (m: string) => void }) {
  const [s, setS] = useState<Json | null>(null);
  useEffect(() => {
    api("/settings").then(setS);
  }, []);
  if (!s) return <p className="text-mute">Loading…</p>;
  const set = (k: string) => (e: { target: { value: string } }) => setS({ ...s, [k]: e.target.value });
  const save = async (e: FormEvent) => {
    e.preventDefault();
    await api("/settings", { method: "PUT", body: JSON.stringify(s) });
    toast("Settings saved");
  };
  return (
    <form onSubmit={save} className="card max-w-2xl space-y-5">
      <Field label="Orbex referral link" hint="Every “Open Orbex account” button on the site uses this link. Clicks are counted in Overview.">
        <input className="input" dir="ltr" value={s.orbex_referral_url} onChange={set("orbex_referral_url")} placeholder="https://…" type="url" />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="WhatsApp number" hint="With country code, e.g. +963 9xx xxx xxx">
          <input className="input" dir="ltr" value={s.whatsapp} onChange={set("whatsapp")} />
        </Field>
        <Field label="Email">
          <input className="input" dir="ltr" value={s.email} onChange={set("email")} type="email" />
        </Field>
        <Field label="Instagram">
          <input className="input" dir="ltr" value={s.instagram} onChange={set("instagram")} placeholder="@algoquant" />
        </Field>
        <Field label="Free practice trades" hint="How many demo trades before the Orbex button appears.">
          <input className="input" type="number" min={1} max={50} value={s.practice_trades} onChange={set("practice_trades")} />
        </Field>
      </div>
      <Field label="Algo AI model (OpenRouter)" hint="Leave empty to use OPENROUTER_MODEL from the server. Example: openai/gpt-4o-mini, google/gemini-2.0-flash-001">
        <input className="input" dir="ltr" value={s.openrouter_model} onChange={set("openrouter_model")} />
      </Field>
      <button className="btn-primary">
        <Save size={16} /> Save settings
      </button>
    </form>
  );
}

// ---------------- Bots ----------------
const emptyBot = { name: "", platform: "MQL5", market: "", desc_en: "", desc_ar: "", file_url: "", image_url: "", visible: true, sort: 0 };

function BotsTab({ toast }: { toast: (m: string) => void }) {
  const [bots, setBots] = useState<Json[]>([]);
  const [edit, setEdit] = useState<Json | null>(null);
  const load = useCallback(() => api("/bots").then(setBots), []);
  useEffect(() => {
    load();
  }, [load]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    if (edit.id) await api(`/bots/${edit.id}`, { method: "PUT", body: JSON.stringify(edit) });
    else await api("/bots", { method: "POST", body: JSON.stringify(edit) });
    setEdit(null);
    toast("Bot saved");
    load();
  };
  const del = async (id: number) => {
    if (!confirm("Delete this bot? This cannot be undone.")) return;
    await api(`/bots/${id}`, { method: "DELETE" });
    toast("Bot deleted");
    load();
  };
  const set = (k: string) => (e: { target: { value: string } }) => setEdit({ ...edit, [k]: e.target.value });

  return (
    <div className="space-y-4">
      <button className="btn-primary" onClick={() => setEdit({ ...emptyBot })}>
        <Plus size={16} /> Add bot
      </button>
      {edit && (
        <form onSubmit={save} className="card space-y-4 border-aq/50">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Name">
              <input className="input" required value={edit.name} onChange={set("name")} />
            </Field>
            <Field label="Platform">
              <select className="input" value={edit.platform} onChange={set("platform")}>
                <option value="MQL4">MQL4 (MetaTrader 4)</option>
                <option value="MQL5">MQL5 (MetaTrader 5)</option>
              </select>
            </Field>
            <Field label="Market" hint="e.g. XAUUSD, EURUSD">
              <input className="input" dir="ltr" value={edit.market} onChange={set("market")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Description (English)">
              <textarea className="input" rows={3} value={edit.desc_en} onChange={set("desc_en")} />
            </Field>
            <Field label="الوصف (عربي)">
              <textarea className="input" rows={3} dir="rtl" value={edit.desc_ar} onChange={set("desc_ar")} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Download link (.ex4 / .ex5 or a page)" hint="Leave empty to hide the download button.">
              <input className="input" dir="ltr" value={edit.file_url} onChange={set("file_url")} />
            </Field>
            <Field label="Image link (backtest screenshot)">
              <input className="input" dir="ltr" value={edit.image_url} onChange={set("image_url")} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 text-sm font-semibold">
              <input type="checkbox" checked={!!edit.visible} onChange={(e) => setEdit({ ...edit, visible: e.target.checked })} className="h-4 w-4 accent-[#089bfb]" />
              Show on website
            </label>
            <label className="inline-flex items-center gap-2 text-sm">
              Order <input className="input w-20 py-1.5" type="number" value={edit.sort} onChange={set("sort")} />
            </label>
            <div className="ms-auto flex gap-2">
              <button type="button" className="btn-ghost" onClick={() => setEdit(null)}>
                Cancel
              </button>
              <button className="btn-primary">
                <Save size={16} /> Save bot
              </button>
            </div>
          </div>
        </form>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-start text-xs uppercase tracking-wider text-mute">
            <tr className="border-b border-ink-line">
              {["Name", "Platform", "Market", "Visible", ""].map((h) => (
                <th key={h} className="px-4 py-3 text-start">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bots.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-mute">
                  No bots yet. The Bot Vault shows “coming soon” until you add one.
                </td>
              </tr>
            )}
            {bots.map((b) => (
              <tr key={b.id} className="border-b border-ink-line/50">
                <td className="px-4 py-3 font-semibold">{b.name}</td>
                <td className="px-4 py-3">
                  <span className="chip">{b.platform}</span>
                </td>
                <td className="px-4 py-3">{b.market}</td>
                <td className="px-4 py-3">{b.visible ? "Yes" : "Hidden"}</td>
                <td className="px-4 py-3 text-end">
                  <button className="me-2 text-aq-light" onClick={() => setEdit({ ...b, visible: !!b.visible })} aria-label="Edit">
                    <Pencil size={16} />
                  </button>
                  <button className="text-mute hover:text-white" onClick={() => del(b.id)} aria-label="Delete">
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------- Prices ----------------
const PRICE_LABELS: Record<string, string> = {
  agent_dine: "Dine Agent", agent_stay: "Stay Agent", agent_route: "Route Agent", agent_care: "Care Agent", agent_retail: "Retail Agent", agent_persona: "Persona Agent",
  core_crm: "Core CRM", core_erp: "Core ERP", core_pos: "Core POS",
  launch_landing: "Landing Page", launch_company: "Company Website", launch_store: "E-commerce Store", launch_menu: "Digital Menu",
  reach_comment_dm: "Comment-to-DM", reach_auto_replies: "Auto Replies", reach_lead_capture: "Lead Capture", reach_followups: "Follow-up Flows", social_agent: "Social Agent",
};

function PricesTab({ toast }: { toast: (m: string) => void }) {
  const [rows, setRows] = useState<Json[]>([]);
  useEffect(() => {
    api("/prices").then(setRows);
  }, []);
  const set = (i: number, k: string, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const save = async () => {
    await api("/prices", { method: "PUT", body: JSON.stringify(rows) });
    toast("Prices saved");
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-mute">Shown as “From …” on each service card. Leave empty to show “Ask for a quote”.</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wider text-mute">
            <tr className="border-b border-ink-line">
              <th className="px-4 py-3 text-start">Service</th>
              <th className="px-4 py-3 text-start">Price (English)</th>
              <th className="px-4 py-3 text-start">السعر (عربي)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.key} className="border-b border-ink-line/50">
                <td className="px-4 py-2 font-semibold">{PRICE_LABELS[r.key] || r.key}</td>
                <td className="px-4 py-2">
                  <input className="input py-2" dir="ltr" value={r.value_en} onChange={(e) => set(i, "value_en", e.target.value)} placeholder="$150 / month" />
                </td>
                <td className="px-4 py-2">
                  <input className="input py-2" dir="rtl" value={r.value_ar} onChange={(e) => set(i, "value_ar", e.target.value)} placeholder="150$ / شهرياً" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="btn-primary" onClick={save}>
        <Save size={16} /> Save prices
      </button>
    </div>
  );
}

// ---------------- Leads ----------------
/** Answers to the quote questions, as question → answer rows. */
function LeadDetails({ raw }: { raw?: string }) {
  let rows: { q: string; a: string }[] = [];
  try {
    rows = JSON.parse(raw || "[]");
  } catch {
    return null;
  }
  if (!rows.length) return null;
  return (
    <dl className="mt-3 grid gap-x-4 gap-y-1.5 rounded-xl border border-ink-line bg-ink-2/60 p-3 text-sm sm:grid-cols-[minmax(0,14rem)_1fr]">
      {rows.map((d, i) => (
        <div key={i} className="contents">
          <dt className="text-mute">{d.q}</dt>
          <dd className="whitespace-pre-wrap text-[#c9d7ea]">{d.a}</dd>
        </div>
      ))}
    </dl>
  );
}

function LeadsTab({ toast }: { toast: (m: string) => void }) {
  const [rows, setRows] = useState<Json[]>([]);
  const load = useCallback(() => api("/leads").then(setRows), []);
  useEffect(() => {
    load();
  }, [load]);
  const del = async (id: number) => {
    if (!confirm("Delete this lead permanently?")) return;
    await api(`/leads/${id}`, { method: "DELETE" });
    toast("Lead deleted");
    load();
  };
  return (
    <div className="space-y-3">
      {rows.length === 0 && <p className="text-mute">No leads yet.</p>}
      {rows.map((r) => (
        <div key={r.id} className="card flex flex-col gap-2 p-5 sm:flex-row sm:items-start">
          <div className="flex-1">
            <p className="font-bold">
              {r.name} <span className="ms-2 font-normal text-aq-light" dir="ltr">{r.contact}</span>
            </p>
            <p className="text-xs text-mute">
              {fmt(r.created_at)} · {r.site} · {r.service || "—"} · {r.lang}
            </p>
            <LeadDetails raw={r.details} />
            {r.message && <p className="mt-2 whitespace-pre-wrap text-sm text-[#c9d7ea]">{r.message}</p>}
          </div>
          <button className="text-mute hover:text-white" onClick={() => del(r.id)} aria-label="Delete lead">
            <Trash2 size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}

// ---------------- Chats ----------------
function ChatsTab() {
  const [sessions, setSessions] = useState<Json[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [msgs, setMsgs] = useState<Json[]>([]);
  useEffect(() => {
    api("/chats").then(setSessions);
  }, []);
  useEffect(() => {
    if (open) api(`/chats/${open}`).then(setMsgs);
  }, [open]);
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      <div className="card max-h-[70vh] space-y-1 overflow-y-auto p-2">
        {sessions.length === 0 && <p className="p-3 text-mute">No conversations yet.</p>}
        {sessions.map((s) => (
          <button key={s.session_id} onClick={() => setOpen(s.session_id)} className={`block w-full rounded-xl p-3 text-start text-sm ${open === s.session_id ? "bg-aq/15" : "hover:bg-white/5"}`}>
            <span className="font-semibold">{s.site}</span> · {s.messages} messages
            <span className="block text-xs text-mute">{fmt(s.last)}</span>
          </button>
        ))}
      </div>
      <div className="card max-h-[70vh] space-y-3 overflow-y-auto">
        {!open && <p className="text-mute">Pick a conversation.</p>}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : ""}>
            <div className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${m.role === "user" ? "bg-aq" : "bg-ink"}`}>{m.content}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- Shell ----------------
const TABS = [
  { id: "overview", label: "Overview", icon: BarChart3 },
  { id: "settings", label: "Settings & Orbex link", icon: Settings },
  { id: "bots", label: "Bots", icon: Bot },
  { id: "prices", label: "Prices", icon: DollarSign },
  { id: "leads", label: "Leads", icon: Inbox },
  { id: "chats", label: "Algo chats", icon: MessageSquare },
] as const;

function Login({ onDone }: { onDone: () => void }) {
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: new FormData(e.currentTarget).get("password") }),
    });
    if (res.ok) onDone();
    else setErr((await res.json().catch(() => ({}))).error || "Login failed");
  };
  return (
    <div className="grid min-h-dvh place-items-center p-5" dir="ltr">
      <div className="glow absolute inset-0" />
      <form onSubmit={submit} className="card relative w-full max-w-sm space-y-5">
        <Logo />
        <h1 className="text-2xl font-extrabold">Admin</h1>
        <input name="password" type="password" required autoFocus className="input" placeholder="Password" />
        {err && <p className="text-sm text-amber-300">{err}</p>}
        <button className="btn-primary w-full">Sign in</button>
      </form>
    </div>
  );
}

export default function Admin() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("overview");
  const [msg, setMsg] = useState("");
  const toast = (m: string) => {
    setMsg(m);
    setTimeout(() => setMsg(""), 2200);
  };

  useEffect(() => {
    document.documentElement.dir = "ltr";
    api("/me")
      .then(() => setAuthed(true))
      .catch(() => setAuthed(false));
  }, []);

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" });
    setAuthed(false);
  };

  if (authed === null) return null;
  if (!authed) return <Login onDone={() => setAuthed(true)} />;

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[250px_1fr]" dir="ltr">
      <aside className="border-b border-ink-line bg-ink-2/60 p-5 lg:min-h-dvh lg:border-b-0 lg:border-e">
        <Logo size={30} />
        <p className="mt-1 text-xs text-mute">Admin panel · all sites</p>
        <nav className="mt-6 flex gap-1 overflow-x-auto lg:flex-col">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button key={t.id} onClick={() => setTab(t.id)} className={`inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold ${tab === t.id ? "bg-aq/15 text-white" : "text-mute hover:text-white"}`}>
                <Icon size={17} className={tab === t.id ? "text-aq-light" : ""} /> {t.label}
              </button>
            );
          })}
          <button onClick={logout} className="inline-flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-mute hover:text-white lg:mt-6">
            <LogOut size={17} /> Log out
          </button>
        </nav>
      </aside>
      <main className="p-5 sm:p-8">
        <h1 className="mb-6 text-2xl font-extrabold">{TABS.find((t) => t.id === tab)?.label}</h1>
        {tab === "overview" && <Overview />}
        {tab === "settings" && <SettingsTab toast={toast} />}
        {tab === "bots" && <BotsTab toast={toast} />}
        {tab === "prices" && <PricesTab toast={toast} />}
        {tab === "leads" && <LeadsTab toast={toast} />}
        {tab === "chats" && <ChatsTab />}
      </main>
      <Toast msg={msg} />
    </div>
  );
}
