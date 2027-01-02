// The US events of MetaTrader's calendar, kept on disk. orbex.mjs holds only the last message in memory, and the sender
// goes back just one day: without this, Monday's result would be gone by Thursday and everything after a restart.
import { db } from "./db.mjs";
import { orbexCalendar } from "./orbex.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS us_events (
  id TEXT PRIMARY KEY,
  t INTEGER NOT NULL,
  impact INTEGER NOT NULL,
  actual TEXT NOT NULL DEFAULT '',
  forecast TEXT NOT NULL DEFAULT '',
  previous TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL,
  seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS us_events_t ON us_events (t);
`);

const KEEP_MS = 30 * 864e5;
const put = db.prepare(`INSERT INTO us_events (id, t, impact, actual, forecast, previous, name, seen) VALUES (@id, @t, @impact, @actual, @forecast, @previous, @name, @seen)
  ON CONFLICT (id) DO UPDATE SET t = @t, impact = @impact, actual = CASE WHEN @actual = '' THEN actual ELSE @actual END, forecast = @forecast, previous = @previous, name = @name, seen = @seen`);

/**
 * Saves one sent calendar ({ at, events } from orbexCalendar()). An event still to come that is no longer in it was moved
 * or cancelled, so it goes; one that has already happened stays.
 */
export const saveUsEvents = db.transaction(({ at, events }, now = Date.now()) => {
  for (const { cur, ...e } of events) if (cur === "USD") put.run({ ...e, seen: at });
  const last = events.at(-1)?.t;
  if (last) db.prepare("DELETE FROM us_events WHERE t > ? AND t <= ? AND seen < ?").run(now, last, at);
  db.prepare("DELETE FROM us_events WHERE t < ?").run(now - KEEP_MS);
});

let saved = 0;
function sync() {
  const c = orbexCalendar();
  if (!c || c.at === saved) return;
  try {
    saveUsEvents(c);
    saved = c.at;
  } catch (err) {
    console.error(`[calendar] couldn't save: ${err.message}`);
  }
}

/** Is an important US release less than `ms` away, before or after? */
export const usNewsNear = (ms, now = Date.now()) => Boolean(db.prepare("SELECT 1 FROM us_events WHERE impact = 3 AND t BETWEEN ? AND ? LIMIT 1").get(now - ms, now + ms));

/** From the start of any visitor's week to the end of what was sent. */
export function usEvents(now = Date.now()) {
  return {
    at: db.prepare("SELECT MAX(seen) AS at FROM us_events").get().at,
    events: db.prepare("SELECT id, t, impact, actual, forecast, previous, name FROM us_events WHERE t >= ? ORDER BY t, impact DESC, id").all(now - 8 * 864e5),
  };
}

export function addUsCalendarRoute(app, tooMany) {
  setInterval(sync, 60_000).unref();
  app.get("/api/calendar/us", (c) => {
    if (tooMany(c)) return c.json({ error: "slow down" }, 429);
    sync();
    c.header("Cache-Control", "no-store");
    return c.json(usEvents());
  });
}
