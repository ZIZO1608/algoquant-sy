// "Find the best numbers": GET /api/optimize/:symbol. Takes the market's real price history (kept for an hour),
// runs the search in a worker thread (server/optimizer.mjs) and keeps each answer until new prices come.
import { Worker } from "node:worker_threads";
import { barsOf as pricesOf, sourceOf } from "./history.mjs";
import { INSTRUMENTS, TFS, toH4 } from "./indicators.mjs";
import { SCALP_TFS } from "./scalp.mjs";
import { EXITS, GRID, LIMITS, SOURCES, validExit, validParams, VOLS } from "./optimizer.mjs";

const HOUR = 3600_000;
const DAY = 24 * HOUR;

// ---------- price history ----------
/** `${symbol}:${tf}` -> { at, px, bars } */
const history = new Map();
const loading = new Map();
async function barsOf(inst, tf) {
  const src = tf === "H4" ? "H1" : tf;
  const key = `${inst.id}:${src}`;
  const had = history.get(key);
  const px = sourceOf(inst.id);
  if (!had || Date.now() - had.at > HOUR || had.px !== px) {
    if (!loading.has(key))
      loading.set(
        key,
        pricesOf(inst, src, { px })
          .then((bars) => history.set(key, { at: Date.now(), px, bars }))
          .finally(() => loading.delete(key)),
      );
    // an hour-old history is better than none when the price source is down
    await loading.get(key).catch((e) => {
      if (!had) throw e;
    });
  }
  const got = history.get(key);
  return { at: got.at, bars: tf === "H4" ? toH4(got.bars) : got.bars };
}

// ---------- the worker threads ----------
const MAX_RUNNING = 2;
const MAX_WAITING = 12;
const LIMIT_MS = 60_000;
let active = 0;
const waiting = [];
const next = () => {
  if (active >= MAX_RUNNING || !waiting.length) return;
  active++;
  waiting.shift()();
};
function run(bars, job) {
  if (waiting.length >= MAX_WAITING) return Promise.reject(new Error("busy"));
  return new Promise((resolve, reject) => {
    waiting.push(() => {
      const w = new Worker(new URL("./optimize-worker.mjs", import.meta.url), { workerData: { bars, job } });
      const timer = setTimeout(() => w.terminate(), LIMIT_MS);
      w.once("message", resolve);
      w.once("error", reject);
      w.once("exit", () => {
        clearTimeout(timer);
        reject(new Error("stopped")); // does nothing after a result
        active--;
        next();
      });
    });
    next();
  });
}

// ---------- answers ----------
const KEEP = 400;
/** key -> promise of the answer; the same question asked twice at once runs once */
const answers = new Map();
function answer(key, make) {
  if (!answers.has(key)) {
    const p = make();
    answers.set(key, p);
    p.catch(() => answers.delete(key));
    if (answers.size > KEEP) answers.delete(answers.keys().next().value);
  }
  return answers.get(key);
}

const numbers = (v) => (v ? String(v).split(",").slice(0, 8).map(Number) : []);

/**
 * GET /api/optimize/:symbol?tf=H1&ind=rsi&exit=signal|days|sltp|scalp&vol=any|calm|normal|high&src=close|average
 * With p=14,30,70 (and x=5 days, or x=1.5,3 for stop and target in ATR) it tests those numbers instead of searching.
 * `hidden(c, symbol, tf)`: see addIndicatorRoutes.
 */
export function addOptimizeRoutes(app, { limited, ipOf, hidden = () => false }) {
  app.get("/api/optimize/:symbol", async (c) => {
    if (limited(`optimize:${ipOf(c)}`, 30, 60_000)) return c.json({ error: "slow_down" }, 429);
    const inst = INSTRUMENTS.find((i) => i.id === c.req.param("symbol").toUpperCase());
    const q = c.req.query();
    const job = { tf: q.tf || "H1", ind: q.ind || "", exit: q.exit || "signal", vol: q.vol || "any", src: q.src || "close" };
    if (!inst || ![...SCALP_TFS, ...TFS].includes(job.tf) || (job.exit === "scalp" && !SCALP_TFS.includes(job.tf)) || !Object.hasOwn(GRID, job.ind) || !Object.hasOwn(EXITS, job.exit) || !VOLS.includes(job.vol) || !SOURCES.includes(job.src)) return c.json({ error: "bad_request" }, 400);
    if (q.p) {
      job.p = numbers(q.p);
      job.x = numbers(q.x);
      if (!validParams(job.ind, job.p) || !validExit(job.exit, job.x)) return c.json({ error: "numbers", limits: LIMITS[job.ind] }, 400);
    }
    try {
      const { at, bars } = await barsOf(inst, job.tf);
      const key = JSON.stringify([inst.id, at, job]);
      const res = await answer(key, () => run(bars, { ...job, cost: inst.cost }));
      const shut = hidden(c, inst.id, job.tf);
      c.header("Cache-Control", shut ? "no-store" : "private, max-age=300");
      const best = shut ? Object.fromEntries(Object.entries(res.best).map(([k, v]) => [k, v?.last ? { ...v, last: { ...v.last, p: null } } : v])) : res.best;
      return c.json({ symbol: inst.id, ...job, cost: inst.cost, ...res, best });
    } catch (e) {
      const busy = e?.message === "busy";
      if (!busy) console.error(`[optimize] ${inst.id} ${job.tf} ${job.ind}:`, String(e?.message || e).slice(0, 200));
      return c.json({ error: busy ? "busy" : "no_prices" }, 503);
    }
  });
}
