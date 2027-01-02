// The evidence behind the scalping style: which indicator settings made money on trades of an hour at most.
//
// The year-long study (server/indicators.mjs) can't answer that: it holds until the opposite signal, and its fast charts
// have only 2 to 3 months of prices. So scalping has rules of its own, all measured on those months:
// - in at the open of the next candle, stop 1.5 x ATR(14), target 3 x ATR(14), out after one hour whatever happened
//   ("scalp" in server/optimizer.mjs, the same rule the Indicator Lab tests), and every trade pays the spread;
// - a setting passes only if it made money twice, and by more than luck usually gives: on the older 70% of the prices
//   and again on the last 30%, each with enough trades.
// Most days nothing passes, because the spread is large next to an hour's move. Then the site says so and shows no trade.
import { db } from "./db.mjs";
import { flips, prepare, SCALP_MS, score, summarize, trade } from "./optimizer.mjs";
import { signals } from "./indicator-math.mjs";
import { regimes } from "./regime.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS scalp_study (
  symbol TEXT NOT NULL,
  tf TEXT NOT NULL,
  summary TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (symbol, tf)
) WITHOUT ROWID;
`);

export const SCALP_TFS = ["M5", "M15"];
export const SCALP_LIFE = SCALP_MS;
const MIN_OLD = 30;
const MIN_NEW = 12;
/** The spread may take at most this share of the way to the target. */
const MAX_COST_SHARE = 1 / 3;
export const costFits = (cost, entry, target) => cost <= (Math.abs(target - entry) / entry) * MAX_COST_SHARE;

const beatsLuck = (trades, min) => trades.length >= min && summarize(trades).net > 0 && score(trades.map((x) => x[5]), min) >= 1;
/** Made money on the older prices and again on the ones after them. */
export const passes = (older, unseen) => beatsLuck(older, MIN_OLD) && beatsLuck(unseen, MIN_NEW);

const tick = () => new Promise((r) => setImmediate(r));
const row = (trades) => {
  const s = summarize(trades);
  return [s.n, s.wins, s.net, s.pf];
};

/** Every setting on one chart. `good` has the ones that passed: y = all its trades, old / unseen = the two parts, reg = by market state. */
export async function studyScalp(b, settings, cost) {
  const pre = prepare(b);
  const reg = regimes(b);
  const good = [];
  let tested = 0;
  for (const [ind, list] of Object.entries(settings)) {
    await tick();
    for (const [k, p] of list.entries()) {
      tested++;
      const sig = flips(signals(ind, p, b));
      const both = (part) => [1, -1].flatMap((side) => trade(sig, side, b, pre, "scalp", [], cost, part));
      const older = both({ to: pre.split });
      const unseen = both({ from: pre.split });
      if (!passes(older, unseen)) continue;
      const all = [...older, ...unseen];
      const byReg = {};
      for (const x of all) {
        const id = reg.id[x[0] - 1];
        if (!id) continue;
        const v = (byReg[id] ||= [0, 0, 0]);
        v[0]++;
        if (x[5] > 0) v[1]++;
        v[2] += x[5];
      }
      good.push({ ind, k, p, y: row(all), old: row(older), unseen: row(unseen), reg: byReg });
    }
  }
  return { from: b.t[0], split: b.t[pre.split], to: b.t.at(-1), bars: b.t.length, tested, good };
}

const save = db.prepare(`INSERT INTO scalp_study (symbol, tf, summary, updated_at) VALUES (?, ?, ?, ?)
  ON CONFLICT (symbol, tf) DO UPDATE SET summary = excluded.summary, updated_at = excluded.updated_at`);
const read = db.prepare("SELECT summary FROM scalp_study WHERE symbol = ? AND tf = ?");
/** parsed rows: `${symbol}:${tf}` -> summary, or null when it was never tested */
const cache = new Map();
export function saveScalpStudy(symbol, tf, summary) {
  save.run(symbol, tf, JSON.stringify(summary), new Date().toISOString());
  cache.delete(`${symbol}:${tf}`);
}
export function scalpStudyOf(symbol, tf) {
  const key = `${symbol}:${tf}`;
  if (!cache.has(key)) cache.set(key, JSON.parse(read.get(symbol, tf)?.summary ?? "null"));
  return cache.get(key);
}
export const scalpStudied = () => Boolean(db.prepare("SELECT 1 FROM scalp_study LIMIT 1").get());
