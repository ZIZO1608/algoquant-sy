import { ArrowLeft, Bot, MessageSquare, Search, Trash2, User } from "lucide-react";
import { useEffect, useState } from "react";
import { Empty, Skeleton, useAction } from "./kit";
import { ago, api, fmt, send, type Json } from "./lib";
import { tr, trx } from "./tr";

export function Chats({ openId }: { openId?: string }) {
  const [sessions, setSessions] = useState<Json[] | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(openId ?? null);
  const [msgs, setMsgs] = useState<Json[] | null>(null);
  const { run } = useAction();

  useEffect(() => {
    const t = setTimeout(() => run(() => api<Json[]>(`/chats${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`).then(setSessions)), q ? 250 : 0);
    return () => clearTimeout(t);
  }, [q, run]);
  useEffect(() => {
    if (openId) setOpen(openId);
  }, [openId]);
  useEffect(() => {
    setMsgs(null);
    if (open) run(() => api<Json[]>(`/chats/${encodeURIComponent(open)}`).then(setMsgs));
  }, [open, run]);

  const del = () => {
    if (!open || !confirm(tr("Delete this conversation permanently?"))) return;
    run(async () => {
      await api(`/chats/${encodeURIComponent(open)}`, send("DELETE"));
      setSessions((s) => s?.filter((x) => x.session_id !== open) ?? null);
      setOpen(null);
    }, tr("Conversation deleted"));
  };

  const meta = sessions?.find((s) => s.session_id === open);

  return (
    <div className="grid h-[calc(100dvh-210px)] min-h-[480px] gap-4 lg:grid-cols-[340px_1fr]">
      <div className={`flex min-h-0 flex-col rounded-2xl border border-ink-line bg-ink-3/80 ${open ? "hidden lg:flex" : "flex"}`}>
        <div className="border-b border-ink-line/70 p-3">
          <div data-tour="chats-search" className="relative">
            <Search size={15} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-mute" />
            <input className="input py-2.5 ps-9" placeholder={tr("Search messages…")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
          {!sessions && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-16" />)}
          {sessions?.length === 0 && <p className="p-4 text-center text-sm text-mute">{q ? tr("No conversation mentions that.") : tr("No conversations yet.")}</p>}
          {sessions?.map((s) => (
            <button
              key={s.session_id}
              onClick={() => setOpen(s.session_id)}
              className={`block w-full rounded-xl p-3 text-start transition ${open === s.session_id ? "bg-aq/15" : "hover:bg-white/[0.04]"}`}
            >
              <span className="flex items-center gap-2 text-xs">
                <span className="rounded bg-white/5 px-1.5 py-0.5 font-bold uppercase text-mute">{s.site === "trading" ? tr("Trading") : tr("AI")}</span>
                <span className="text-mute">{trx("{0} msgs", s.messages)}</span>
                <span className="ms-auto text-mute">{ago(s.last)}</span>
              </span>
              <span className="mt-1.5 line-clamp-2 text-left text-sm text-[#c9d7ea]" dir="auto">{s.preview || "…"}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={`min-h-0 flex-col rounded-2xl border border-ink-line bg-ink-3/80 ${open ? "flex" : "hidden lg:flex"}`}>
        {!open ? (
          <div className="grid flex-1 place-items-center">
            <Empty icon={MessageSquare} title={tr("Pick a conversation")} text={tr("Read what visitors asked Algo, to spot common questions and hot leads.")} />
          </div>
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-ink-line/70 px-4 py-3">
              <button onClick={() => setOpen(null)} className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-8 sm:w-8 hover:bg-white/5 lg:hidden" aria-label={tr("Back")}>
                <ArrowLeft size={18} />
              </button>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold">{trx("Conversation on the {0} site", meta?.site === "trading" ? tr("Trading") : tr("AI"))}</p>
                {meta && <p className="text-xs text-mute">{trx("Started {0}", fmt(meta.started))}</p>}
              </div>
              <button onClick={del} className="grid h-10 w-10 place-items-center rounded-lg text-mute sm:h-9 sm:w-9 hover:bg-rose-500/10 hover:text-rose-300" aria-label={tr("Delete conversation")}>
                <Trash2 size={16} />
              </button>
            </header>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
              {!msgs && <Skeleton className="h-20" />}
              {msgs?.map((m, i) => {
                const mine = m.role === "user";
                return (
                  <div key={i} className={`flex items-end gap-2 ${mine ? "flex-row-reverse" : ""}`}>
                    <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${mine ? "bg-white/10" : "bg-aq/20 text-aq-light"}`}>{mine ? <User size={14} /> : <Bot size={14} />}</span>
                    <div className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${mine ? "rounded-ee-md bg-aq-strong text-white" : "rounded-es-md border border-ink-line bg-ink"}`}>
                      <span className="block" dir={/[\u0600-\u06ff]/.test(m.content) ? "rtl" : "ltr"}>{m.content}</span>
                      <span className={`mt-1 block text-[12px] sm:text-[10px] ${mine ? "text-white" : "text-mute"}`}>{fmt(m.created_at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
