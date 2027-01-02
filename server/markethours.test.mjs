import { test } from "node:test";
import assert from "node:assert/strict";
import { dayOf, EXCHANGES, exchangeState, forexWeek, overlaps, sessionsIn, wall, zoneDay, zoneTz, zoneWeek } from "../src/lib/marketHours.ts";

const at = (s) => Date.parse(s);
const ex = (id) => EXCHANGES.find((x) => x.id === id);
const iso = (ms) => new Date(ms).toISOString().slice(0, 16);
const hours = (id, day) => {
  const d = dayOf(ex(id), at(`${day}T00:00Z`));
  return d && [iso(d.from), iso(d.to)];
};
/** hh:mm on the clocks of Damascus */
const syria = (ms) => iso(wall(zoneTz("sy"), ms)).slice(11);

test("New York's bell in Syria: 17:30 in the US winter, 16:30 in its summer", () => {
  assert.equal(syria(dayOf(ex("nyse"), at("2027-01-05T00:00Z")).from), "17:30");
  assert.equal(syria(dayOf(ex("nyse"), at("2027-07-06T00:00Z")).from), "16:30");
  // the US changes its clocks on 14 March 2027, two weeks before Europe
  assert.equal(syria(dayOf(ex("nyse"), at("2027-03-12T00:00Z")).from), "17:30");
  assert.equal(syria(dayOf(ex("nyse"), at("2027-03-15T00:00Z")).from), "16:30");
  assert.equal(syria(dayOf(ex("london"), at("2027-03-15T00:00Z")).from), "11:00");
  assert.equal(syria(dayOf(ex("london"), at("2027-03-30T00:00Z")).from), "10:00");
});

test("each exchange's hours in UTC, winter and summer", () => {
  assert.deepEqual(hours("frankfurt", "2027-01-05"), ["2027-01-05T08:00", "2027-01-05T16:30"]);
  assert.deepEqual(hours("tokyo", "2027-01-05"), ["2027-01-05T00:00", "2027-01-05T06:30"]);
  assert.deepEqual(hours("hongkong", "2027-01-05"), ["2027-01-05T01:30", "2027-01-05T08:00"]);
  // Sydney's summer is the northern winter
  assert.deepEqual(hours("sydney", "2027-01-05"), ["2027-01-04T23:00", "2027-01-05T05:00"]);
  assert.deepEqual(hours("sydney", "2027-07-06"), ["2027-07-06T00:00", "2027-07-06T06:00"]);
});

test("open, lunch, closed, weekend and holiday", () => {
  const s = (id, t) => { const r = exchangeState(ex(id), at(t)); return [r.state, iso(r.next)]; };
  assert.deepEqual(s("nyse", "2027-01-05T15:00Z"), ["open", "2027-01-05T21:00"]);
  assert.deepEqual(s("nyse", "2027-01-05T14:29Z"), ["closed", "2027-01-05T14:30"]);
  assert.deepEqual(s("nyse", "2027-01-08T21:00Z"), ["closed", "2027-01-11T14:30"], "Friday's close, to Monday");
  assert.deepEqual(s("tokyo", "2027-01-05T03:00Z"), ["break", "2027-01-05T03:30"]);
  assert.deepEqual(s("nyse", "2027-01-18T15:00Z"), ["holiday", "2027-01-19T14:30"], "Martin Luther King day");
  assert.deepEqual(s("tokyo", "2027-05-03T01:00Z"), ["holiday", "2027-05-06T00:00"], "three days off in a row");
  assert.deepEqual(s("nyse", "2027-01-02T15:00Z"), ["closed", "2027-01-04T14:30"], "a Saturday isn't a holiday");
});

test("days that end early, the lunch half included", () => {
  assert.deepEqual(hours("nyse", "2027-11-26"), ["2027-11-26T14:30", "2027-11-26T18:00"]);
  assert.deepEqual(hours("london", "2027-12-24"), ["2027-12-24T08:00", "2027-12-24T12:30"]);
  const hk = dayOf(ex("hongkong"), at("2027-02-05T00:00Z"));
  assert.ok(hk.early && hk.parts.length === 1 && iso(hk.to) === "2027-02-05T04:00", "no afternoon");
});

test("the holiday lists: real weekdays, in order, and honest about where they end", () => {
  for (const x of EXCHANGES) {
    for (const d of [...x.closed, ...Object.keys(x.early)]) assert.ok(![0, 6].includes(new Date(`${d}T00:00Z`).getUTCDay()), `${x.id} ${d} is a weekend`);
    assert.deepEqual(x.closed, [...new Set(x.closed)].sort(), x.id);
    assert.equal(x.closed.at(-1).slice(0, 4), String(x.through), x.id);
    assert.ok(!exchangeState(x, at(`${x.through + 1}-03-01T12:00Z`)).known, x.id);
    assert.ok(exchangeState(x, at("2027-06-01T12:00Z")).known, x.id);
  }
});

test("the forex week: Sunday to Friday evening in New York", () => {
  const w = (t) => { const r = forexWeek(at(t)); return [iso(r.from), iso(r.to)]; };
  const week = ["2027-01-03T22:00", "2027-01-08T22:00"];
  for (const t of ["2027-01-02T12:00Z", "2027-01-03T12:00Z", "2027-01-04T12:00Z", "2027-01-08T21:59Z"]) assert.deepEqual(w(t), week, t);
  assert.deepEqual(w("2027-01-08T22:00Z"), ["2027-01-10T22:00", "2027-01-15T22:00"]);
});

test("a day of sessions in Syria, and where they meet", () => {
  const day = zoneDay(zoneTz("sy"), at("2027-01-05T12:00Z"));
  const list = sessionsIn(day);
  const of = (id) => list.filter((s) => s.id === id).map((s) => [syria(s.from), syria(s.to)]);
  assert.deepEqual(of("london"), [["11:00", "20:00"]]);
  assert.deepEqual(of("newyork"), [["00:00", "01:00"], ["16:00", "00:00"]], "last night's end, and today's");
  const both = overlaps(list).find((o) => o.ids.join() === "london,newyork");
  assert.deepEqual([syria(both.from), syria(both.to)], ["16:00", "20:00"]);
  // Monday in Sydney starts two hours before forex opens: cut to the opening
  const sunday = sessionsIn(zoneDay(zoneTz("sy"), at("2027-01-04T00:00Z")));
  assert.equal(iso(sunday[0].from), "2027-01-03T22:00");
  assert.deepEqual(sessionsIn(zoneDay(zoneTz("sy"), at("2027-01-02T12:00Z"))).map((s) => [s.id, syria(s.to)]), [["newyork", "01:00"]], "Saturday has only Friday's last hour in New York");
});

test("the visitor's day and week", () => {
  const tz = zoneTz("sy");
  // 22:30 UTC is already tomorrow in Syria
  assert.equal(iso(zoneDay(tz, at("2027-01-04T22:30Z")).from), "2027-01-04T21:00");
  for (const t of ["2027-01-02T10:00Z", "2027-01-05T10:00Z", "2027-01-08T10:00Z"]) assert.deepEqual(Object.values(zoneWeek(tz, at(t))).map(iso), ["2027-01-01T21:00", "2027-01-08T21:00"], t);
  // Lebanon's clocks change, so that day has 23 hours
  const d = zoneDay(zoneTz("lb"), at("2027-03-28T12:00Z"));
  assert.equal((d.to - d.from) / 3600e3, 23);
});
