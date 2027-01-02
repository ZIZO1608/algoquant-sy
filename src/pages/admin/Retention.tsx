import { Repeat } from "lucide-react";
import { Panel } from "./kit";
import { fmtDay, num } from "./lib";
import { tr, trx } from "./tr";

// Do people keep using the site, or come once from an advert and never again? (server/retention.mjs counts it)

type Group = { people: number; back: number; once: number; early: number; active: number };
export type RetentionData = { days: number; total: Group; by: Record<string, Group>; weeks: { from: string; people: number; later: (number | null)[] }[]; withId: number; views: number };

const SOURCE: [string, string][] = [["ad", "Paid ad"], ["social", "Social media"], ["search", "Google and search"], ["other", "Another site"], ["direct", "Direct or unknown"]];
const share = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

export function RetentionPanel({ r }: { r: RetentionData }) {
  const { total } = r;
  const known = total.people - total.early; // whoever came first today couldn't have come back yet
  const cells: [string, number, string, string][] = [
    [tr("Came back another day"), total.back, share(total.back, known), "text-emerald-300"],
    [tr("Came once and never again"), total.once, share(total.once, known), "text-rose-300"],
    [tr("Still using it this week"), total.active, share(total.active, known), "text-aq-light"],
  ];
  return (
    <Panel title={tr("Who stays and who leaves")} tour="overview-retention">
      {total.people === 0 ? (
        <p className="py-4 text-center text-sm text-mute">{tr("No new visitors with cookies accepted in this period yet.")}</p>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-2 text-sm text-mute"><Repeat size={15} className="text-aq-light" /> {trx("{0} new visitors in the last {1} days", <b key="n" className="text-white">{num(total.people)}</b>, r.days)}{total.early > 0 && <span>· {trx("{0} came for the first time today, too early to count", num(total.early))}</span>}</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {cells.map(([name, n, p, c]) => (
              <div key={name} className="rounded-xl border border-ink-line bg-ink/50 p-4">
                <p className={`text-3xl font-extrabold tabular-nums ${c}`}>{p}</p>
                <p className="mt-1 text-sm font-semibold">{name}</p>
                <p className="text-xs text-mute">{trx("{0} people", num(n))}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <div className="min-w-0 overflow-x-auto">
              <p className="mb-2 text-xs font-bold text-mute">{tr("By where they came from")}</p>
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-mute"><th className="py-1.5 text-start font-medium">{tr("Source")}</th><th className="py-1.5 text-end font-medium">{tr("New")}</th><th className="py-1.5 text-end font-medium">{tr("Came back")}</th><th className="py-1.5 text-end font-medium">{tr("Once only")}</th></tr></thead>
                <tbody>
                  {SOURCE.filter(([id]) => id === "ad" || r.by[id]?.people).map(([id, name]) => {
                    const g = r.by[id];
                    return (
                      <tr key={id} className="border-t border-ink-line/60">
                        <td className="py-2 font-semibold">{tr(name)}</td>
                        <td className="py-2 text-end tabular-nums">{num(g.people)}</td>
                        <td className="py-2 text-end tabular-nums text-emerald-300">{num(g.back)} <span className="text-xs text-mute">{share(g.back, g.people - g.early)}</span></td>
                        <td className="py-2 text-end tabular-nums text-rose-300">{num(g.once)} <span className="text-xs text-mute">{share(g.once, g.people - g.early)}</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="min-w-0 overflow-x-auto">
              <p className="mb-2 text-xs font-bold text-mute">{tr("Week by week: how many of them came again")}</p>
              <table className="w-full text-sm">
                <thead><tr className="text-xs text-mute"><th className="py-1.5 text-start font-medium">{tr("First came in the week of")}</th><th className="py-1.5 text-end font-medium">{tr("New")}</th>{[1, 2, 3, 4].map((n) => <th key={n} className="py-1.5 text-end font-medium">{tr("+{0} wk", n)}</th>)}</tr></thead>
                <tbody>
                  {r.weeks.map((w) => (
                    <tr key={w.from} className="border-t border-ink-line/60">
                      <td className="whitespace-nowrap py-2">{fmtDay(w.from)}</td>
                      <td className="py-2 text-end tabular-nums">{num(w.people)}</td>
                      {w.later.map((n, i) => <td key={i} className={`py-2 text-end tabular-nums ${n ? "text-emerald-300" : "text-mute"}`}>{n === null ? "·" : share(n, w.people)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      <p className="mt-5 border-t border-ink-line/60 pt-3 text-xs leading-relaxed text-mute">
        {trx("Counts only visitors who accepted cookies ({0} of page views in this period), and one person on two devices counts as two.", share(r.withId, r.views))}{" "}
        {tr("To see paid ads on their own line, add this to the end of every ad's link:")} <bdi dir="ltr" className="whitespace-nowrap select-all rounded bg-white/5 px-1.5 py-0.5 font-mono text-[#c4d4ea]">?utm_source=facebook&amp;utm_medium=paid</bdi>
      </p>
    </Panel>
  );
}
