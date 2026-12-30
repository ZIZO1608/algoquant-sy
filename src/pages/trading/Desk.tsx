import { ArrowRight, Bell, BellRing, Bot, FlaskConical, Star, Trash2, Volume2, VolumeX, type LucideIcon } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { MarketIcon } from "../../components/MarketIcon";
import { Fav } from "../../components/Fav";
import { SearchBar } from "../../components/Search";
import { PageHero } from "../../components/ui";
import { INDICATORS, TF_LABEL, type Tf } from "../../content/indicators";
import { IndicatorIcon } from "../../components/IndicatorIcon";
import { useAccount } from "../../lib/account";
import { useConfig } from "../../lib/config";
import { l, useI18n, type L } from "../../lib/i18n";
import { clearDesk, linkPush, loadDesk, readInbox, removeAlert, useDesk, type Alert } from "../../lib/my";
import { setSound, useSound } from "../../lib/sound";
import { AlertDialog, Dialog, fmtPx, fmtWhen, Loading, marketName, pct, Side, sideText, tone, useApi } from "./bits";
import { STYLE_NAME } from "../../lib/style";
import type { Opportunities } from "./Opportunities";

function Block({ title, icon: Icon, action, children, tour }: { title: L; icon: LucideIcon; action?: ReactNode; children: ReactNode; tour?: string }) {
  const { t } = useI18n();
  return (
    <section data-tour={tour} className="card p-5 sm:p-6">
      <div className="mb-4 flex min-h-[44px] items-center gap-2.5">
        <Icon size={20} className="text-aq-light" aria-hidden />
        <h2 className="flex-1 text-lg font-bold">{t(title)}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
const Hint = ({ children }: { children: ReactNode }) => <p className="text-sm leading-relaxed text-mute">{children}</p>;

export default function DeskPage() {
  const { t, lang } = useI18n();
  const desk = useDesk();
  const { bots, indicators, features } = useConfig();
  const { data: ins } = useApi<{ markets: { symbol: string; last: number; d1: number | null }[] }>("/api/insights", 60_000);
  const { data: opps } = useApi<Opportunities>("/api/opportunities", 60_000);
  const guest = useAccount()?.signedIn === false;
  const [adding, setAdding] = useState(false);
  const [wiping, setWiping] = useState(false);
  const sound = useSound();
  useEffect(() => {
    void loadDesk();
    void linkPush(); // a device that already gets our notifications gets the personal ones too
  }, []);
  // seeing the inbox counts as reading it
  useEffect(() => {
    if (!desk.ready) return;
    const id = window.setTimeout(() => void readInbox(), 2500);
    return () => clearTimeout(id);
  }, [desk.ready, desk.inbox.length]);

  const of = (kind: string) => desk.favorites.filter((f) => f.startsWith(`${kind}:`)).map((f) => f.slice(kind.length + 1));
  const name = (x: { name_en: string; name_ar: string }) => t(l(x.name_en || x.name_ar, x.name_ar || x.name_en));
  const favMarkets = of("market");
  const favInd = of("indicator")
    .map((id) => {
      const built = INDICATORS.find((i) => i.id === id);
      const added = indicators.find((i) => `c${i.id}` === id);
      return built ? { id, art: built.id, name: t(built.name), to: `/indicators#ind-${id}` } : added ? { id, art: null, name: name(added), to: "/indicators#catalog" } : null;
    })
    .filter((x) => x !== null);
  const favBots = bots.filter((b) => of("bot").includes(String(b.id)));
  const favOpps = opps ? [...opps.open, ...opps.past].filter((o) => of("opportunity").includes(String(o.id))) : [];
  const none = !favMarkets.length && !favInd.length && !favBots.length && !favOpps.length;
  const alertText = (a: Alert) =>
    a.kind === "price" ? (
      <>{a.spec.dir === "above" ? t(l("goes above", "يصير أعلى من")) : t(l("goes below", "يصير أدنى من"))} <bdi dir="ltr" className="num text-white">{fmtPx(a.spec.price ?? 0)}</bdi></>
    ) : a.kind === "signal" ? (
      <><bdi dir="ltr" className="text-white">{a.spec.label}</bdi> ({t(TF_LABEL[a.spec.tf as Tf])}) {t(sideText(a.spec.side))}</>
    ) : (
      <>{t(l("a new opportunity appears", "تنزل فرصة جديدة"))}{a.spec.style && ` (${t(STYLE_NAME[a.spec.style])})`}</>
    );
  const row = "flex min-h-[52px] items-center gap-3 border-b border-ink-line text-sm last:border-0";

  return (
    <>
      <PageHero title={l("My desk", "مساحتي")} lead={l("Your favourites, alerts and messages in one place. Saved in your account, on every device.", "مفضلتك وتنبيهاتك ورسائلك بمكان واحد. محفوظة بحسابك، على كل أجهزتك.")} />
      <div className="wrap">
        {guest && (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[14px] border border-aq/40 bg-aq/10 p-4 sm:p-5">
            <p className="min-w-0 flex-1 basis-60 text-sm leading-relaxed">{desk.favorites.length + desk.alerts.length > 0 ? t(l("What you saved here moves into your account when you make one or sign in.", "اللي حفظته هون بينتقل لحسابك لما تعمل حساب أو تسجّل دخول.")) : t(l("Favourites and alerts need a free account.", "المفضلة والتنبيهات بدها حساب مجاني."))}</p>
            <Link to="/account?next=/my" className="btn-primary px-4 text-sm">{t(l("Make a free account", "اعمل حساب مجاني"))}</Link>
            <Link to="/account?in=1&next=/my" className="btn-ghost px-4 text-sm">{t(l("Sign in", "تسجيل دخول"))}</Link>
          </div>
        )}
        {!desk.ready ? (
          <Loading />
        ) : (
          <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.3fr_1fr]">
            <Block title={l("Favourites", "المفضلة")} icon={Star} tour="desk-saved">
              {none ? (
                <>
                  <p className="mb-4 text-sm leading-relaxed text-mute">{t(l("Press the star on any market, indicator, bot or opportunity and it shows here.", "اضغط النجمة على أي سوق أو مؤشر أو بوت أو فرصة، وبيطلع هون."))}</p>
                  <SearchBar className="!h-12 !text-sm" />
                </>
              ) : (
                <ul>
                  {favMarkets.map((m) => {
                    const p = ins?.markets.find((x) => x.symbol === m);
                    return (
                      <li key={m} className={row}>
                        <MarketIcon id={m} size={30} />
                        <Link to={`/indicators?s=${m}`} className="min-w-0 flex-1 truncate py-3 font-semibold hover:text-aq-light">{t(marketName(m))}</Link>
                        {p && <span dir="ltr" className="num text-end">{fmtPx(p.last)} {p.d1 != null && <span className={`ms-1 ${tone(p.d1)}`}>{pct(p.d1)}</span>}</span>}
                        <Fav kind="market" id={m} name={t(marketName(m))} />
                      </li>
                    );
                  })}
                  {favOpps.map((o) => (
                    <li key={o.id} className={row}>
                      <MarketIcon id={o.symbol} size={30} />
                      <Link to={`/opportunities#o${o.id}`} className="flex min-w-0 flex-1 items-center gap-2 py-3 font-semibold hover:text-aq-light"><span className="truncate">{t(marketName(o.symbol))}</span> <Side side={o.side} /></Link>
                      <span className="text-xs text-mute">{o.status === "open" ? t(l("Open", "مفتوحة")) : <bdi dir="ltr" className={`num ${tone(o.result ?? 0)}`}>{pct(o.result ?? 0)}</bdi>}</span>
                      <Fav kind="opportunity" id={o.id} name={t(marketName(o.symbol))} />
                    </li>
                  ))}
                  {favInd.map((i) => (
                    <li key={i.id} className={row}>{i.art ? <IndicatorIcon id={i.art} size={30} /> : <FlaskConical size={17} className="text-mute" aria-hidden />}<Link to={i.to} className="min-w-0 flex-1 truncate py-3 font-semibold hover:text-aq-light">{i.name}</Link><Fav kind="indicator" id={i.id} name={i.name} /></li>
                  ))}
                  {favBots.map((b) => (
                    <li key={b.id} className={row}><Bot size={17} className="text-mute" aria-hidden /><Link to={`/bots#bot-${b.id}`} className="min-w-0 flex-1 truncate py-3 font-semibold hover:text-aq-light">{b.name}</Link><Fav kind="bot" id={b.id} name={b.name} /></li>
                  ))}
                </ul>
              )}
            </Block>

            <div className="space-y-4">
              <Block title={l("Messages", "الرسائل")} icon={BellRing}>
                {desk.inbox.length ? (
                  <ul className="max-h-96 overflow-y-auto">
                    {desk.inbox.map((m) => (
                      <li key={m.id} className="border-b border-ink-line last:border-0">
                        <Link to={m.url} className="group flex gap-3 py-3">
                          <span aria-hidden className={`mt-2 h-2 w-2 shrink-0 rounded-full ${m.read ? "bg-white/10" : "bg-aq"}`} />
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold group-hover:text-aq-light">{t(l(m.title_en, m.title_ar))}</span>
                            <span className="block text-sm text-mute">{t(l(m.body_en, m.body_ar))}</span>
                            <span className="text-xs text-mute">{fmtWhen(m.created_at, lang)}</span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Hint>{t(l("When one of your alerts happens, the message shows here.", "لما يصير واحد من تنبيهاتك، بتطلع الرسالة هون."))}</Hint>
                )}
              </Block>

              <Block title={l("Alerts", "التنبيهات")} icon={Bell} action={<button type="button" onClick={() => setAdding(true)} className="btn-ghost h-10 px-3 text-xs">{t(l("Add an alert", "ضيف تنبيه"))}</button>}>
                {desk.alerts.length ? (
                  <ul>
                    {desk.alerts.map((a) => (
                      <li key={a.id} className={`${row} ${a.active ? "" : "opacity-60"}`}>
                        <MarketIcon id={a.symbol} size={30} />
                        <span className="min-w-0 flex-1 py-2.5 text-mute">
                          <b className="font-semibold text-white">{t(marketName(a.symbol))}</b>: {alertText(a)}
                          {a.firedAt && <span className="block text-xs">{t(l("Last time:", "آخر مرة:"))} {fmtWhen(a.firedAt, lang)}</span>}
                        </span>
                        <button type="button" onClick={() => void removeAlert(a.id)} aria-label={`${t(l("Delete the alert on", "احذف تنبيه"))} ${t(marketName(a.symbol))}`} className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-mute hover:bg-white/5 hover:text-rose-300"><Trash2 size={17} /></button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Hint>{t(l("Ask us to tell you when a price is reached, an indicator changes or an opportunity appears.", "خلينا نخبرك لما السعر يوصل لرقم، أو مؤشر يتغيّر، أو تنزل فرصة."))}</Hint>
                )}
                {desk.alerts.length > 0 && !desk.push && <p className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/5 p-3 text-xs leading-relaxed text-amber-200">{t(l("Phone notifications are off on this device. Turn them on with “Get updates” at the bottom of the page.", "إشعارات هالجهاز مطفية. شغّلها من «وصّلني الجديد» بأسفل الصفحة."))}</p>}
              </Block>

              {features.mt5 && (
                <Link to="/connect" className="card card-hover flex items-center gap-3 p-5 text-sm font-semibold">
                  <span className="flex-1">{t(l("My MetaTrader 5 link and orders", "ربط MetaTrader 5 وأوامري"))}</span><ArrowRight size={16} className="nudge rtl:rotate-180" />
                </Link>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" aria-pressed={sound} onClick={() => setSound(!sound)} className="btn-ghost px-4 text-xs">{sound ? <Volume2 size={16} /> : <VolumeX size={16} />} {sound ? t(l("Sounds on", "الأصوات شغّالة")) : t(l("Sounds off", "الأصوات مطفية"))}</button>
                {(desk.favorites.length > 0 || desk.alerts.length > 0 || desk.inbox.length > 0) && <button type="button" onClick={() => setWiping(true)} className="btn-ghost px-4 text-xs"><Trash2 size={16} /> {t(l("Delete my desk", "احذف مساحتي"))}</button>}
              </div>
            </div>
          </div>
        )}
      </div>
      {adding && <AlertDialog onClose={() => setAdding(false)} />}
      {wiping && (
        <Dialog title={t(l("Delete everything on your desk?", "تحذف كل شي بمساحتك؟"))} onClose={() => setWiping(false)}>
          <p className="text-sm leading-relaxed text-[#c4d4ea]">{t(l("Favourites, alerts, messages and your MetaTrader link will be deleted from our server. This can't be undone.", "رح تنحذف المفضلة والتنبيهات والرسائل وربط MetaTrader من السيرفر. ما فيك ترجّعها بعدين."))}</p>
          <div className="mt-5 flex gap-2">
            <button type="button" className="btn flex-1 bg-rose-600 text-white hover:bg-rose-700" onClick={() => void clearDesk().then(() => setWiping(false))}>{t(l("Delete", "احذف"))}</button>
            <button type="button" className="btn-ghost flex-1" onClick={() => setWiping(false)}>{t(l("Keep it", "خلّيها"))}</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
