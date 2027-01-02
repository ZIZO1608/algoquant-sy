import { Database, Download, ExternalLink, FlaskConical, KeyRound, LogOut, Play, Save, Search, Send } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Select } from "../../components/Select";
import { AccessCodes } from "./AccessCodes";
import { AiKeyPanel } from "./AiKey";
import { Field, Panel, Skeleton, Toggle, useAction, useToast } from "./kit";
import { ago, api, send, UNAUTHORIZED, type Json } from "./lib";
import { useRole } from "./nav";
import { SiteAdmins } from "./SiteAdmins";
import { tr, trx } from "./tr";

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
    }, tr("Settings saved"));
  };
  const backup = async () => {
    const res = await fetch("/api/admin/backup", { credentials: "same-origin" });
    if (!res.ok) return toast(tr("Backup failed"), "error");
    const url = URL.createObjectURL(await res.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: `algoquant-backup-${new Date().toISOString().slice(0, 10)}.db` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(tr("Backup downloaded"));
  };
  const logoutAll = async () => {
    if (!confirm(tr("Sign out of the admin on every device, this one included?"))) return;
    await api("/logout-all", send("POST")).catch(() => null);
    window.dispatchEvent(new Event(UNAUTHORIZED));
  };

  return (
    <div className="grid max-w-5xl gap-5 xl:grid-cols-[1fr_320px]">
      <form onSubmit={save} className="space-y-5">
        {role !== "ai" && <Panel title="Orbex" tour="settings-orbex">
          <Field label={tr("Referral link")} hint={tr("Every Orbex button and Orbex logo on the site uses this link. Leave it empty to use AlgoQuant's link (ref_id 1001872). Clicks are counted in Overview.")}>
            <div className="flex gap-2">
              <input className="input" dir="ltr" value={s.orbex_referral_url} onChange={set("orbex_referral_url")} placeholder="https://www.orbex.com/en/open-real-account?ref_id=1001872" type="url" />
              {s.orbex_referral_url && (
                <a href={s.orbex_referral_url} target="_blank" rel="noreferrer" className="btn-ghost shrink-0 px-3" aria-label={tr("Open link")}>
                  <ExternalLink size={16} />
                </a>
              )}
            </div>
          </Field>
          <div className="mt-5">
            <Field label={tr("Free practice trades")} hint={tr("How many demo trades before the Orbex button appears.")}>
              <input className="input max-w-[140px]" type="number" min={1} max={50} value={s.practice_trades} onChange={set("practice_trades")} />
            </Field>
          </div>
          <div className="mt-5">
            <Field label={tr("Brokers a locked bot runs at")} hint={tr("Part of the broker's name or of its MetaTrader server name, with commas between them. Empty: orbex. After a change, bots need the new lock code (Bots → edit → Lock).")}>
              <input className="input" dir="ltr" maxLength={300} value={s.licence_brokers} onChange={set("licence_brokers")} placeholder="orbex" />
            </Field>
          </div>
        </Panel>}

        {owner && <Panel title={tr("Contact details")} tour="settings-contact">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={tr("WhatsApp number")} hint={tr("With country code, e.g. +963 9xx xxx xxx")}>
              <input className="input" dir="ltr" value={s.whatsapp} onChange={set("whatsapp")} />
            </Field>
            <Field label={tr("Email")}>
              <input className="input" dir="ltr" value={s.email} onChange={set("email")} type="email" />
            </Field>
            <Field label={tr("Instagram")}>
              <input className="input" dir="ltr" value={s.instagram} onChange={set("instagram")} placeholder="@algoquant" />
            </Field>
          </div>
        </Panel>}

        {role !== "ai" && <Panel title={tr("Trading site sections")} tour="settings-sections">
          <div className="space-y-5">
            {(
              [
                ["feature_opportunities", tr("Opportunities"), tr("Hourly setups from the tested indicators.")],
                ["feature_insights", tr("Market view"), tr("The daily text about gold, forex, oil and crypto.")],
                ["feature_submissions", tr("Suggest or sell a bot"), tr("Ideas from visitors and bots from developers.")],
              ] as const
            ).map(([k, label, hint]) => (
              <Toggle key={k} checked={s[k] !== "0"} onChange={(v) => setS({ ...s, [k]: v ? "1" : "0" })} label={label} hint={hint} />
            ))}
            <Toggle
              checked={s.feature_trial !== "0"}
              onChange={(v) => setS({ ...s, feature_trial: v ? "1" : "0" })}
              label={tr("Free trial, then lock the levels")}
              hint={tr("New visitors see everything for the free days below. After that the open opportunities still show the market, the direction and the reasons, but the entry, stop and target are locked until you give them an access code. Off: everyone sees everything.")}
            />
            {s.feature_trial !== "0" && (
              <Field label={tr("Free days")} hint={tr("Counted from the visitor's first visit, on that browser.")}>
                <input className="input max-w-[140px]" type="number" min={1} max={365} value={s.trial_days === "" ? 5 : s.trial_days} onChange={set("trial_days")} />
              </Field>
            )}
            <Toggle
              checked={s.feature_mt5 === "1"}
              onChange={(v) => setS({ ...s, feature_mt5: v ? "1" : "0" })}
              label={tr("Accept opportunities on MetaTrader 5")}
              hint={tr("Visitors link their account and an accepted opportunity opens a real order. Switch it on only after testing the connector on a demo account.")}
            />
            <Toggle
              checked={s.feature_quant === "1"}
              onChange={(v) => setS({ ...s, feature_quant: v ? "1" : "0" })}
              label={tr("Tested models")}
              hint={tr("The research engine's page for visitors. It only shows models that were approved in Research.")}
            />
            <Field label={tr("Connector download link")} hint={tr("The compiled AlgoQuantConnector.ex5. Starts with https://")}>
              <input className="input" dir="ltr" value={s.mt5_download_url} onChange={set("mt5_download_url")} placeholder="https://…" />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={tr("Sentence on the opportunities page (Arabic)")} hint={tr("The one line under the title. Empty: the site's own sentence.")}>
                <input className="input" dir="rtl" maxLength={160} value={s.opps_line_ar} onChange={set("opps_line_ar")} placeholder="اختار سوق، وشوف إذا في عليه صفقة هلق." />
              </Field>
              <Field label={tr("Sentence on the opportunities page (English)")}>
                <input className="input" dir="ltr" maxLength={160} value={s.opps_line_en} onChange={set("opps_line_en")} placeholder="Pick a market and see if there's a trade on it now." />
              </Field>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label={tr("New opportunities")}>
                <Select value={s.opps_mode || "auto"} onChange={(value) => set("opps_mode")({ target: { value } })} options={[{ value: "auto", label: tr("Publish by themselves") }, { value: "review", label: tr("Wait for my approval") }]} />
              </Field>
              <Field label={tr("New market view")}>
                <Select value={s.brief_mode || "auto"} onChange={(value) => set("brief_mode")({ target: { value } })} options={[{ value: "auto", label: tr("Publish by itself") }, { value: "review", label: tr("Wait for my approval") }]} />
              </Field>
            </div>
          </div>
        </Panel>}

        {owner && <><Panel title={tr("Legal")} tour="settings-legal">
          <p className="mb-4 text-sm text-mute">{tr("These go into the Terms, the Privacy Policy and the agreement developers sign. Offers to developers stay off until both are filled. Have a lawyer read the texts first.")}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={tr("Company's legal name")} hint={tr("As written in its registration.")}>
              <input className="input" maxLength={200} value={s.legal_entity} onChange={set("legal_entity")} />
            </Field>
            <Field label={tr("Governing law")} hint={tr("The country whose courts and laws apply.")}>
              <input className="input" maxLength={200} value={s.legal_law} onChange={set("legal_law")} />
            </Field>
          </div>
        </Panel>

        <Panel title={tr("Search engine verification")}>
          <p className="mb-4 text-sm text-mute">{trx("Paste the code Google Search Console or Bing Webmaster Tools gives you (the whole {0} tag is fine too), save, then press Verify there. Not needed if you verified Google with a DNS record.", <code className="text-xs">{"<meta …>"}</code>)}</p>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={tr("Google verification code")} hint="Search Console → Add property → URL prefix → HTML tag">
              <input className="input" dir="ltr" value={s.google_site_verification} onChange={set("google_site_verification")} placeholder="abc123…" />
            </Field>
            <Field label={tr("Bing verification code")} hint="Bing Webmaster Tools → Add site → HTML Meta Tag">
              <input className="input" dir="ltr" value={s.bing_site_verification} onChange={set("bing_site_verification")} placeholder="0123ABCD…" />
            </Field>
          </div>
        </Panel>

        </>}

        {role !== "trading" && <><AiKeyPanel />

        <Panel title={tr("AI chats: Algo guide and agent demos")} tour="settings-ai">
          <Field label={tr("Model (OpenRouter)")} hint={tr("Leave empty to use OPENROUTER_MODEL from the server. Examples: openai/gpt-4o-mini, google/gemini-2.0-flash-001")}>
            <input className="input" dir="ltr" value={s.openrouter_model} onChange={set("openrouter_model")} />
          </Field>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Field
              label={tr("Algo: messages per visitor")}
              hint={tr("How many messages each visitor can send to Algo per 24 hours. The number isn't shown to them. When it runs out, the trading site asks them to open an Orbex account to keep going; visitors with an access code have no limit there. 0 = no limit. Empty = same as the agent demos.")}
            >
              <input className="input max-w-[140px]" type="number" min={0} max={999} value={s.ai_questions_algo ?? ""} placeholder={String(s.ai_questions_per_bot || 3)} onChange={set("ai_questions_algo")} />
            </Field>
            <Field
              label={tr("Agent demos: questions per bot")}
              hint={tr("Each visitor can ask this many questions to each agent demo, per 24 hours. Then they see a “set this up for your business” message with your contact buttons. 0 = no limit.")}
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
            <Field label={tr("Who gets the limit")} hint={tr("Phones only: visitors on a computer can ask as much as they like.")}>
              <Select value={s.ai_questions_scope || "all"} onChange={(value) => set("ai_questions_scope")({ target: { value } })} options={[{ value: "all", label: tr("Every visitor") }, { value: "mobile", label: tr("Only visitors on a phone") }]} />
            </Field>
          </div>
          <div className="mt-5">
            <Field
              label={tr("Daily limit for AI replies")}
              hint={tr("Algo chat and the home page demo together, per day (UTC). Past it, visitors get a friendly \"busy\" reply and you get one alert. 0 turns the AI off. Used today: {0}.", s.ai_calls_today ?? 0)}
            >
              <input className="input max-w-[160px]" type="number" min={0} max={999999} value={s.ai_daily_cap} onChange={set("ai_daily_cap")} />
            </Field>
          </div>
        </Panel></>}

        <div data-tour="settings-save" className="sticky bottom-4 z-20 flex items-center gap-3 rounded-2xl border border-ink-line bg-ink-2/95 p-3 backdrop-blur">
          <p className="flex-1 ps-2 text-sm text-mute">{dirty ? tr("You have unsaved changes") : tr("All changes saved")}</p>
          <button className="btn-primary px-5 py-2.5" disabled={!dirty || busy}>
            <Save size={16} />{" "}{tr("Save settings")}</button>
        </div>
      </form>

      <div className="space-y-5">
        {role !== "ai" && <AccessCodes />}
        {owner && <SiteAdmins />}
        {owner && <Panel title={tr("Data & backup")} tour="settings-backup">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-aq/10 text-aq-light">
              <Database size={18} />
            </span>
            <p className="text-sm text-[#c9d7ea]">{tr("Download a full copy of the database: leads, chats, bots, prices, stats and settings. Keep one before big changes.")}</p>
          </div>
          <button type="button" onClick={backup} className="btn-ghost mt-4 w-full py-2.5 text-xs">
            <Download size={15} />{" "}{tr("Download backup")}</button>
          {s.offsite_backup?.on ? (
            <p className="mt-3 text-xs text-mute">{tr("Weekly off-server copy is on.")}{" "}
              {s.offsite_backup.lastAt ? tr("Last copy {0}.", ago(s.offsite_backup.lastAt)) : tr("The first copy is made within the hour.")}
              {s.offsite_backup.error && <span className="block text-amber-300">{trx("Last try failed: {0}", s.offsite_backup.error)}</span>}
            </p>
          ) : (
            <p className="mt-3 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">{tr("Backups are only on this server. Download one now and then.")}</p>
          )}
        </Panel>}
        <Panel title={tr("Security")} tour="settings-security">
          <p className="text-sm text-[#c9d7ea]">{trx("Lost a phone or shared a computer? This ends {0}, here and on all other devices.", owner ? tr("every admin session of yours") : tr("every session of yours"))}</p>
          <button type="button" onClick={logoutAll} className="btn-ghost mt-4 w-full py-2.5 text-xs">
            <LogOut size={15} />{" "}{tr("Sign out of all devices")}</button>
          <ChangePassword />
        </Panel>
        {role !== "ai" && <IndicatorStudy />}
        {owner && <SearchEngines />}
        {owner && <Panel title={tr("Sites")}>
          <ul className="space-y-2 text-sm">
            {[
              [tr("AI site"), "ai"],
              [tr("Trading site"), "trading"],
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
    next.length > 0 && next.length < MIN_PASSWORD ? tr("At least {0} characters ({1} so far).", MIN_PASSWORD, next.length) : again && next !== again ? tr("The two new passwords don't match.") : "";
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
    }, tr("Password changed. Other devices are signed out."));
  };

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="btn-ghost mt-2 w-full py-2.5 text-xs">
        <KeyRound size={15} />{" "}{tr("Change password")}</button>
    );
  return (
    <form onSubmit={submit} className="mt-4 space-y-3 border-t border-ink-line/70 pt-4">
      <Field label={tr("Current password")}>
        <input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
      </Field>
      <Field label={tr("New password")} hint={tr("At least {0} characters. A short sentence is easy to remember.", MIN_PASSWORD)}>
        <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
      </Field>
      <Field label={tr("New password again")} hint={problem ? <span className="text-amber-300">{problem}</span> : undefined}>
        <input className="input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      </Field>
      <div className="flex gap-2">
        <button type="button" className="btn-ghost flex-1 py-2.5 text-xs" disabled={busy} onClick={() => setOpen(false)}>{tr("Cancel")}</button>
        <button type="submit" className="btn-primary flex-1 whitespace-nowrap px-3 py-2.5 text-xs sm:px-5" disabled={busy || !ready}>
          <KeyRound size={15} /> {busy ? tr("Saving…") : tr("Save password")}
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
  const submit = () => run(async () => setSt((await api<Json>("/indexing/submit", send("POST"))).status), tr("All pages sent to search engines"));
  const last = st.last as Json | null;
  return (
    <Panel title={tr("Search engines")}>
      <div className="space-y-3 text-sm">
        <p className="flex items-start gap-2 text-[#c9d7ea]">
          <Search size={16} className="mt-0.5 shrink-0 text-aq-light" />{" "}{tr("Submit these in Google Search Console (Sitemaps) and Bing Webmaster Tools:")}</p>
        {st.origins ? (
          <ul className="space-y-1.5">
            {(["ai", "trading"] as const).map((k) => (
              <li key={k}>
                <a href={`${st.origins[k]}/sitemap.xml`} target="_blank" rel="noreferrer" className="block truncate rounded-lg border border-ink-line px-3 py-2 text-xs hover:border-aq/50" dir="ltr">
                  {st.origins[k].replace("https://", "")}/sitemap.xml</a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-mute">{tr("Shown on the live server (ROOT_DOMAIN set).")}</p>
        )}
        <div className="border-t border-ink-line/70 pt-3">
          <p className="font-semibold">{tr("Automatic updates (IndexNow)")}</p>
          <p className="mt-1 text-xs text-mute">
            {st.on
              ? tr("When you change bots, prices or services, Bing and others are told within a minute. All pages are sent after each update of the site.")
              : tr("Runs only on the live server.")}
          </p>
          {last && (
            <p className="mt-2 text-xs text-mute">{trx("Last sent {0}:", ago(last.at))}{" "}
              {(last.results as Json[]).map((r) => `${r.site === "ai" ? tr("AI") : tr("Trading")} ${r.n} pages ${r.ok ? "✓" : `✗ ${r.status}`}`).join(" · ")}
            </p>
          )}
          {st.on && (
            <button type="button" onClick={submit} disabled={busy} className="btn-ghost mt-3 w-full py-2.5 text-xs">
              <Send size={15} />{" "}{tr("Send all pages now")}</button>
          )}
        </div>
        <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-aq-light hover:underline sm:min-h-0">{tr("Open Google Search Console")}{" "}<ExternalLink size={12} />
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
    <Panel title={tr("Indicator study")}>
      <div className="space-y-3 text-sm">
        <p className="flex items-start gap-2 text-[#c9d7ea]">
          <FlaskConical size={16} className="mt-0.5 shrink-0 text-aq-light" />{" "}{tr("Tests every indicator setting on 11 markets. Runs by itself every day after 22:00 UTC.")}</p>
        <p className="text-xs text-mute">
          {st.running ? tr("Running now…") : st.lastUpdate ? tr("Last updated {0}.", ago(st.lastUpdate)) : tr("Not run yet.")}
          {missing.length > 0 && !st.running && tr(" No results yet for {0}.", missing.map((m) => m.id).join(", "))}
        </p>
        {failed.length > 0 && (
          <ul className="space-y-1 rounded-lg border border-rose-400/30 bg-rose-500/10 p-2 text-xs text-rose-200">
            {failed.map((m) => (
              <li key={m.id}>
                {trx("{0}: {1} (keeps its previous results)", m.id, m.error)}</li>
            ))}
          </ul>
        )}
        {st.on ? (
          <button
            type="button"
            disabled={busy || st.running}
            onClick={() => run(async () => setSt(await api<Json>("/indicators/run", send("POST"))), tr("Study started, takes about a minute"))}
            className="btn-ghost w-full py-2.5 text-xs"
          >
            <Play size={15} />{" "}{tr("Run the study now")}</button>
        ) : (
          <p className="text-xs text-mute">{tr("Turned off on this server (INDICATOR_STUDY=off).")}</p>
        )}
      </div>
    </Panel>
  );
}
