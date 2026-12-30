import { FileCode2, FolderUp, KeyRound, Trash2, TriangleAlert, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Skeleton, Toggle, useAction, useToast } from "./kit";
import { ago, api, send, UNAUTHORIZED, type Json } from "./lib";
import { tr, trServer, trx } from "./tr";

/** What server/botfiles.mjs accepts. A folder often holds more than that: the rest is skipped and named. */
const TYPES = /\.(ex4|ex5|mq4|mq5|mqh|set|tpl|ini|csv|txt|pdf|zip|json|png|jpe?g)$/i;
const SOURCE = /\.(mq4|mq5|mqh)$/i;
const PROGRAM = /\.(ex4|ex5|zip)$/i;
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** One file per request, with its path inside the folder. api() is for JSON, so this talks to the server itself. */
async function upload(botId: number, file: File, path: string): Promise<Json> {
  const body = new FormData();
  body.append("path", path);
  body.append("file", file);
  const res = await fetch(`/api/admin/bots/${botId}/files`, { method: "POST", body, credentials: "same-origin" });
  if (res.status === 401) window.dispatchEvent(new Event(UNAUTHORIZED));
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(trServer(out.error || "") || tr("{0}: error {1}", path, res.status));
  return out;
}

/** The bot's files, which of them customers get, and the lock that keeps the bot on Orbex. */
export function BotFiles({ bot, onChange }: { bot: Json; onChange: () => void }) {
  const [data, setData] = useState<Json | null>(null);
  const [progress, setProgress] = useState("");
  const { run, busy } = useAction();
  const toast = useToast();
  const folder = useRef<HTMLInputElement>(null);
  const load = useCallback(() => run(() => api<Json>(`/bots/${bot.id}/files`).then(setData)), [run, bot.id]);
  useEffect(() => {
    load();
  }, [load]);
  // not a prop React knows: lets the picker take a whole folder
  useEffect(() => {
    folder.current?.setAttribute("webkitdirectory", "");
  }, [data === null]);

  const changed = (v: Json) => {
    setData(v);
    onChange();
  };
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const all = [...(e.target.files ?? [])];
    e.target.value = "";
    const good = all.filter((f) => TYPES.test(f.name));
    const skipped = all.length - good.length;
    if (!good.length) return void (all.length && toast(tr("None of these files can be used by MetaTrader."), "error"));
    await run(async () => {
      for (const [i, f] of good.entries()) {
        setProgress(tr("Uploading {0} of {1}: {2}", i + 1, good.length, f.name));
        changed(await upload(bot.id, f, f.webkitRelativePath || f.name));
      }
      toast(tr("{0} file{1} uploaded{2}", good.length, good.length === 1 ? "" : "s", skipped ? tr(", {0} skipped (not a MetaTrader file)", skipped) : ""));
    });
    setProgress("");
  };
  const deliver = (f: Json) => run(async () => changed(await api<Json>(`/bots/${bot.id}/files/${f.id}`, send("PATCH", { deliver: !f.deliver }))));
  const remove = (f: Json) => confirm(tr("Delete “{0}”?", f.path)) && run(async () => changed(await api<Json>(`/bots/${bot.id}/files/${f.id}`, send("DELETE"))), tr("File deleted"));
  const lock = (on: boolean) => run(async () => changed(await api<Json>(`/bots/${bot.id}/lock`, send("PUT", { on }))), on ? tr("This bot is now locked") : tr("The lock is off"));

  if (!data) return <Skeleton className="h-40" />;
  const files = data.files as Json[];
  const given = files.filter((f) => f.deliver && !(data.locked && SOURCE.test(f.path)));

  return (
    <div className="space-y-4" data-tour="bot-files">
      <fieldset className="rounded-2xl border border-ink-line p-4">
        <legend className="px-1 text-xs font-bold uppercase tracking-wider text-mute">{tr("Files")}</legend>
        <p className="text-sm text-[#c9d7ea]">{tr("Upload the bot as one file or as a whole folder. Customers sign in, get the bot and download the files marked “Customers get it” (several files come as one .zip).")}</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <label className={`btn-ghost cursor-pointer justify-center px-4 py-2.5 text-xs focus-within:border-aq ${busy ? "pointer-events-none opacity-50" : ""}`}>
            <Upload size={15} />{" "}{tr("Upload files")}<input type="file" multiple className="sr-only" onChange={pick} disabled={busy} />
          </label>
          <label className={`btn-ghost cursor-pointer justify-center px-4 py-2.5 text-xs focus-within:border-aq ${busy ? "pointer-events-none opacity-50" : ""}`}>
            <FolderUp size={15} />{" "}{tr("Upload a folder")}<input ref={folder} type="file" multiple className="sr-only" onChange={pick} disabled={busy} />
          </label>
        </div>
        <p className="mt-2 text-xs text-mute" aria-live="polite">{progress || tr(".ex4, .ex5, .mq4, .mq5, .mqh, .set, .pdf, .zip and similar. 20 MB a file, 60 MB together. The same name again replaces the file.")}</p>

        {files.length > 0 && (
          <ul className="mt-3 divide-y divide-ink-line/60 rounded-xl border border-ink-line">
            {files.map((f) => {
              const source = SOURCE.test(f.path);
              const closed = Boolean(data.locked) && source;
              return (
                <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
                  <FileCode2 size={15} className={`shrink-0 ${source ? "text-amber-300" : "text-aq-light"}`} />
                  <a href={`/api/admin/bots/${bot.id}/files/${f.id}`} className="min-w-0 flex-1 basis-40 break-all font-semibold hover:underline" dir="ltr">
                    {f.path}
                  </a>
                  <span className="text-xs tabular-nums text-mute">{size(f.size)}</span>
                  <label className={`inline-flex min-h-10 items-center gap-2 text-xs font-semibold sm:min-h-0 ${closed ? "text-mute" : "cursor-pointer text-[#c9d7ea]"}`}>
                    <input type="checkbox" className="h-4 w-4 accent-aq" checked={!!f.deliver && !closed} disabled={busy || closed} onChange={() => deliver(f)} />
                    {closed ? tr("Source code: stays here") : tr("Customers get it")}
                  </label>
                  <button type="button" onClick={() => remove(f)} disabled={busy} className="grid h-10 w-10 place-items-center rounded-lg text-mute hover:text-rose-300 sm:h-8 sm:w-8" aria-label={tr("Delete {0}", f.path)}>
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {files.length > 0 && !given.some((f) => PROGRAM.test(f.path)) && (
          <p className="mt-3 flex gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
            <TriangleAlert size={15} className="shrink-0" />{" "}{tr("Customers get no .ex4, .ex5 or .zip yet. The server can't compile source code: compile it in MetaEditor and upload the result here.")}</p>
        )}
      </fieldset>

      <fieldset className="rounded-2xl border border-ink-line p-4">
        <legend className="px-1 text-xs font-bold uppercase tracking-wider text-mute">{tr("Lock")}</legend>
        <Toggle
          checked={!!data.locked}
          onChange={lock}
          label={tr("Only on Orbex, only on the customer's own account")}
          hint={tr("The bot asks this website before it opens a new trade. It gets a yes only at these brokers: {0}, and only on the MetaTrader account number the customer added.", (data.brokers as string[]).join(", "))}
        />
        {!!data.locked && (
          <>
            {data.seenAt ? (
              <p className="mt-3 text-xs text-emerald-300">{trx("The lock works: a copy of this bot first checked in {0}.", ago(data.seenAt))}</p>
            ) : (
              <p className="mt-3 flex gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                <TriangleAlert size={15} className="shrink-0" />{" "}{tr("No copy of this bot has checked in yet. Until the lock code is inside the bot, it still runs anywhere: a website can't lock a finished file from outside.")}</p>
            )}
            <ol className="mt-3 list-decimal space-y-1.5 ps-5 text-sm text-[#c9d7ea]">
              <li>{tr("Download this bot's lock code and put it next to its .mq5 or .mq4 file.")}</li>
              <li>{trx("Add three lines: {0} at the top, {1} first in OnInit, and {2} before each new trade.", <code className="break-words text-xs text-aq-light">{"#include \"AlgoQuantLicence.mqh\""}</code>, <code className="break-words text-xs text-aq-light">if(!AQ_Start()) return(INIT_FAILED);</code>, <code className="break-words text-xs text-aq-light">if(!AQ_Allowed()) return;</code>)}</li>
              <li>{tr("Compile it, try it on a demo account at Orbex, then upload the .ex5 or .ex4 here.")}</li>
            </ol>
            <a href={`/api/admin/bots/${bot.id}/licence-code`} className="btn-ghost mt-3 px-4 py-2.5 text-xs">
              <KeyRound size={15} />{" "}{tr("Download the lock code")}</a>
            <p className="mt-2 text-xs text-mute">{tr("It holds this bot's secret. Give it only to the person who builds the bot, never to customers.")}</p>
          </>
        )}
      </fieldset>
    </div>
  );
}
