import { test } from "node:test";
import assert from "node:assert/strict";
import { retention, sourceOf } from "./retention.mjs";

const now = Date.parse("2027-01-20T12:00:00Z"); // a Wednesday
const v = (visitor_id, at, src = null, ref = null) => ({ visitor_id, created_at: new Date(at).toISOString(), src, ref });
const run = (views, days = 30) => retention(views.sort((a, b) => a.created_at.localeCompare(b.created_at)), days, now);

test("came back, came once, and too early to say", () => {
  const r = run([
    v("a", "2027-01-10T10:00Z"), v("a", "2027-01-18T10:00Z"),
    v("b", "2027-01-10T10:00Z"), v("b", "2027-01-10T18:00Z"), // twice on one day is still one visit day
    v("c", "2027-01-20T08:00Z"),
    v("d", "2027-01-01T10:00Z"), v("d", "2027-01-03T10:00Z"),
  ]);
  assert.deepEqual(r.total, { people: 4, back: 2, once: 1, early: 1, active: 1 });
});

test("a day is Syria's day: 20:30 and 21:30 UTC are two", () => {
  assert.equal(run([v("a", "2027-01-10T20:30Z"), v("a", "2027-01-10T21:30Z")]).total.back, 1);
  assert.equal(run([v("a", "2027-01-10T18:30Z"), v("a", "2027-01-10T20:30Z")]).total.back, 0);
});

test("an older visitor isn't counted as new, however often they come now", () => {
  const r = run([v("old", "2026-11-01T10:00Z"), v("old", "2027-01-19T10:00Z"), v("new", "2027-01-19T10:00Z")], 7);
  assert.equal(r.total.people, 1);
});

test("the source is the first visit's, and the parts add up to the whole", () => {
  const r = run([v("a", "2027-01-10T10:00Z", "ad", "https://l.facebook.com/"), v("a", "2027-01-12T10:00Z"), v("b", "2027-01-10T10:00Z", null, "https://www.google.com/"), v("c", "2027-01-11T10:00Z")]);
  assert.deepEqual([r.by.ad.people, r.by.ad.back, r.by.search.once, r.by.direct.once], [1, 1, 1, 1]);
  for (const k of Object.keys(r.total)) assert.equal(Object.values(r.by).reduce((n, x) => n + x[k], 0), r.total[k], k);
});

test("where a link came from", () => {
  for (const [src, ref, out] of [["ad", "", "ad"], ["junk", "", "direct"], [null, "https://l.instagram.com/?u=x", "social"], [null, "https://t.me/x", "social"], [null, "https://www.google.com.sa/", "search"], [null, "https://ai.algoquant-sy.com/", "direct"], [null, "https://example.org/", "other"], [null, "not a link", "direct"], [null, null, "direct"]])
    assert.equal(sourceOf(src, ref), out, `${src} ${ref}`);
});

test("week by week, with the weeks still to come left open", () => {
  const r = run([v("a", "2027-01-03T10:00Z"), v("a", "2027-01-12T10:00Z"), v("a", "2027-01-18T10:00Z"), v("b", "2027-01-08T10:00Z"), v("c", "2027-01-17T10:00Z")]);
  assert.deepEqual(r.weeks, [
    { from: "2027-01-02", people: 2, later: [1, 1, null, null] },
    { from: "2027-01-16", people: 1, later: [null, null, null, null] },
  ]);
});

test("nobody yet", () => {
  assert.deepEqual(run([]).total, { people: 0, back: 0, once: 0, early: 0, active: 0 });
});
