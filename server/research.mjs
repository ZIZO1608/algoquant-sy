// The AlgoQuant Research Engine (research/, its own container) and this site:
//   GET /api/engine/bars/:symbol   the engine reads Orbex prices here, with the shared key
//   GET /api/v1/*                  visitors read published results only; the engine has already left out everything else
//   /api/admin/research/*          the admin: studies, reasons, approvals and the owner's decisions
// Off until AQRE_URL and AQRE_KEY are set, and hidden from visitors until feature_quant is on. The engine never trades.
import { createHash, timingSafeEqual } from "node:crypto";
import { getSettings } from "./db.mjs";
import { rawBars } from "./history.mjs";
import { INSTRUMENTS, yahoo } from "./indicators.mjs";

const HOUR = 3600_000;
const YAHOO = { M5: ["5m", "60d", HOUR / 12], H1: ["1h", "730d", HOUR] };
const CACHE_MS = 10_000;
const MAX_CACHED = 500;
const digest = (v) => createHash("sha256").update(String(v)).digest();

const NAME = /^[A-Za-z0-9_]{1,20}$/;
/** What a visitor may ask for, and the parameters that are passed on. Anything else never reaches the engine. */
const PUBLIC = {
  symbols: ["mode"],
  indicators: ["mode", "symbol"],
  winners: ["mode", "symbol", "indicator"],
  "signals/latest": ["mode", "symbol", "indicator"],
  series: ["winner_version"],
};

export class EngineError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const config = () => ({ url: (process.env.AQRE_URL || "").replace(/\/+$/, ""), key: process.env.AQRE_KEY || "" });
export const engineReady = () => Boolean(config().url && config().key.length >= 24);

/** Asks the engine. Throws an EngineError with a message the admin can read. */
async function ask(path, body) {
  if (!engineReady()) throw new EngineError(503, "The research engine isn't connected. Set AQRE_URL and AQRE_KEY on the server.");
  const { url, key } = config();
  let r;
  try {
    r = await fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: { "X-AQRE-Key": key, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new EngineError(503, "The research engine doesn't answer.");
  }
  const j = await r.json().catch(() => null);
  if (r.ok && j) return j;
  if (r.status === 401) throw new EngineError(503, "The engine refused our key: AQRE_KEY must be the same on both.");
  if (r.status >= 500 || !j) throw new EngineError(502, "The research engine had an error. Its log says more.");
  throw new EngineError(r.status, typeof j.detail === "string" ? j.detail : "The engine didn't accept that.");
}
const fail = (c, e) => {
  if (!(e instanceof EngineError)) console.error("[research]", e);
  return c.json({ error: e instanceof EngineError ? e.message : "Something went wrong." }, e instanceof EngineError ? e.status : 500);
};

export function addResearchRoutes(app, { limited, ipOf }) {
  if (process.env.AQRE_KEY && process.env.AQRE_KEY.length < 24) console.error("[research] AQRE_KEY is shorter than 24 characters: the research engine stays off");

  // Candles for the engine, the one still forming included (it uses only its opening price).
  app.get("/api/engine/bars/:symbol", async (c) => {
    const { key } = config();
    if (key.length < 24) return c.json({ error: "off" }, 403);
    if (limited(`engine:${ipOf(c)}`, 240, 60_000)) return c.json({ error: "slow down" }, 429);
    if (!timingSafeEqual(digest(c.req.header("x-aqre-key") || ""), digest(key))) return c.json({ error: "key" }, 401);
    const inst = INSTRUMENTS.find((i) => i.id === c.req.param("symbol"));
    const base = c.req.query("base");
    const from = Number(c.req.query("from") || 0);
    if (!inst || !YAHOO[base] || !Number.isFinite(from)) return c.json({ error: "unknown market or candles" }, 400);
    if (c.req.query("provider") === "yahoo") {
      // only for trying the engine out: nothing studied on these prices can be published (publishable_providers)
      try {
        const b = await yahoo(inst.y, ...YAHOO[base]);
        return c.json({ rows: b.t.map((t, i) => [t, b.o[i], b.h[i], b.l[i], b.c[i]]).filter((r) => r[0] >= from) });
      } catch {
        return c.json({ error: "no prices from Yahoo" }, 502);
      }
    }
    const rows = rawBars(inst.id, base, from);
    return rows ? c.json({ rows }) : c.json({ error: "Orbex's history isn't complete yet" }, 409);
  });

  /** path -> { at, answer }: many visitors, one question to the engine every few seconds */
  const cache = new Map();
  const read = (path) => {
    const had = cache.get(path);
    if (had && Date.now() - had.at < CACHE_MS) return had.answer;
    if (cache.size >= MAX_CACHED) cache.clear();
    const answer = ask(path);
    cache.set(path, { at: Date.now(), answer });
    answer.catch(() => cache.delete(path));
    return answer;
  };
  const visitors = async (c, path) => {
    c.header("Cache-Control", "no-store");
    if (getSettings().feature_quant !== "1") return c.json({ error: "not found" }, 404);
    if (limited(`quant:${ipOf(c)}`, 90, 60_000)) return c.json({ error: "slow down" }, 429);
    try {
      return c.json(await read(path));
    } catch (e) {
      // no technical detail for visitors
      return c.json({ error: "unavailable" }, e instanceof EngineError && (e.status === 400 || e.status === 404) ? e.status : 503);
    }
  };
  for (const [path, names] of Object.entries(PUBLIC))
    app.get(`/api/v1/${path}`, (c) => {
      const q = new URLSearchParams();
      for (const n of names) {
        const v = c.req.query(n) || "";
        if (!(n === "winner_version" ? /^[a-z0-9_-]{5,60}$/ : NAME).test(v)) return c.json({ error: `missing or bad ${n}` }, 400);
        q.set(n, v);
      }
      return visitors(c, `/v1/${path}?${q}`);
    });
  app.get("/api/v1/signals/:id", (c) => (/^evt-\d{1,11}$/.test(c.req.param("id")) ? visitors(c, `/v1/signals/${c.req.param("id")}`) : c.json({ error: "not found" }, 404)));
}

export function addResearchAdminRoutes(admin, { audit }) {
  const get = (route, path) =>
    admin.get(route, async (c) => {
      try {
        return c.json(await ask(path(c)));
      } catch (e) {
        return fail(c, e);
      }
    });
  get("/research/overview", () => "/admin/overview");
  get("/research/runs", (c) => `/admin/runs?${new URLSearchParams(["mode", "symbol", "indicator"].map((k) => [k, c.req.query(k) || ""]))}`);
  get("/research/runs/:id{[0-9]+}", (c) => `/admin/runs/${c.req.param("id")}`);
  get("/research/trials/:id{[0-9]+}", (c) => `/admin/trials/${c.req.param("id")}`);

  const post = (route, path, pick, action, detail) =>
    admin.post(route, async (c) => {
      const b = await c.req.json().catch(() => null);
      if (!b || typeof b !== "object") return c.json({ error: "Nothing was sent." }, 400);
      try {
        // who did it comes from the session, never from the request
        const r = await ask(path, { ...pick(b), actor: c.get("role") });
        audit(c, action(b), detail(b));
        return c.json(r);
      } catch (e) {
        return fail(c, e);
      }
    });
  const key = (b) => ({ mode: String(b.mode), symbol: String(b.symbol), indicator: String(b.indicator) });
  post("/research/runs", "/admin/runs", key, () => "research.study", (b) => `${b.mode} ${b.symbol} ${b.indicator}`);
  post("/research/winners", "/admin/winners", (b) => ({ version: String(b.version), action: String(b.action) }), (b) => `research.${b.action}`, (b) => String(b.version));
  post("/research/policy", "/admin/policy", (b) => ({ change: b.change ?? {} }), () => "research.policy", (b) => Object.keys({ ...b.change, ...b.change?.gates }).filter((k) => k !== "gates").join(", "));
}
