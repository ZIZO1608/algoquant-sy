// node --test server/admins.test.mjs
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-admins-"));
const { mayOpen, setSitePassword, settingsFor, siteByPassword, siteEpoch } = await import("./admins.mjs");
const at = (p) => `/api/admin/${p}`;

test("a path nobody listed is the owner's only", () => {
  for (const p of ["", "something-new", "admins", "admins/trading", "backup", "Bots", "botsx", "%62ots", "/bots"]) {
    assert.equal(mayOpen("owner", at(p)), true, `owner ${p}`);
    for (const role of ["trading", "ai"]) assert.equal(mayOpen(role, at(p)), false, `${role} ${p}`);
  }
});

test("each site's admin gets their own pages and not the other's", () => {
  for (const p of ["bots", "bots/3", "bots/3/files", "submissions", "opportunities/refresh", "accounts", "access/codes"]) {
    assert.equal(mayOpen("trading", at(p)), true, p);
    assert.equal(mayOpen("ai", at(p)), false, p);
  }
  for (const p of ["services", "services/1", "prices", "ig", "ai/key"]) {
    assert.equal(mayOpen("ai", at(p)), true, p);
    assert.equal(mayOpen("trading", at(p)), false, p);
  }
  for (const p of ["me", "leads", "leads/4", "chats", "settings"]) assert.ok(mayOpen("trading", at(p)) && mayOpen("ai", at(p)), p);
});

test("an unknown or missing role opens nothing", () => {
  for (const role of [undefined, null, "", "admin", "Owner", "constructor", "toString"]) for (const p of ["me", "bots", "services"]) assert.equal(mayOpen(role, at(p)), false, `${role} ${p}`);
});

test("site admins see only their own settings", () => {
  const all = ["whatsapp", "email", "legal_entity", "trial_days", "openrouter_model"];
  assert.deepEqual(settingsFor("owner", all), all);
  assert.deepEqual(settingsFor("trading", all), ["trial_days"]);
  assert.deepEqual(settingsFor("ai", all), ["openrouter_model"]);
});

test("a site password opens that site, and changing it ends the older sessions", async () => {
  assert.equal(await siteByPassword("trading-password-1"), null);
  await setSitePassword("trading", "trading-password-1", "Test");
  await setSitePassword("ai", "ai-password-1", "Test");
  assert.equal(await siteByPassword("trading-password-1"), "trading");
  assert.equal(await siteByPassword("ai-password-1"), "ai");
  assert.equal(await siteByPassword("wrong-password-1"), null);
  const before = siteEpoch("trading");
  await setSitePassword("trading", "trading-password-2");
  assert.equal(siteEpoch("trading"), before + 1);
  assert.equal(await siteByPassword("trading-password-1"), null);
  assert.equal(await siteByPassword("trading-password-2"), "trading");
});
