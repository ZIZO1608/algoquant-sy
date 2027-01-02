// Who keeps using the site, and who came once and never again. Counted from the page views of visitors who accepted
// cookies: only they have a number that lets two visits be the same person.

const DAY = 864e5;
/** Days are Syria's (UTC+3): a visit at 23:30 and another at 00:30 are two days there, and that is where the visitors are. */
const OFFSET = 3 * 3600e3;
const dayOf = (ms) => Math.floor((ms + OFFSET) / DAY);
const startOf = (day) => day * DAY - OFFSET;
export const SOURCES = ["ad", "social", "search", "other", "direct"];
/** Came back, and was here in the last so many days: still using the site. */
const ACTIVE_DAYS = 7;

const SEARCH = /(^|\.)(google|bing|yahoo|duckduckgo|yandex|ecosia|baidu)\./i;
const SOCIAL = /(^|\.)(facebook|fb|instagram|tiktok|t|twitter|x|youtube|telegram|whatsapp|linkedin|threads|snapchat|reddit)\.(com|co|me|org|net)$/i;
/** Where a visitor's first page view came from: the tag on the link if there was one, otherwise the page before ours. */
export function sourceOf(src, ref) {
  if (SOURCES.includes(src)) return src;
  let host = "";
  try {
    host = new URL(ref).hostname;
  } catch {
    return "direct";
  }
  // one of our own pages: the visitor moved between our two sites
  if (/(^|\.)algoquant-sy\.com$|localhost$/.test(host)) return "direct";
  return SEARCH.test(host) ? "search" : SOCIAL.test(host) ? "social" : "other";
}

/**
 * @param {{ visitor_id: string, created_at: string, src: string | null, ref: string | null }[]} views every page view with an id, oldest first
 * @param {number} days the people whose first visit was in the last so many days
 */
export function retention(views, days, now = Date.now()) {
  const people = new Map();
  for (const v of views) {
    const day = dayOf(Date.parse(v.created_at));
    const p = people.get(v.visitor_id);
    if (p) p.days.add(day);
    else people.set(v.visitor_id, { first: day, days: new Set([day]), source: sourceOf(v.src, v.ref) });
  }
  const today = dayOf(now);
  const from = today - days + 1;
  const empty = () => ({ people: 0, back: 0, once: 0, early: 0, active: 0 });
  const total = empty();
  const by = Object.fromEntries(SOURCES.map((s) => [s, empty()]));
  const weeks = new Map();
  // the week starts on Saturday, as in Syria (day 0, 1 January 1970, was a Thursday)
  const weekOf = (day) => Math.floor((day + 5) / 7);
  for (const p of people.values()) {
    const list = [...p.days];
    if (p.first >= from) {
      for (const g of [total, by[p.source]]) {
        g.people++;
        // whoever came for the first time today hasn't had a chance to come back yet
        if (p.days.size > 1) g.back++;
        else if (p.first === today) g.early++;
        else g.once++;
        if (p.days.size > 1 && today - Math.max(...list) < ACTIVE_DAYS) g.active++;
      }
    }
    const w = weekOf(p.first);
    if (!weeks.has(w)) weeks.set(w, { people: 0, later: [0, 0, 0, 0] });
    const c = weeks.get(w);
    c.people++;
    for (const n of new Set(list.map((d) => weekOf(d) - w))) if (n >= 1 && n <= 4) c.later[n - 1]++;
  }
  const thisWeek = weekOf(today);
  return {
    days, total, by,
    /** the last eight weeks: how many came for the first time, and how many of them came in each of the four weeks after. null: not over yet */
    weeks: Array.from({ length: 8 }, (_, i) => thisWeek - 7 + i)
      .filter((w) => weeks.has(w))
      .map((w) => ({ from: new Date(startOf(w * 7 - 5) + OFFSET).toISOString().slice(0, 10), people: weeks.get(w).people, later: weeks.get(w).later.map((n, i) => (w + i + 1 > thisWeek ? null : n)) })),
  };
}
