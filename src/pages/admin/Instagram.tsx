import { ArrowLeft, AtSign, Bot, Check, CheckCircle2, Copy, ExternalLink, Pause, Play, RotateCcw, Save, Search, SendHorizontal, Trash2, TriangleAlert, User } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { Empty, Field, Panel, Segmented, Skeleton, Toggle, useAction } from "./kit";
import { ago, api, send, type Json } from "./lib";
import { tr, trx } from "./tr";

type View = "chats" | "try" | "setup";
const dirOf = (s: string) => (/[\u0600-\u06ff]/.test(s) ? "rtl" : "ltr");
const nameOf = (c: Json) => c.name || (c.username ? `@${c.username}` : tr("Instagram customer"));
const isoOf = (ms: number) => new Date(ms).toISOString();

const MODES: Record<string, { label: string; text: string }> = {
  off: { label: tr("Off"), text: tr("Messages are saved here, nobody is answered.") },
  draft: { label: tr("Drafts"), text: tr("The agent writes each reply. You approve it before it goes out.") },
  auto: { label: tr("Automatic"), text: tr("The agent replies by itself and calls you when a person is needed.") },
};

/** The Instagram agent: its chats, a place to try it, and the ManyChat connection. */
export function Instagram({ openId, onChange }: { openId?: string; onChange: () => void }) {
  const [view, setView] = useState<View>("chats");
  const [st, setSt] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const load = useCallback(() => run(() => api<Json>("/ig/status").then(setSt)), [run]);
  useEffect(() => {
    load();
  }, [load]);

  const setMode = (ig_mode: string) => {
    if (ig_mode === "auto" && !confirm(tr("Let the agent answer customers by itself, without your approval?"))) return;
    run(() => api<Json>("/ig/settings", send("PUT", { ig_mode })).then(setSt), tr("Agent: {0}", MODES[ig_mode].label));
  };
  const mode = st?.settings.ig_mode as string | undefined;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-ink-line bg-ink-3/80 px-4 py-3">
        <div data-tour="ig-mode" className={busy ? "pointer-events-none opacity-60" : ""}>
          <Segmented value={mode ?? ""} options={Object.entries(MODES).map(([id, m]) => ({ id, label: m.label }))} onChange={setMode} />
        </div>
        <p className="min-w-0 flex-1 basis-56 text-xs text-mute">{mode ? MODES[mode].text : tr("Loading…")}</p>
        <div data-tour="ig-view">
          <Segmented<View>
            value={view}
            options={[
              { id: "chats", label: tr("Chats") },
              { id: "try", label: tr("Try it") },
              { id: "setup", label: tr("Setup") },
            ]}
            onChange={setView}
          />
        </div>
      </div>

      {st && view !== "setup" && (!st.token.saved || !st.lastWebhook || !st.ai.key) && (
        <button onClick={() => setView("setup")} className="flex w-full items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-start text-sm text-amber-200">
          <TriangleAlert size={16} className="shrink-0" />
          <span className="flex-1">{!st.ai.key ? tr("The OpenRouter key is missing.") : !st.token.saved ? tr("ManyChat is not connected yet.") : tr("No message has arrived from ManyChat yet.")}</span>
          <b className="text-xs">{tr("Open setup")}</b>
        </button>
      )}

      {view === "chats" && <ChatList openId={openId} onChange={onChange} />}
      {view === "try" && <TryIt />}
      {view === "setup" && (st ? <Setup st={st} setSt={setSt} /> : <Skeleton className="h-64" />)}
    </div>
  );
}

// ---------------- chats ----------------

function ChatList({ openId, onChange }: { openId?: string; onChange: () => void }) {
  const [list, setList] = useState<Json[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(openId ?? null);
  const { run } = useAction();

  // background refreshes stay silent; only the first load and a search report errors
  const load = useCallback((silent = false) => {
    const get = () => api<Json[]>(`/ig/contacts${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`).then(setList);
    return silent ? get().catch(() => undefined) : run(get);
  }, [q, run]);
  useEffect(() => {
    const first = setTimeout(load, q ? 250 : 0);
    const t = setInterval(() => document.visibilityState === "visible" && load(true), 6000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load, q]);
  useEffect(() => {
    if (openId) setOpen(openId);
  }, [openId]);

  const changed = () => {
    load(true);
    onChange();
  };

  return (
    <div className="grid h-[calc(100dvh-290px)] min-h-[480px] gap-4 lg:grid-cols-[340px_1fr]">
      <div data-tour="ig-list" className={`min-h-0 min-w-0 flex-col rounded-2xl border border-ink-line bg-ink-3/80 ${open ? "hidden lg:flex" : "flex"}`}>
        <div className="border-b border-ink-line/70 p-3">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-mute" />
            <input className="input py-2.5 ps-9" placeholder={tr("Search names and messages…")} aria-label={tr("Search chats")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {!list && Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-16" />)}
          {list?.length === 0 && <p className="p-4 text-center text-sm text-mute">{q ? tr("No chat mentions that.") : tr("No Instagram messages yet.")}</p>}
          {list?.map((c) => (
            <button key={c.id} onClick={() => setOpen(c.id)} className={`block w-full rounded-xl p-3 text-start transition ${open === c.id ? "bg-aq/15" : "hover:bg-white/[0.04]"}`}>
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-left text-sm font-bold" dir="auto">{nameOf(c)}</span>
                <ChatTag c={c} />
                <span className="shrink-0 text-xs text-mute">{ago(isoOf(c.last_at))}</span>
              </span>
              <span className="mt-1 block truncate text-left text-sm text-[#c9d7ea]" dir="auto">{c.preview || "…"}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={`min-h-0 min-w-0 flex-col rounded-2xl border border-ink-line bg-ink-3/80 ${open ? "flex" : "hidden lg:flex"}`}>
        {open ? (
          <Thread key={open} id={open} onBack={() => setOpen(null)} onChange={changed} />
        ) : (
          <div className="grid flex-1 place-items-center">
            <Empty icon={AtSign} title={tr("Pick a chat")} text={tr("Drafts to approve and customers who need a person are at the top.")} />
          </div>
        )}
      </div>
    </div>
  );
}

function ChatTag({ c }: { c: Json }) {
  const tag = c.attention
    ? { text: tr("Needs you"), tone: "bg-amber-500/15 text-amber-300" }
    : c.drafts
      ? { text: tr("Draft"), tone: "bg-aq/15 text-aq-light" }
      : c.paused_until > Date.now()
        ? { text: tr("Paused"), tone: "bg-white/5 text-mute" }
        : null;
  return tag && <span className={`shrink-0 rounded px-1.5 py-0.5 text-[12px] font-bold sm:text-[10px] ${tag.tone}`}>{tag.text}</span>;
}

function Thread({ id, onBack, onChange }: { id: string; onBack: () => void; onChange: () => void }) {
  const [data, setData] = useState<Json | null>(null);
  const [text, setText] = useState("");
  const { run, busy } = useAction();
  const end = useRef<HTMLDivElement>(null);
  const draft = data?.messages.find((m: Json) => m.status === "draft") as Json | undefined;
  const loadedDraft = useRef<number | null>(null);

  const load = useCallback(() => api<Json>(`/ig/contacts/${id}`).then(setData), [id]);
  useEffect(() => {
    run(load);
    const t = setInterval(() => document.visibilityState === "visible" && load().catch(() => undefined), 4000);
    return () => clearInterval(t);
  }, [load, run]);

  // a new draft fills the box once, so refreshes don't undo your edits; a replaced draft leaves it
  const draftId = draft?.id ?? null;
  useEffect(() => {
    if (loadedDraft.current === draftId) return;
    loadedDraft.current = draftId;
    setText(draft?.content ?? "");
  }, [draftId, draft?.content]);

  const shown = (data?.messages ?? []).filter((m: Json) => m.status !== "draft") as Json[];
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [shown.length]);

  const act = (path: string, ok: string, body?: Json) =>
    run(async () => {
      try {
        setData(await api<Json>(`/ig/contacts/${id}/${path}`, send("POST", body ?? {})));
      } catch (e) {
        await load().catch(() => undefined);
        throw e;
      } finally {
        onChange();
      }
      return true;
    }, ok);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (await act("send", tr("Sent"), { text, draft: draft?.id })) setText("");
  };
  const del = () => {
    if (!confirm(tr("Delete this chat from the admin? It stays on Instagram and in ManyChat."))) return;
    run(async () => {
      await api(`/ig/contacts/${id}`, send("DELETE"));
      onChange();
      onBack();
    }, tr("Chat deleted"));
  };

  if (!data) return <div className="space-y-3 p-4"><Skeleton className="h-12" /><Skeleton className="h-24" /></div>;
  const c = data.contact as Json;
  const isPaused = c.paused_until > Date.now();
  const closed = Date.now() - c.last_in > 24 * 3600_000;

  return (
    <>
      <header className="flex items-center gap-2 border-b border-ink-line/70 px-4 py-3">
        <button onClick={onBack} className="grid h-10 w-10 place-items-center rounded-lg text-mute hover:bg-white/5 lg:hidden" aria-label={tr("Back")}>
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-left text-sm font-bold" dir="auto">{nameOf(c)}</p>
          <p className="truncate text-xs text-mute">
            {c.username && `@${c.username} · `}
            {isPaused ? tr("Agent paused until {0}", new Date(c.paused_until).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" })) : tr("Agent is on for this chat")}
          </p>
        </div>
        {c.chat_url && (
          <a href={c.chat_url} target="_blank" rel="noreferrer" className="grid h-10 w-10 place-items-center rounded-lg text-mute hover:bg-white/5 hover:text-white" aria-label={tr("Open in ManyChat")} title={tr("Open in ManyChat")}>
            <ExternalLink size={16} />
          </a>
        )}
        <button onClick={() => (isPaused ? act("resume", tr("The agent is back on this chat")) : act("pause", tr("The agent is paused for this chat")))} disabled={busy} className="btn-ghost h-10 px-3 text-xs">
          {isPaused ? <Play size={14} /> : <Pause size={14} />} {isPaused ? tr("Resume") : tr("Pause")}
        </button>
        <button onClick={del} className="grid h-10 w-10 place-items-center rounded-lg text-mute hover:bg-rose-500/10 hover:text-rose-300" aria-label={tr("Delete chat")}>
          <Trash2 size={16} />
        </button>
      </header>

      {c.attention && (
        <div className="flex items-center gap-3 border-b border-amber-400/20 bg-amber-400/10 px-4 py-2.5 text-sm text-amber-200">
          <TriangleAlert size={15} className="shrink-0" />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{c.attention}</span>
          <button onClick={() => act("done", tr("Marked as done"))} disabled={busy} className="inline-flex min-h-10 items-center gap-1 text-xs font-bold hover:underline">
            <Check size={14} />{" "}{tr("Done")}</button>
        </div>
      )}

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {shown.map((m) => (
          <Bubble key={m.id} role={m.role} text={m.content} note={m.status === "failed" ? tr("Not delivered: {0}", m.error) : m.status === "sending" ? tr("Sending…") : ago(isoOf(m.created_at))} failed={m.status === "failed"} />
        ))}
        {data.writing && <p className="text-xs text-mute">{tr("The agent is writing…")}</p>}
        <div ref={end} />
      </div>

      <form onSubmit={submit} className="border-t border-ink-line/70 p-3">
        {closed ? (
          <p className="p-2 text-center text-xs text-mute">{tr("The customer's last message is over 24 hours old, so Instagram only allows a reply from its own app.")}</p>
        ) : (
          <>
            {draft && (
              <p className="mb-2 flex items-center justify-between text-xs font-bold text-aq-light">{tr("Draft from the agent. Edit it or send it as it is.")}<button type="button" onClick={() => act("done", tr("Draft discarded"))} disabled={busy} className="min-h-10 px-2 text-mute hover:text-white sm:min-h-0">{tr("Discard")}</button>
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea className="input max-h-40 min-h-[44px] min-w-0 flex-1 resize-y py-2.5" rows={draft ? 3 : 1} dir={dirOf(text)} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("Write a reply yourself…")} aria-label={tr("Reply")} maxLength={3000} />
              <button className="btn-primary h-11 px-4 text-xs" disabled={busy || !text.trim()}>
                <SendHorizontal size={15} /> {draft ? tr("Approve & send") : tr("Send")}
              </button>
            </div>
            {!draft && !isPaused && <p className="mt-1.5 text-xs text-mute">{tr("Sending your own message pauses the agent for this chat.")}</p>}
          </>
        )}
      </form>
    </>
  );
}

/** The customer on the left, AlgoQuant on the right, like the Instagram inbox. */
function Bubble({ role, text, note, failed = false }: { role: string; text: string; note?: string; failed?: boolean }) {
  const customer = role === "user";
  const Icon = role === "agent" ? Bot : User;
  return (
    <div className={`flex items-end gap-2 ${customer ? "" : "flex-row-reverse"}`}>
      <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${role === "agent" ? "bg-aq/20 text-aq-light" : "bg-white/10"}`}>
        <Icon size={14} />
      </span>
      <div className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${customer ? "rounded-es-md border border-ink-line bg-ink" : failed ? "rounded-ee-md border border-rose-400/40 bg-rose-500/10" : "rounded-ee-md bg-aq-strong text-white"}`}>
        <span className="block whitespace-pre-wrap [overflow-wrap:anywhere]" dir={dirOf(text)}>{text}</span>
        {note && <span className={`mt-1 block text-[12px] sm:text-[10px] ${failed ? "text-rose-200" : customer ? "text-mute" : "text-white"}`}>{note}</span>}
      </div>
    </div>
  );
}

// ---------------- try it ----------------

function TryIt() {
  const [msgs, setMsgs] = useState<{ role: "user" | "assistant"; content: string; note?: string }[]>([]);
  const [text, setText] = useState("");
  const { run, busy } = useAction();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || busy) return;
    const next = [...msgs, { role: "user" as const, content }];
    run(async () => {
      const r = await api<Json>("/ig/try", send("POST", { messages: next.map(({ role, content: t }) => ({ role, content: t })) }));
      const lead = Object.entries(r.lead ?? {}).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(", ");
      const note = [r.handoff && tr("Hands off to a person: {0}", r.reason || tr("no reason given")), lead && tr("Collected: {0}", lead)].filter(Boolean).join(" · ");
      setMsgs([...next, { role: "assistant", content: r.reply, note }]);
      setText("");
    });
  };
  return (
    <Panel
      title={tr("Talk to the agent as a customer")}
      action={
        msgs.length > 0 && (
          <button onClick={() => setMsgs([])} className="inline-flex min-h-10 items-center gap-1.5 text-xs font-bold text-aq-light sm:min-h-0">
            <RotateCcw size={13} />{" "}{tr("Start again")}</button>
        )
      }
    >
      <div className="mb-4 max-h-[50dvh] min-h-40 space-y-3 overflow-y-auto">
        {!msgs.length && <p className="text-sm text-mute">{tr("Ask what your customers ask. It uses the real agent and your saved facts. Nothing is sent to Instagram or saved.")}</p>}
        {msgs.map((m, i) => (
          <Bubble key={i} role={m.role === "user" ? "user" : "agent"} text={m.content} note={m.note} />
        ))}
        {busy && <p className="text-xs text-mute">{tr("The agent is writing…")}</p>}
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <input className="input flex-1" dir={dirOf(text)} value={text} onChange={(e) => setText(e.target.value)} placeholder="مرحبا، قديش سعر وكيل للمطعم؟" aria-label={tr("Message")} maxLength={1500} />
        <button className="btn-primary h-11 px-4 text-xs" disabled={busy || !text.trim()}>
          <SendHorizontal size={15} />{" "}{tr("Ask")}</button>
      </form>
    </Panel>
  );
}

// ---------------- setup ----------------

function CopyRow({ label, value, secret = false }: { label: string; value: string; secret?: boolean }) {
  const [copied, setCopied] = useState(false);
  const { run } = useAction();
  const copy = () =>
    run(async () => {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  return (
    <div>
      <p className="mb-1 text-xs font-bold text-mute">{label}</p>
      <div className="flex items-center gap-2 rounded-xl border border-ink-line bg-ink px-3 py-1.5">
        <code className="min-w-0 flex-1 truncate text-xs" dir="ltr">{secret ? `${value.slice(0, 6)}…${value.slice(-4)}` : value}</code>
        <button type="button" onClick={copy} className="inline-flex min-h-10 items-center gap-1 px-1 text-xs font-bold text-aq-light sm:min-h-8">
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? tr("Copied") : tr("Copy")}
        </button>
      </div>
    </div>
  );
}

function Setup({ st, setSt }: { st: Json; setSt: (s: Json) => void }) {
  const [token, setToken] = useState("");
  const [form, setForm] = useState<Json>(st.settings);
  const { run, busy } = useAction();
  const set = (k: string) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const saveToken = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      setSt(await api<Json>("/ig/token", send("PUT", { token })));
      setToken("");
    }, tr("ManyChat connected"));
  };
  const removeToken = () => confirm(tr("Disconnect ManyChat? Automatic replies stop.")) && run(() => api<Json>("/ig/token", send("DELETE")).then(setSt), tr("Disconnected"));
  const newSecret = () => confirm(tr("Make a new secret? Messages stop arriving until you paste it in ManyChat.")) && run(() => api<Json>("/ig/secret", send("POST")).then(setSt), tr("New secret ready"));
  // the mode has its own switch above, so it is left out here
  const save = () =>
    run(async () => {
      const { ig_mode: _mode, ...rest } = form;
      setSt(await api<Json>("/ig/settings", send("PUT", rest)));
    }, tr("Saved"));

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title={tr("1. Sending: ManyChat API token")}>
        <div className="space-y-3 text-sm">
          {st.token.saved ? (
            <p className="flex items-center gap-2 font-semibold text-emerald-300">
              <CheckCircle2 size={16} />{" "}{trx("Connected: {0}", st.token.account)}
            </p>
          ) : (
            <p className="text-mute">{tr("In ManyChat: Settings → API → Generate token. It is checked, stored encrypted and never shown again.")}</p>
          )}
          {st.token.unreadable && <p className="text-xs text-amber-200">{tr("The saved token can't be read any more (SESSION_SECRET changed). Paste it again.")}</p>}
          <form onSubmit={saveToken} className="flex flex-wrap gap-2">
            <input className="input min-w-48 flex-1" type="password" dir="ltr" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder={st.token.saved ? tr("Paste a new token to replace it") : tr("Paste the token")} aria-label={tr("ManyChat API token")} />
            <button className="btn-primary h-11 px-4 text-xs" disabled={busy || !token.trim()}>{tr("Check & save")}</button>
            {st.token.saved && (
              <button type="button" onClick={removeToken} disabled={busy} className="btn-ghost h-11 px-3 text-xs" aria-label={tr("Disconnect ManyChat")}>
                <Trash2 size={15} />
              </button>
            )}
          </form>
        </div>
      </Panel>

      <Panel title={tr("2. Receiving: External Request in ManyChat")}>
        <div className="space-y-3 text-sm">
          <p className="text-mute">{tr("In the Instagram Default Reply flow (set to run every time), add Action → External Request. Method POST, the address and header below, and Body → Add Full Contact Data. Then make the flow live.")}</p>
          <CopyRow label={tr("Address")} value={`${window.location.origin}/api/manychat/webhook`} />
          <CopyRow label={tr("Header name")} value="X-AlgoQuant-Secret" />
          <CopyRow label={tr("Header value")} value={st.secret} secret />
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className={st.lastWebhook ? "text-emerald-300" : "text-amber-200"}>{st.lastWebhook ? tr("Last message arrived {0}", ago(st.lastWebhook)) : tr("Nothing has arrived yet")}</span>
            <button type="button" onClick={newSecret} disabled={busy} className="min-h-10 font-bold text-mute hover:text-white sm:min-h-0">{tr("New secret")}</button>
          </div>
        </div>
      </Panel>

      <Panel title={tr("3. What the agent knows")} className="xl:col-span-2">
        <div className="space-y-4">
          <Field label={tr("Facts and common questions")} hint={tr("Opening hours, delivery times, payment methods, prices it may say, answers to frequent questions. It already knows the services, prices and bots saved in this admin. It never states an amount that is not written here or there.")}>
            <textarea className="input min-h-56 resize-y" dir={dirOf(form.ig_knowledge)} value={form.ig_knowledge} onChange={set("ig_knowledge")} maxLength={20000} placeholder={"س: قديش بياخد وقت الموقع؟\nج: …"} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label={tr("This account is for")}>
              <Select value={form.ig_scope} onChange={(value) => set("ig_scope")({ target: { value } })} options={[{ value: "both", label: tr("Services and trading") }, { value: "ai", label: tr("AI and business services only") }, { value: "trading", label: tr("Trading only") }]} />
            </Field>
            <Field label={tr("OpenRouter model")} hint={tr("Empty = the website's model. In use: {0}", st.ai.model)}>
              <input className="input" dir="ltr" value={form.ig_model} onChange={set("ig_model")} placeholder={st.ai.model} />
            </Field>
            <Field label={tr("Wait before replying")} hint={tr("Seconds (2 to 20). Several quick messages get one reply.")}>
              <input className="input" type="number" min={2} max={20} value={form.ig_wait_s} onChange={set("ig_wait_s")} />
            </Field>
            <Field label={tr("Pause after a person steps in")} hint={tr("Hours the agent stays quiet in that chat.")}>
              <input className="input" type="number" min={1} max={168} value={form.ig_pause_h} onChange={set("ig_pause_h")} />
            </Field>
            <Field label={tr("Replies per customer a day")}>
              <input className="input" type="number" min={1} max={500} value={form.ig_contact_cap} onChange={set("ig_contact_cap")} />
            </Field>
            <Field label={tr("Replies a day, all customers")} hint={tr("{0} used today.", st.today)}>
              <input className="input" type="number" min={0} max={100000} value={form.ig_daily_cap} onChange={set("ig_daily_cap")} />
            </Field>
          </div>
          <Toggle checked={form.notify_instagram === "1"} onChange={(v) => setForm((f) => ({ ...f, notify_instagram: v ? "1" : "0" }))} label={tr("Phone alerts")} hint={tr("When a draft is ready, a customer needs a person, or the agent has a problem.")} />
          <button onClick={save} disabled={busy} className="btn-primary h-11 px-5 text-xs">
            <Save size={15} />{" "}{tr("Save")}</button>
        </div>
      </Panel>
    </div>
  );
}
