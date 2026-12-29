import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { DECISION, detailWords, INSTAGRAM, LABELS, SETTING, titleWords } from "../src/pages/admin/auditWords.ts";

const read = (f) => readFileSync(new URL(f, import.meta.url), "utf8");
const block = (src, from, to) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));

test("every action the server logs has plain words", () => {
  const used = new Set();
  for (const f of readdirSync(new URL(".", import.meta.url)).filter((f) => f.endsWith(".mjs") && !f.includes(".test.")))
    for (const line of read(f).split("\n").filter((l) => /\baudit\(c, /.test(l))) {
      // the action is the first argument: "a.b" or on ? "a.b" : "a.c"
      const arg = line.slice(line.indexOf("audit(c, ") + 9).match(/^(?:[^"`]*\? )?"[a-z_.]+"(?: : "[a-z_.]+")?/)?.[0] ?? "";
      for (const m of arg.matchAll(/"([a-z_.]+)"/g)) used.add(m[1]);
    }
  assert.ok(used.size > 60 && used.has("sale.unpaid") && used.has("account.unblock"));
  assert.deepEqual([...used].filter((a) => !LABELS[a]), []);
});

test("every setting has plain words", () => {
  const keys = [...block(read("index.mjs"), "const SETTING_KEYS = [", "];").matchAll(/"(\w+)"/g)].map((m) => m[1]);
  const ig = [...block(read("instagram.mjs"), "const DEFAULTS = {", "};").matchAll(/(\w+): "/g)].map((m) => m[1]);
  const gates = [...block(read("../src/pages/admin/Research.tsx"), "const GATES", "];").matchAll(/\["(\w+)"/g)].map((m) => m[1]);
  assert.ok(keys.length > 30 && ig.length === 9 && gates.length === 7);
  assert.deepEqual([...keys.filter((k) => !SETTING[k]), ...ig.filter((k) => !INSTAGRAM[k]), ...gates.filter((k) => !DECISION[k])], []);
});

test("details read as words, and people's own text stays as it is", () => {
  const says = [
    ["settings.update", "orbex_referral_url, trial_days", "Orbex referral link, free days"],
    ["instagram.settings", "ig_mode=draft", "Agent: drafts"],
    ["instagram.settings", "ig_scope=both, ig_knowledge, ig_model=, ig_wait_s=8, notify_instagram=1", "Account is for: services and trading, what the agent knows, AI model: the website's model, seconds before replying: 8, phone alerts: on"],
    ["research.policy", "switch_margin, costs_approved", "Points needed to replace a winner, trading costs"],
    ["research.publish", "zscore-xauusd-l-0001", "ZSCORE on XAUUSD, long term, version 1"],
    ["research.study", "scalp XAUUSD ZSCORE", "ZSCORE on XAUUSD, scalping"],
    ["research.schedule", "every 6 hours", "every 6 hours"],
    ["brief.write", "rules", "Written from the numbers, without the AI"],
    ["admin.set", "trading", "Trading admin"],
    ["lead.status", "Sami: new → won", "Sami: New → Won"],
    ["bot.create", "my_bot-xauusd-l-0001", "my_bot-xauusd-l-0001"],
  ];
  for (const [action, detail, words] of says) assert.equal(detailWords(action, detail), words);
  assert.equal(titleWords("something.new_here"), "Something new here");
});
