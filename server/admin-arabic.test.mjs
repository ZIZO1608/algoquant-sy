import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { AR } from "../src/pages/admin/ar.ts";
import { DECISION, detailWords, INSTAGRAM, LABELS, SETTING, WHO } from "../src/pages/admin/auditWords.ts";

const dir = new URL("../src/pages/admin/", import.meta.url);
const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && !["tr.ts", "ar.ts"].includes(f));
const holes = (s) => new Set(s.match(/\{\d+\}/g) ?? []);

test("every sentence in the admin has its Arabic", () => {
  const missing = [];
  let seen = 0;
  for (const f of files)
    for (const m of readFileSync(new URL(f, dir), "utf8").matchAll(/\btrx?\(("(?:[^"\\]|\\.)*")/g)) {
      seen++;
      const en = JSON.parse(m[1]);
      if (!AR[en] && !AR[en.trim()]) missing.push(`${f}: ${en}`);
    }
  assert.ok(seen > 1000);
  assert.deepEqual(missing, []);
});

test("the activity log's words have their Arabic", () => {
  const words = [WHO, LABELS, SETTING, INSTAGRAM, DECISION].flatMap((x) => Object.values(x));
  assert.deepEqual(words.filter((w) => !AR[w]), []);
  const say = (en, ...v) => (AR[en] ?? en).replace(/\{(\d+)\}/g, (_, i) => v[i]);
  assert.equal(detailWords("research.publish", "zscore-xauusd-l-0001", say), "ZSCORE على XAUUSD، مدى طويل، النسخة 1");
  assert.equal(detailWords("settings.update", "trial_days, whatsapp", say), "الأيام المجانية، رقم واتساب");
  assert.equal(detailWords("lead.status", "Sami: new → won", say), "Sami: جديد → مكسوب");
});

test("the Arabic asks for no value the English doesn't give, and leaves out only a plural or a small detail", () => {
  const mayLeaveOut = [];
  for (const [en, ar] of Object.entries(AR)) {
    const has = holes(en);
    for (const h of holes(ar)) assert.ok(has.has(h), `${en}: ${h}`);
    for (const h of has) if (!holes(ar).has(h)) mayLeaveOut.push([en, h]);
  }
  // what is left out must be stuck to a word ("lead{1}"), so it's the plural "s"
  for (const [en, h] of mayLeaveOut) assert.match(en, new RegExp(`[a-z]\\${h.slice(0, -1)}\\}`), en);
});
