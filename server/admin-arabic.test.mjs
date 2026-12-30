import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { AR } from "../src/pages/admin/ar.ts";
import { alertInArabic } from "./alerts-ar.mjs";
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

test("alerts reach an Arabic admin's phone in Arabic, and people's own words stay as they wrote them", () => {
  const ar = (type, title, body) => Object.values(alertInArabic({ type, title, body }));
  assert.deepEqual(ar("lead", "New lead: Rami", "Dine Agent · +963 900"), ["عميل جديد: Rami", "Dine Agent · +963 900"]);
  assert.equal(ar("chat", "New Algo chat · AI", "Developer share 50%. Add your signature to complete it.")[1], "Developer share 50%. Add your signature to complete it.");
  assert.deepEqual(ar("opportunity", "2 opportunities are waiting for you", "BTCUSD D1 buy, XAUUSD H1 sell"), ["فرص تنتظرك: 2", "BTCUSD D1 شراء، XAUUSD H1 بيع"]);
  assert.equal(ar("stale", "4 leads are still waiting for a reply", "A, B, C and 1 more · over a day old and still marked New.")[1], "A, B, C و1 غيرهم · مضى أكثر من يوم وما زالت حالتهم «جديد».");
  assert.equal(ar("research", "ZSCORE", "Average +0.120 R per trade, +0.200 R in the study. Look at the trial and decide.")[1], "المتوسط +0.120 R لكل صفقة، و+0.200 R في الدراسة. راجع التجربة وقرّر.");
  assert.equal(ar("submission", "x", "Sami · XAUUSD · wants 60%")[1], "Sami · XAUUSD · يريد 60%");
});

test("every alert title the server writes has its Arabic", () => {
  const server = new URL("./", import.meta.url);
  const titles = [];
  for (const f of readdirSync(server).filter((f) => f.endsWith(".mjs") && !f.includes(".test."))) {
    const src = readFileSync(new URL(f, server), "utf8");
    for (const m of src.matchAll(/notifyAdmin\(\{[\s\S]*?\btitle: ([\s\S]*?),\s*(?:body|link)\b/g)) for (const s of m[1].matchAll(/"([^"]+)"|`((?:[^`$]|\$\{[^}]*\})+)`/g)) titles.push(s[1] ?? s[2].replace(/\$\{[^}]*\}/g, "7"));
    for (const m of src.matchAll(/alertProblem\("\w+", "([^"]+)"/g)) titles.push(m[1]);
  }
  assert.ok(titles.length >= 13, String(titles.length));
  // a word alone ("bot", "trading") is part of a choice in the code, not a title
  const real = titles.filter((t) => t.includes(" ")).map((t) => t.replace("Algo chat · 7", "Algo chat · AI"));
  assert.deepEqual(real.filter((t) => alertInArabic({ type: "x", title: t }).title === t), []);
});
