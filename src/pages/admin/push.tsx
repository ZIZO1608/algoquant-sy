import { BellRing, Clock, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { TOPICS, topicLabel } from "../../lib/topics";
import { Field, Modal, Segmented, useAction } from "./kit";
import { ago, api, num, send, type Json } from "./lib";
import { SITE_NAME, useRole } from "./nav";

/** A push message for visitors. `topic` empty = everyone on `site`. */
export type PushMsg = { site: string; topic: string; title_en: string; title_ar: string; body_en: string; body_ar: string; url: string };
/** What the server suggests after a change: a message plus how many it would reach. */
export type PushDraft = PushMsg & { audience: number; lastSentAt: string | null };

export const blankMsg: PushMsg = { site: "all", topic: "", title_en: "", title_ar: "", body_en: "", body_ar: "", url: "/" };

/** Subscribers a message would reach, refreshed when the site or topic changes. */
export function useAudience(m: PushMsg) {
  const [a, setA] = useState<{ n: number; lastSentAt: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    api<Json>(`/push/audience?site=${m.site}&topic=${m.topic}`)
      .then((r) => live && setA({ n: r.n, lastSentAt: r.lastSentAt }))
      .catch(() => live && setA(null));
    return () => {
      live = false;
    };
  }, [m.site, m.topic]);
  return a;
}

/** Title, message, link, who gets it, and a phone preview. Controlled by the parent. */
export function PushComposer({ m, onChange, lockAudience = false }: { m: PushMsg; onChange: (m: PushMsg) => void; lockAudience?: boolean }) {
  const role = useRole();
  const [preview, setPreview] = useState<"en" | "ar">("en");
  const set = (k: keyof PushMsg) => (e: { target: { value: string } }) => onChange({ ...m, [k]: e.target.value });
  const siteTopics = m.site === "ai" || m.site === "trading" ? TOPICS[m.site] : [];
  const pTitle = preview === "ar" ? m.title_ar || m.title_en : m.title_en || m.title_ar;
  const pBody = preview === "ar" ? m.body_ar || m.body_en : m.body_en || m.body_ar;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
      <div className="space-y-4">
        {lockAudience ? (
          <p className="text-sm text-mute">
            To <b className="text-white">{m.site === "ai" ? "AI site" : "Trading site"}</b> visitors who follow <b className="text-white">{topicLabel(m.topic) || "everything"}</b>
          </p>
        ) : (
          <div className="flex flex-wrap gap-4">
            <Field label="Send to">
              {role !== "owner" ? (
                <p className="py-2 text-sm font-semibold">{SITE_NAME[role]} visitors</p>
              ) : (
              <Segmented
                value={m.site}
                onChange={(v) => onChange({ ...m, site: v, topic: "" })}
                options={[
                  { id: "all", label: "Everyone" },
                  { id: "ai", label: "AI site" },
                  { id: "trading", label: "Trading site" },
                ]}
              />
              )}
            </Field>
            {siteTopics.length > 0 && (
              <Field label="Only people who follow">
                <Segmented value={m.topic} onChange={(v) => onChange({ ...m, topic: v })} options={[{ id: "", label: "Anything" }, ...siteTopics.map((t) => ({ id: t.id, label: t.admin }))]} />
              </Field>
            )}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title (English)">
            <input className="input" maxLength={80} value={m.title_en} onChange={set("title_en")} placeholder="New bot in the Vault" />
          </Field>
          <Field label="العنوان (عربي)">
            <input className="input" dir="rtl" maxLength={80} value={m.title_ar} onChange={set("title_ar")} placeholder="بوت جديد بالـ Vault" />
          </Field>
          <Field label="Message (English)" hint={`${m.body_en.length}/240`}>
            <textarea className="input" rows={3} maxLength={240} value={m.body_en} onChange={set("body_en")} placeholder="Gold scalper for MT5 is live. Try it free on demo." />
          </Field>
          <Field label="الرسالة (عربي)" hint={`${m.body_ar.length}/240`}>
            <textarea className="input" dir="rtl" rows={3} maxLength={240} value={m.body_ar} onChange={set("body_ar")} placeholder="بوت سكالبينغ للذهب على MT5 صار متاح. جرّبه مجاناً عالديمو." />
          </Field>
        </div>
        <Field label="Opens this page" hint="A path on the visitor's site, e.g. / or /bots or /agents">
          <input className="input" dir="ltr" value={m.url} onChange={set("url")} placeholder="/" />
        </Field>
        <p className="text-xs text-mute">Each visitor gets the language they used on the site. If one language is empty, the other is used.</p>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-wider text-mute">Preview</p>
          <Segmented
            value={preview}
            onChange={setPreview}
            options={[
              { id: "en", label: "EN" },
              { id: "ar", label: "AR" },
            ]}
          />
        </div>
        <div className="rounded-[2rem] border border-ink-line bg-gradient-to-b from-[#0d2547] to-ink p-4 pt-8">
          <p className="mb-6 text-center text-4xl font-light tabular-nums text-white/90">9:41</p>
          <div className="rounded-2xl bg-white/90 p-3 text-ink shadow-xl" dir={preview === "ar" ? "rtl" : "ltr"}>
            <div className="flex items-start gap-2.5">
              <img src="/app/icon-192.png" alt="" className="h-9 w-9 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="flex justify-between text-[12px] sm:text-[11px] text-ink/60">
                  <span className="font-semibold uppercase">AlgoQuant</span>
                  <span>now</span>
                </p>
                <p className="truncate text-sm font-bold">{pTitle || "Your title"}</p>
                <p className="line-clamp-3 text-xs text-ink/80">{pBody || "Your message shows here."}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const RECENT_MS = 6 * 3600_000;

/**
 * Shown after a change worth announcing (new bot, new results, new prices, new service).
 * The message is already written; the admin can edit it, then send it or skip it.
 */
export function PushPrompt({ draft, onClose }: { draft: PushDraft | null; onClose: () => void }) {
  const [m, setM] = useState<PushMsg>(blankMsg);
  const { run, busy } = useAction();
  useEffect(() => {
    if (draft) setM({ site: draft.site, topic: draft.topic, title_en: draft.title_en, title_ar: draft.title_ar, body_en: draft.body_en, body_ar: draft.body_ar, url: draft.url });
  }, [draft]);
  const audience = draft?.audience ?? 0;
  const recent = draft?.lastSentAt && Date.now() - new Date(draft.lastSentAt).getTime() < RECENT_MS;

  const sendIt = () =>
    run(async () => {
      const r = await api<Json>("/broadcasts", send("POST", { ...m, kind: "suggested" }));
      onClose();
      return r;
    }).then((r) => r && alert(`Sent to ${r.sent} device${r.sent === 1 ? "" : "s"}${r.failed ? ` · ${r.failed} could not be reached (removed if expired)` : ""}.`));

  return (
    <Modal open={!!draft} onClose={onClose} title="Tell your visitors?" wide>
      {draft && (
        <div className="space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border border-aq/40 bg-aq/10 p-4 text-sm">
            <BellRing size={18} className="mt-0.5 shrink-0 text-aq-light" />
            <p>
              {audience === 0 ? (
                <>Saved. Nobody follows {topicLabel(draft.topic).toLowerCase()} yet, so there is no one to notify.</>
              ) : (
                <>
                  Saved. We wrote a notification for the <b>{num(audience)}</b> subscriber{audience === 1 ? "" : "s"} who follow <b>{topicLabel(draft.topic).toLowerCase()}</b>. Check it, change anything, then send. Nothing is sent unless you press Send.
                </>
              )}
            </p>
          </div>
          {recent && (
            <p className="flex items-center gap-2 text-xs text-amber-300">
              <Clock size={14} /> This site already got a notification {ago(draft.lastSentAt!)}. Too many in one day makes people turn them off.
            </p>
          )}
          <PushComposer m={m} onChange={setM} lockAudience />
          <div className="flex justify-end gap-2 border-t border-ink-line pt-4">
            <button type="button" className="btn-ghost px-4 py-2.5" onClick={onClose}>
              Skip, don't send
            </button>
            <button className="btn-primary px-4 py-2.5" onClick={sendIt} disabled={busy || audience === 0 || (!m.title_en && !m.title_ar)}>
              <Send size={16} /> Send to {num(audience)}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
