import { Database, Download, ExternalLink, FlaskConical, KeyRound, LogOut, Play, Save, Search, Send } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { AccessCodes } from "./AccessCodes";
import { AiKeyPanel } from "./AiKey";
import { Field, Panel, Skeleton, Toggle, useAction, useToast } from "./kit";
import { ago, api, send, UNAUTHORIZED, type Json } from "./lib";
import { useRole } from "./nav";
import { SiteAdmins } from "./SiteAdmins";

export function Settings() {
  const role = useRole();
  const owner = role === "owner";
  const [s, setS] = useState<Json | null>(null);
  const [saved, setSaved] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const toast = useToast();
  useEffect(() => {
    run(() =>
      api<Json>("/settings").then((v) => {
        setS(v);
        setSaved(v);
      }),
    );
  }, [run]);
  if (!s) return <Skeleton className="h-96 max-w-3xl" />;

  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  const set = (k: string) => (e: { target: { value: string } }) => setS({ ...s, [k]: e.target.value });
  const save = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await api("/settings", send("PUT", s));
      setSaved(s);
    }, "Settings saved");
  };
  const backup = async () => {
    const res = await fetch("/api/admin/backup", { credentials: "same-origin" });
    if (!res.ok) return toast("Backup failed", "error");
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: `algoquant-backup-${new Date().toISOString().slice(0, 10)}.db` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast("Backup downloaded");
  };
  const logoutAll = async () => {
    if (!confirm("Sign out of the admin on every device, this one included?")) return;
    await api("/logout-all", send("POST")).catch(() => null);
    window.dispatchEvent(new Event(UNAUTHORIZED));
  };

  return (
    <div className="grid max-w-5xl gap-5 xl:grid-cols-[1fr_320px]">
      <form onSubmit={save} className="space-y-5">
        {role !== "ai" && <Panel title="Orbex" tour="settings-orbex">
          <Field label="Referral link" hint="Every Orbex button and Orbex logo on the site uses this link. Leave it empty to use AlgoQuant's link (ref_id 1001872). Clicks are counted in Overview.">
            <div className="flex gap-2">
              <input className="input" dir="ltr" value={s.orbex_referral_url} onChange={set("orbex_referral_url")} placeholder="https://www.orbex.com/en/open-real-account?ref_id=1001872" type="url" />
              {s.orbex_referral_url && (
                <a href={s.orbex_referral_url} target="_blank" rel="noreferrer" className="btn-ghost shrink-0 px-3" aria-label="Open link">
                  <ExternalLink size={16} />
                </a>
              )}
            </div>
          </Field>
          <div className="mt-5">
            <Field label="Free practice trades" hint="How many demo trades before the Orbex button appears.">
              <input className="input max-w-[140px]" type="number" min={1} max={50} value={s.practice_trades} onChange={set("practice_trades")} />
            </Field>
          </div>
          <div className="mt-5">
            <Field label="Brokers a locked bot runs at" hint="Part of the broker's name or of its MetaTrader server name, with commas between them. Empty: orbex. After a change, bots need the new lock code (Bots → edit → Lock).">
              <input className="input" dir="ltr" maxLength={300} value={s.licence_brokers} onChange={set("licence_brokers")} placeholder="orbex" />
            </Field>
          </div>
        </Panel>}

        {owner && <Panel title="Contact details" tour="settings-contact">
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
          </div>
        </Panel>}

        {role !== "ai" && <Panel title="Trading site sections" tour="settings-sections">
          <div className="space-y-5">
            {(
              [
                ["feature_opportunities", "Opportunities", "Hourly setups from the tested indicators."],
                ["feature_insights", "Market view", "The daily text about gold, forex, oil and crypto."],
                ["feature_submissions", "Suggest or sell a bot", "Ideas from visitors and bots from developers."],
              ] as const
            ).map(([k, label, hint]) => (
              <Toggle key={k} checked={s[k] !== "0"} onChange={(v) => setS({ ...s, [k]: v ? "1" : "0" })} label={label} hint={hint} />
            ))}
            <Toggle
              checked={s.feature_trial !== "0"}
              onChange={(v) => setS({ ...s, feature_trial: v ? "1" : "0" })}
              label="Free trial, then lock the levels"
              hint="New visitors see everything for the free days below. After that the open opportunities still show the market, the direction and the reasons, but the entry, stop and target are locked until you give them an access code. Off: everyone sees everything."
            />
            {s.feature_trial !== "0" && (
              <Field label="Free days" hint="Counted from the visitor's first visit, on that browser.">
                <input className="input max-w-[140px]" type="number" min={1} max={365} value={s.trial_days === "" ? 5 : s.trial_days} onChange={set("trial_days")} />
              </Field>
            )}
            <Toggle
              checked={s.feature_mt5 === "1"}
              onChange={(v) => setS({ ...s, feature_mt5: v ? "1" : "0" })}
              label="Accept opportunities on MetaTrader 5"
              hint="Visitors link their account and an accepted opportunity opens a real order. Switch it on only after testing the connector on a demo account."
            />
            <Toggle
              checked={s.feature_quant === "1"}
              onChange={(v) => setS({ ...s, feature_quant: v ? "1" : "0" })}
              label="Tested models"
              hint="The research engine's page for visitors. It only shows models that were approved in Research."
            />
            <Field label="Connector download link" hint="The compiled AlgoQuantConnector.ex5. Starts with https://">
              <input className="input" dir="ltr" value={s.mt5_download_url} onChange={set("mt5_download_url")} placeholder="https://…" />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="New opportunities">
                <Select value={s.opps_mode || "auto"} onChange={(value) => set("opps_mode")({ target: { value } })} options={[{ value: "auto", label: "Publish by themselves" }, { value: "review", label: "Wait for my approval" }]} />
              </Field>
              <Field label="New market view">
                <Select value={s.brief_mode || "auto"} onChange={(value) => set("brief_mode")({ target: { value } })} options={[{ value: "auto", label: "Publish by itself" }, { value: "review", label: "Wait for my approval" }]} />
              </Field>
            </div>
          </div>
        </Panel>}

        {owner && <><Panel title="Legal" tour="settings-legal">
          <p className="mb-4 text-sm text-mute">
            These go into the Terms, the Privacy Policy and the agreement developers sign. Offers to developers stay off until both are filled. Have a lawyer read the texts first.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Company's legal name" hint="As written in its registration.">
              <input className="input" maxLength={200} value={s.legal_entity} onChange={set("legal_entity")} />
            </Field>
            <Field label="Governing law" hint="The country whose courts and laws apply.">
              <input className="input" maxLength={200} value={s.legal_law} onChange={set("legal_law")} />
            </Field>
          </div>
        </Panel>

        <Panel title="Search engine verification">
          <p className="mb-4 text-sm text-mute">
            Paste the code Google Search Console or Bing Webmaster Tools gives you (the whole <code className="text-xs">&lt;meta …&gt;</code> tag is fine too), save, then press Verify
            there. Not needed if you verified Google with a DNS record.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Google verification code" hint="Search Console → Add property → URL prefix → HTML tag">
              <input className="input" dir="ltr" value={s.google_site_verification} onChange={set("google_site_verification")} placeholder="abc123…" />
            </Field>
            <Field label="Bing verification code" hint="Bing Webmaster Tools → Add site → HTML Meta Tag">
              <input className="input" dir="ltr" value={s.bing_site_verification} onChange={set("bing_site_verification")} placeholder="0123ABCD…" />
            </Field>
          </div>
        </Panel>

        </>}

        {role !== "trading" && <><AiKeyPanel />

        <Panel title="AI chats: Algo guide and agent demos" tour="settings-ai">
          <Field label="Model (OpenRouter)" hint="Leave empty to use OPENROUTER_MODEL from the server. Examples: openai/gpt-4o-mini, google/gemini-2.0-flash-001">
            <input className="input" dir="ltr" value={s.openrouter_model} onChange={set("openrouter_model")} />
          </Field>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Field
              label="Algo: messages per visitor"
              hint="How many messages each visitor can send to Algo per 24 hours. The number isn't shown to them. When it runs out, the trading site asks them to open an Orbex account to keep going; visitors with an access code have no limit there. 0 = no limit. Empty = same as the agent demos."
            >
              <input className="input max-w-[140px]" type="number" min={0} max={999} value={s.ai_questions_algo ?? ""} placeholder={String(s.ai_questions_per_bot || 3)} onChange={set("ai_questions_algo")} />
            </Field>
            <Field
              label="Agent demos: questions per bot"
              hint="Each visitor can ask this many questions to each agent demo, per 24 hours. Then they see a “set this up for your business” message with your contact buttons. 0 = no limit."
            >
              <input
                className="input max-w-[140px]"
                type="number"
                min={0}
                max={999}
                value={s.ai_questions_per_bot === "" ? 3 : s.ai_questions_per_bot}
                onChange={set("ai_questions_per_bot")}
              />
            </Field>
            <Field label="Who gets the limit" hint="Phones only: visitors on a computer can ask as much as they like.">
              <Select value={s.ai_questions_scope || "all"} onChange={(value) => set("ai_questions_scope")({ target: { value } })} options={[{ value: "all", label: "Every visitor" }, { value: "mobile", label: "Only visitors on a phone" }]} />
            </Field>
          </div>
          <div className="mt-5">
            <Field
              label="Daily limit for AI replies"
              hint={`Algo chat and the home page demo together, per day (UTC). Past it, visitors get a friendly "busy" reply and you get one alert. 0 turns the AI off. Used today: ${s.ai_calls_today ?? 0}.`}
            >
              <input className="input max-w-[160px]" type="number" min={0} max={999999} value={s.ai_daily_cap} onChange={set("ai_daily_cap")} />
            </Field>
          </div>
        </Panel></>}

        <div data-tour="settings-save" className="sticky bottom-4 z-20 flex items-center gap-3 rounded-2xl border border-ink-line bg-ink-2/95 p-3 backdrop-blur">
          <p className="flex-1 ps-2 text-sm text-mute">{dirty ? "You have unsaved changes" : "All changes saved"}</p>
          <button className="btn-primary px-5 py-2.5" disabled={!dirty || busy}>
            <Save size={16} /> Save settings
          </button>
        </div>
      </form>

      <div className="space-y-5">
        {role !== "ai" && <AccessCodes />}
        {owner && <SiteAdmins />}
        {owner && <Panel title="Data & backup" tour="settings-backup">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-aq/10 text-aq-light">
              <Database size={18} />
            </span>
            <p className="text-sm text-[#c9d7ea]">Download a full copy of the database: leads, chats, bots, prices, stats and settings. Keep one before big changes.</p>
          </div>
          <button type="button" onClick={backup} className="btn-ghost mt-4 w-full py-2.5 text-xs">
            <Download size={15} /> Download backup
          </button>
          {s.offsite_backup?.on ? (
            <p className="mt-3 text-xs text-mute">
              Weekly off-server copy is on.{" "}
              {s.offsite_backup.lastAt ? `Last copy ${ago(s.offsite_backup.lastAt)}.` : "The first copy is made within the hour."}
              {s.offsite_backup.error && <span className="block text-amber-300">Last try failed: {s.offsite_backup.error}</span>}
            </p>
          ) : (
            <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
              Backups are only on this server. Download one now and then.
            </p>
          )}
        </Panel>}
        <Panel title="Security" tour="settings-security">
          <p className="text-sm text-[#c9d7ea]">Lost a phone or shared a computer? This ends {owner ? "every admin session of yours" : "every session of yours"}, here and on all other devices.</p>
          <button type="button" onClick={logoutAll} className="btn-ghost mt-4 w-full py-2.5 text-xs">
            <LogOut size={15} /> Sign out of all devices
          </button>
          <ChangePassword />
        </Panel>
        {role !== "ai" && <IndicatorStudy />}
        {owner && <SearchEngines />}
        {owner && <Panel title="Sites">
          <ul className="space-y-2 text-sm">
            {[
              ["AI site", "ai"],
              ["Trading site", "trading"],
            ].map(([label, sub]) => {
              const host = window.location.hostname.replace(/^(ai|trading|www)\./, "");
              const local = /^(localhost|127\.)/.test(host);
              const href = local ? `/?site=${sub}` : `https://${sub}.${host}`;
              return (
                <li key={sub}>
                  <a href={href} target="_blank" rel="noreferrer" className="flex items-center justify-between rounded-xl border border-ink-line px-3 py-2.5 hover:border-aq/50">
                    {label} <ExternalLink size={14} className="text-mute" />
                  </a>
                </li>
              );
            })}
          </ul>
        </Panel>}
      </div>
    </div>
  );
}

const MIN_PASSWORD = 16;

/** New admin password. The server signs out every other device; this one stays signed in. */
function ChangePassword() {
  const { run, busy } = useAction();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const problem =
    next.length > 0 && next.length < MIN_PASSWORD ? `At least ${MIN_PASSWORD} characters (${next.length} so far).` : again && next !== again ? "The two new passwords don't match." : "";
  const ready = current.length > 0 && next.length >= MIN_PASSWORD && next === again;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    run(async () => {
      await api("/password", send("POST", { current, next }));
      setCurrent("");
      setNext("");
      setAgain("");
      setOpen(false);
    }, "Password changed. Other devices are signed out.");
  };

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost mt-2 w-full py-2.5 text-xs">
        <KeyRound size={15} /> Change password
      </button>
    );
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t border-ink-line/70 pt-4">
      <Field label="Current password">
        <input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label="New password" hint={`At least ${MIN_PASSWORD} characters. A short sentence is easy to remember.`}>
        <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label="New password again" hint={problem ? <span className="text-amber-300">{problem}</span> : undefined}>
        <input className="input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1 py-2.5 text-xs" disabled={busy} onClick={() => setOpen(false)}>
          Cancel
        </button>
        <button type="submit" className="btn-primary flex-1 whitespace-nowrap px-3 py-2.5 text-xs sm:px-5" disabled={busy || !ready}>
          <KeyRound size={15} /> {busy ? "Saving…" : "Save password"}
        </button>
      </div>
    </form>
  );
}

/** Sitemaps to submit, and the automatic IndexNow pings (Bing, Yandex and the AI search engines that use Bing). */
function SearchEngines() {
  const [st, setSt] = useState<Json | null>(null);
  const { run, busy } = useAction();
  useEffect(() => {
    api<Json>("/indexing").then(setSt).catch(() => setSt(null));
  }, []);
  if (!st) return null;
  const submit = () => run(async () => setSt((await api<Json>("/indexing/submit", send("POST"))).status), "All pages sent to search engines");
  const last = st.last as Json | null;
  return (
    <Panel title="Search engines">
      <div className="space-y-3 text-sm">
        <p className="flex items-start gap-2 text-[#c9d7ea]">
          <Search size={16} className="mt-0.5 shrink-0 text-aq-light" /> Submit these in Google Search Console (Sitemaps) and Bing Webmaster Tools:
        </p>
        {st.origins ? (
          <ul className="space-y-1.5">
            {(["ai", "trading"] as const).map((k) => (
              <li key={k}>
                <a href={`${st.origins[k]}/sitemap.xml`} target="_blank" rel="noreferrer" className="block truncate rounded-lg border border-ink-line px-3 py-2 text-xs hover:border-aq/50" dir="ltr">
                  {st.origins[k].replace("https://", "")}/sitemap.xml
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-mute">Shown on the live server (ROOT_DOMAIN set).</p>
        )}
        <div className="border-t border-ink-line/70 pt-3">
          <p className="font-semibold">Automatic updates (IndexNow)</p>
          <p className="mt-1 text-xs text-mute">
            {st.on
              ? "When you change bots, prices or services, Bing and others are told within a minute. All pages are sent after each update of the site."
              : "Runs only on the live server."}
          </p>
          {last && (
            <p className="mt-2 text-xs text-mute">
              Last sent {ago(last.at)}:{" "}
              {(last.results as Json[]).map((r) => `${r.site === "ai" ? "AI" : "Trading"} ${r.n} pages ${r.ok ? "✓" : `✗ ${r.status}`}`).join(" · ")}
            </p>
          )}
          {st.on && (
            <button type="button" onClick={submit} disabled={busy} className="btn-ghost mt-3 w-full py-2.5 text-xs">
              <Send size={15} /> Send all pages now
            </button>
          )}
        </div>
        <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-aq-light hover:underline sm:min-h-0">
          Open Google Search Console <ExternalLink size={12} />
        </a>
      </div>
    </Panel>
  );
}

/** The daily indicator study behind /indicators on the trading site (server/indicators.mjs). */
function IndicatorStudy() {
  const [st, setSt] = useState<Json | null>(null);
  const { run, busy } = useAction();
  const load = () => api<Json>("/indicators").then(setSt).catch(() => setSt(null));
  useEffect(() => {
    load();
  }, []);
  // while it runs, check every few seconds
  useEffect(() => {
    if (!st?.running) return;
    const id = setInterval(load, 4000);
    return () => clearInterval(id);
  }, [st?.running]);
  if (!st) return null;
  const failed = (st.markets as Json[]).filter((m) => m.error);
  const missing = (st.markets as Json[]).filter((m) => !m.updatedAt);
  return (
    <Panel title="Indicator study">
      <div className="space-y-3 text-sm">
        <p className="flex items-start gap-2 text-[#c9d7ea]">
          <FlaskConical size={16} className="mt-0.5 shrink-0 text-aq-light" /> Tests every indicator setting on 11 markets. Runs by itself every day after 22:00 UTC.
        </p>
        <p className="text-xs text-mute">
          {st.running ? "Running now…" : st.lastUpdate ? `Last updated ${ago(st.lastUpdate)}.` : "Not run yet."}
          {missing.length > 0 && !st.running && ` No results yet for ${missing.map((m) => m.id).join(", ")}.`}
        </p>
        {failed.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-rose-400/30 bg-rose-500/10 p-2 text-xs text-rose-200">
            {failed.map((m) => (
              <li key={m.id}>
                {m.id}: {m.error} (keeps its previous results)
              </li>
            ))}
          </ul>
        )}
        {st.on ? (
          <button
            type="button"
            disabled={busy || st.running}
            onClick={() => run(async () => setSt(await api<Json>("/indicators/run", send("POST"))), "Study started, takes about a minute")}
            className="btn-ghost w-full py-2.5 text-xs"
          >
            <Play size={15} /> Run the study now
          </button>
        ) : (
          <p className="text-xs text-mute">Turned off on this server (INDICATOR_STUDY=off).</p>
        )}
      </div>
    </Panel>
  );
}
