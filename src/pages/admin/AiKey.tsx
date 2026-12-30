import { CheckCircle2, KeyRound, Plug, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Panel, useAction } from "./kit";
import { api, send, type Json } from "./lib";
import { tr, trServer, trx } from "./tr";

const money = (v: number | null | undefined) => (v == null ? "–" : `$${Number(v).toFixed(2)}`);

/**
 * OpenRouter key for the Algo chat and the agent demos. The key is checked with OpenRouter before it is saved,
 * stored encrypted, and never sent back to this page (only its first and last characters).
 */
export function AiKeyPanel() {
  const [st, setSt] = useState<Json | null>(null);
  const [key, setKey] = useState("");
  const [test, setTest] = useState<Json | null>(null);
  const { run, busy } = useAction();

  const load = useCallback(() => run(() => api<Json>("/ai/status").then(setSt)), [run]);
  useEffect(() => {
    load();
  }, [load]);

  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const r = await api<Json>("/ai/key", send("PUT", { key }));
      setKey("");
      setTest(null);
      setSt((s) => ({ ...s, ...r, error: "" }));
    }, tr("Key checked with OpenRouter and saved"));
  };
  const remove = () => {
    if (!confirm(tr("Remove the key saved here? The site then uses OPENROUTER_API_KEY from the server, if there is one."))) return;
    run(async () => {
      await api("/ai/key", send("DELETE"));
      setTest(null);
      await api<Json>("/ai/status").then(setSt);
    }, tr("Key removed"));
  };
  const tryIt = () =>
    run(async () => {
      setTest(null);
      setTest(await api<Json>("/ai/test", send("POST")));
    });

  const source = st?.source as "admin" | "server" | "none" | undefined;
  const info = st?.info as Json | null;

  return (
    <Panel title={tr("AI key (OpenRouter)")}>
      <div className="space-y-4 text-sm">
        <div className="flex items-start gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${source && source !== "none" && !st?.error ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>
            <KeyRound size={18} />
          </span>
          <div className="min-w-0">
            {!st ? (
              <p className="text-mute">{tr("Checking…")}</p>
            ) : source === "none" ? (
              <p className="text-amber-200">{tr("No key yet. The Algo chat and the agent demos are off until you add one.")}</p>
            ) : (
              <>
                <p className="font-semibold">
                  {source === "admin" ? tr("Key saved here") : tr("Key from the server (OPENROUTER_API_KEY)")}{" "}
                  <code className="ms-1 text-xs text-mute" dir="ltr">
                    {st.hint}
                  </code>
                </p>
                {st.error ? (
                  <p className="mt-1 text-amber-200">{trServer(st.error)}</p>
                ) : (
                  info && (
                    <p className="mt-1 text-xs text-mute">
                      {trx("{0}Spent {1}", info.label && <>“{info.label}” · </>, money(info.usage))}
                      {info.limit != null ? tr(" of {0} limit ({1} left)", money(info.limit), money(info.limit_remaining)) : tr(" · no spending limit on this key")}
                    </p>
                  )
                )}
              </>
            )}
            {st?.unreadable && <p className="mt-1 text-xs text-amber-200">{tr("A key was saved but can't be read any more (SESSION_SECRET changed). Paste it again.")}</p>}
          </div>
        </div>

        <form onSubmit={save} className="space-y-2">
          <input
            className="input"
            dir="ltr"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder={source === "admin" ? tr("Paste a new key to replace it") : "sk-or-v1-…"}
            aria-label={tr("OpenRouter API key")}
          />
          <div className="flex flex-wrap gap-2">
            <button className="btn-primary h-10 px-4 text-xs" disabled={busy || !key.trim()}>
              <CheckCircle2 size={15} />{" "}{tr("Check & save key")}</button>
            <button type="button" onClick={tryIt} className="btn-ghost h-10 px-4 text-xs" disabled={busy || source === "none"}>
              <Plug size={15} />{" "}{tr("Send a test message")}</button>
            {source === "admin" && (
              <button type="button" onClick={remove} className="btn-ghost h-10 px-3 text-xs" disabled={busy} aria-label={tr("Remove key")}>
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </form>

        {test && (
          <p className="rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-xs text-emerald-200">{trx("Connected. {0} answered “{1}” in {2} s.", <span dir="ltr">{test.model}</span>, test.reply, (test.ms / 1000).toFixed(1))}</p>
        )}

        <p className="text-xs leading-relaxed text-mute">{tr("Make a key at openrouter.ai → Keys, just for this website, and give it a monthly credit limit there (for example $20) so a busy day can never cost more. The key is checked before it's saved, stored encrypted, and never shown again in full.")}</p>
      </div>
    </Panel>
  );
}
