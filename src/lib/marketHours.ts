// When the world's exchanges and the forex sessions are open. No imports, so the tests run it with plain Node
// (server/markethours.test.mjs).
//
// Every hour is kept in the market's own local time and turned into UTC for that exact date, so summer time anywhere is
// right by itself. The holidays were read from each exchange's (or its government's) own calendar in January 2027.

type Hm = [number, number];
export type Exchange = {
  id: string;
  tz: string;
  /** local time; Tokyo and Hong Kong stop for lunch */
  hours: [Hm, Hm][];
  /** full holidays on weekdays, YYYY-MM-DD */
  closed: string[];
  /** days that end early, and when */
  early: Record<string, Hm>;
  /** the last year the two lists above cover */
  through: number;
};

const NY_CLOSED = ["2027-01-01", "2027-01-18", "2027-02-15", "2027-03-26", "2027-05-31", "2027-06-18", "2027-07-05", "2027-09-06", "2027-11-25", "2027-12-24", "2028-01-17", "2028-02-21", "2028-04-14", "2028-05-29", "2028-06-19", "2028-07-04", "2028-09-04", "2028-11-23", "2028-12-25"];
const NY_EARLY: Record<string, Hm> = { "2027-11-26": [13, 0], "2028-07-03": [13, 0], "2028-11-24": [13, 0] };
const NEW_YORK = { tz: "America/New_York", hours: [[[9, 30], [16, 0]]] as [Hm, Hm][], closed: NY_CLOSED, early: NY_EARLY, through: 2028 };

export const EXCHANGES: Exchange[] = [
  { id: "nyse", ...NEW_YORK },
  { id: "nasdaq", ...NEW_YORK },
  {
    id: "london", tz: "Europe/London", hours: [[[8, 0], [16, 30]]], through: 2028,
    closed: ["2027-01-01", "2027-03-26", "2027-03-29", "2027-05-03", "2027-05-31", "2027-08-30", "2027-12-27", "2027-12-28", "2028-01-03", "2028-04-14", "2028-04-17", "2028-05-01", "2028-05-29", "2028-08-28", "2028-12-25", "2028-12-26"],
    early: { "2027-12-24": [12, 30], "2027-12-31": [12, 30], "2028-12-22": [12, 30], "2028-12-29": [12, 30] },
  },
  {
    id: "frankfurt", tz: "Europe/Berlin", hours: [[[9, 0], [17, 30]]], through: 2028, early: {},
    closed: ["2027-01-01", "2027-03-26", "2027-03-29", "2027-12-24", "2027-12-31", "2028-04-14", "2028-04-17", "2028-05-01", "2028-12-25", "2028-12-26"],
  },
  {
    id: "tokyo", tz: "Asia/Tokyo", hours: [[[9, 0], [11, 30]], [[12, 30], [15, 30]]], through: 2027, early: {},
    closed: ["2027-01-01", "2027-01-11", "2027-02-11", "2027-02-23", "2027-03-22", "2027-04-29", "2027-05-03", "2027-05-04", "2027-05-05", "2027-07-19", "2027-08-11", "2027-09-20", "2027-09-23", "2027-10-11", "2027-11-03", "2027-11-23", "2027-12-31"],
  },
  {
    id: "hongkong", tz: "Asia/Hong_Kong", hours: [[[9, 30], [12, 0]], [[13, 0], [16, 0]]], through: 2027,
    closed: ["2027-01-01", "2027-02-08", "2027-02-09", "2027-03-26", "2027-03-29", "2027-04-05", "2027-05-13", "2027-06-09", "2027-07-01", "2027-09-16", "2027-10-01", "2027-10-08", "2027-12-27"],
    early: { "2027-02-05": [12, 0], "2027-12-24": [12, 0], "2027-12-31": [12, 0] },
  },
  {
    id: "sydney", tz: "Australia/Sydney", hours: [[[10, 0], [16, 0]]], through: 2027,
    closed: ["2027-01-01", "2027-01-26", "2027-03-26", "2027-03-29", "2027-06-14", "2027-12-27", "2027-12-28"],
    early: { "2027-12-24": [14, 10], "2027-12-31": [14, 10] },
  },
];

/** The forex sessions as traders count them: the working day of each centre. A convention, not an exchange's rule. */
export const SESSIONS = [
  { id: "sydney", tz: "Australia/Sydney", from: 7, to: 16 },
  { id: "tokyo", tz: "Asia/Tokyo", from: 9, to: 18 },
  { id: "london", tz: "Europe/London", from: 8, to: 17 },
  { id: "newyork", tz: "America/New_York", from: 8, to: 17 },
] as const;

const MIN = 60_000, DAY = 864e5;
const formats = new Map<string, Intl.DateTimeFormat>();
const format = (tz: string) => {
  let f = formats.get(tz);
  if (!f) formats.set(tz, (f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })));
  return f;
};
/** What the clocks of a zone show at this moment, written as if it were UTC. */
export function wall(tz: string, ms: number): number {
  const p: Record<string, number> = {};
  for (const x of format(tz).formatToParts(ms)) if (x.type !== "literal") p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
/** The moment when the clocks of a zone show `day` (UTC midnight of that date) at h:m. */
export function moment(tz: string, day: number, [h, m]: Hm): number {
  const shown = day + (h * 60 + m) * MIN;
  const guess = shown - (wall(tz, shown) - shown);
  return guess + shown - wall(tz, guess); // again, in case the guess landed on the other side of a clock change
}
const midnight = (w: number) => Math.floor(w / DAY) * DAY;
const key = (day: number) => new Date(day).toISOString().slice(0, 10);
const weekend = (day: number) => [0, 6].includes(new Date(day).getUTCDay());

export type Span = { from: number; to: number };
export type DayHours = Span & { parts: Span[]; early: boolean };
/** One local date of an exchange: its hours, or null on a day off. */
export function dayOf(x: Exchange, day: number): DayHours | null {
  if (weekend(day) || x.closed.includes(key(day))) return null;
  const end = x.early[key(day)];
  const before = (a: Hm, b: Hm) => a[0] * 60 + a[1] < b[0] * 60 + b[1];
  const parts = x.hours
    .filter(([from]) => !end || before(from, end))
    .map(([from, to]) => ({ from: moment(x.tz, day, from), to: moment(x.tz, day, end && before(end, to) ? end : to) }));
  return { from: parts[0].from, to: parts.at(-1)!.to, parts, early: Boolean(end) };
}

export type ExchangeState = {
  /** `holiday`: a weekday off. `break`: the lunch stop. `closed`: before, after, or the weekend */
  state: "open" | "break" | "closed" | "holiday";
  /** when it next opens (or closes, while open) */
  next: number;
  /** today's hours while it still has some left, otherwise the next trading day's */
  day: DayHours;
  /** false once we are past the years whose holidays we have */
  known: boolean;
};
export function exchangeState(x: Exchange, now: number): ExchangeState {
  const today = midnight(wall(x.tz, now));
  const known = new Date(today).getUTCFullYear() <= x.through;
  const mine = dayOf(x, today);
  const on = mine?.parts.find((p) => now >= p.from && now < p.to);
  if (on) return { state: "open", next: on.to, day: mine!, known };
  const later = mine?.parts.find((p) => now < p.from);
  if (later) return { state: later === mine!.parts[0] ? "closed" : "break", next: later.from, day: mine!, known };
  const state = !mine && !weekend(today) ? "holiday" : "closed";
  for (let d = today + DAY; ; d += DAY) {
    const day = dayOf(x, d);
    if (day) return { state, next: day.from, day, known };
  }
}

/** Forex runs from Sunday 17:00 to Friday 17:00 in New York. The week this moment is in, or the coming one on a weekend. */
export function forexWeek(now: number): Span {
  const tz = "America/New_York";
  const today = midnight(wall(tz, now));
  const sunday = today - new Date(today).getUTCDay() * DAY;
  const week = (s: number) => ({ from: moment(tz, s, [17, 0]), to: moment(tz, s + 5 * DAY, [17, 0]) });
  // before Sunday 17:00 the coming week is this one; after Friday 17:00 it is the next
  const w = week(sunday);
  return now < w.to ? w : week(sunday + 7 * DAY);
}

export type Session = { id: (typeof SESSIONS)[number]["id"] } & Span;
/** The sessions that touch a stretch of time, cut to the forex week. */
export function sessionsIn({ from, to }: Span): Session[] {
  const out: Session[] = [];
  for (const s of SESSIONS)
    for (let day = midnight(wall(s.tz, from)) - DAY; day < to + DAY; day += DAY) {
      if (weekend(day)) continue;
      const a = moment(s.tz, day, [s.from, 0]), b = moment(s.tz, day, [s.to, 0]);
      const w = forexWeek(a);
      const span = { from: Math.max(a, w.from, from), to: Math.min(b, w.to, to) };
      if (span.from < span.to) out.push({ id: s.id, ...span });
    }
  return out.sort((a, b) => a.from - b.from);
}
/** Where two sessions or more run together. */
export function overlaps(list: Session[]): (Span & { ids: string[] })[] {
  const edges = [...new Set(list.flatMap((s) => [s.from, s.to]))].sort((a, b) => a - b);
  return edges.slice(0, -1).flatMap((from, i) => {
    const ids = list.filter((s) => s.from <= from && s.to >= edges[i + 1]).map((s) => s.id);
    return ids.length > 1 ? [{ from, to: edges[i + 1], ids }] : [];
  });
}

/** The time zones a visitor can read the page in. */
export const ZONES = ["sy", "iq", "lb"] as const;
export type Zone = (typeof ZONES)[number];
/** Syria has stayed on UTC+3 since October 2022. A phone with an older time zone list still moves it back in winter. */
const syria = () => {
  const winter = Date.UTC(2024, 0, 15);
  return wall("Asia/Damascus", winter) - winter === 3 * 60 * MIN ? "Asia/Damascus" : "Etc/GMT-3";
};
let sy = "";
export const zoneTz = (z: Zone) => (z === "iq" ? "Asia/Baghdad" : z === "lb" ? "Asia/Beirut" : (sy ||= syria()));
/** The day a moment falls on in a zone, from its midnight to the next. `add` moves by whole days. */
export function zoneDay(tz: string, now: number, add = 0): Span {
  const day = midnight(wall(tz, now)) + add * DAY;
  return { from: moment(tz, day, [0, 0]), to: moment(tz, day + DAY, [0, 0]) };
}
/** Saturday to Friday: on a weekend this already is the week whose news is coming. */
export function zoneWeek(tz: string, now: number): Span {
  const back = (new Date(midnight(wall(tz, now))).getUTCDay() + 1) % 7;
  return { from: zoneDay(tz, now, -back).from, to: zoneDay(tz, now, 6 - back).to };
}
