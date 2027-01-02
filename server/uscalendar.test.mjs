import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-uscal-"));
const { saveUsEvents, usEvents } = await import("./uscalendar.mjs");

const H = 3600e3, now = Date.now();
const e = (id, t, more = {}) => ({ id, t: now + t * H, cur: "USD", impact: 3, actual: "", forecast: "", previous: "", name: `E${id}`, ...more });
const ids = () => usEvents(now).events.map((x) => x.id);

test("only US events are kept, with the time they were last sent", () => {
  saveUsEvents({ at: 100, events: [e("1", -20), e("2", 5), e("3", 6, { cur: "EUR" }), e("4", 50)] }, now);
  assert.deepEqual(ids(), ["1", "2", "4"]);
  assert.equal(usEvents(now).at, 100);
});

test("a result stays after the sender stops sending that day, and is never blanked", () => {
  saveUsEvents({ at: 200, events: [e("1", -20, { actual: "44K" }), e("2", 5), e("4", 50)] }, now);
  saveUsEvents({ at: 300, events: [e("1", -20), e("2", 5), e("4", 50)] }, now);
  saveUsEvents({ at: 400, events: [e("2", 5), e("4", 50)] }, now);
  assert.equal(usEvents(now).events.find((x) => x.id === "1").actual, "44K");
});

test("a coming event that was cancelled goes, one that was moved has its new time", () => {
  saveUsEvents({ at: 500, events: [e("4", 52)] }, now);
  assert.deepEqual(ids(), ["1", "4"]);
  assert.equal(usEvents(now).events[1].t, now + 52 * H);
});

test("an empty message deletes nothing", () => {
  saveUsEvents({ at: 600, events: [] }, now);
  assert.deepEqual(ids(), ["1", "4"]);
});
