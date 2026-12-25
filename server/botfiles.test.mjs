// node --test server/botfiles.test.mjs
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { crc32 } from "node:zlib";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "aq-botfiles-"));
const { cleanPath, isFree, signYes } = await import("./botfiles.mjs");
const { zip } = await import("./zip.mjs");

test("a normal file or folder name stays as it is", () => {
  for (const p of ["Bot.ex5", "My Bot/Presets/gold h1.set", "بوت الذهب/دليل.pdf"]) assert.equal(cleanPath(p), p);
  assert.equal(cleanPath("My Bot\\Bot.ex5"), "My Bot/Bot.ex5");
});

test("a path can't climb out, be absolute or hide characters", () => {
  for (const [raw, want] of [["../../etc/passwd.txt", "etc/passwd.txt"], ["a/../b.set", "a/b.set"], ["..\\..\\b.set", "b.set"], ["/root/b.set", "root/b.set"], ["C:\\x\\b.ex5", "C/x/b.ex5"], ["a/.. /b.set", "a/b.set"], ["a/.../b.set", "a/b.set"], ["b\u0000.ex5", "b.ex5"], ["bot\u202e5xe.pdf", "bot5xe.pdf"], ["b.ex5...", "b.ex5"]])
    assert.equal(cleanPath(raw), want, JSON.stringify(raw));
});

test("nothing usable gives null, and long paths are cut", () => {
  for (const raw of ["", null, undefined, "/", "..", "../..", " / . / ", "???"]) assert.equal(cleanPath(raw), null, JSON.stringify(raw));
  const long = cleanPath(`${"d/".repeat(20)}${"x".repeat(300)}.ex5`);
  assert.equal(long.split("/").length, 8);
  assert.ok(long.endsWith(".ex5") && long.split("/").at(-1).length === 100);
});

test("the signed yes is the one licence.mqh works out, and changes with every part", () => {
  const sha = (t) => createHash("sha256").update(t).digest("hex");
  const yes = { bot: 3, login: "123456", seconds: 86400, nonce: "abc" };
  const sig = signYes("secret", yes);
  assert.equal(sig, sha("secret" + sha("secretOK|3|123456|86400|abc")));
  assert.match(sig, /^[0-9a-f]{64}$/);
  const others = [signYes("other", yes), ...[{ bot: 4 }, { login: "123457" }, { seconds: 86401 }, { nonce: "abd" }].map((x) => signYes("secret", { ...yes, ...x }))];
  assert.equal(new Set([sig, ...others]).size, 6);
});

test("free means free", () => {
  for (const p of ["", null, "Free", "مجاني", "0", "$0", "0.00", "0 $"]) assert.equal(isFree(p), true, String(p));
  for (const p of ["$99", "10", "0.5", "$0.99", "100$"]) assert.equal(isFree(p), false, p);
});

/** Reads a stored ZIP the way an unzip tool does: from the end record, through the directory, to each file. */
function unzip(z) {
  const end = z.length - 22;
  assert.equal(z.readUInt32LE(end), 0x06054b50);
  const out = {};
  let at = z.readUInt32LE(end + 16);
  assert.equal(at + z.readUInt32LE(end + 12), end);
  for (let i = 0; i < z.readUInt16LE(end + 10); i++) {
    assert.equal(z.readUInt32LE(at), 0x02014b50);
    assert.equal(z.readUInt16LE(at + 10), 0, "stored");
    const size = z.readUInt32LE(at + 24), len = z.readUInt16LE(at + 28), head = z.readUInt32LE(at + 42);
    const name = z.subarray(at + 46, at + 46 + len).toString("utf8");
    assert.equal(z.readUInt32LE(head), 0x04034b50);
    assert.equal(z.subarray(head + 30, head + 30 + len).toString("utf8"), name);
    const from = head + 30 + z.readUInt16LE(head + 26) + z.readUInt16LE(head + 28);
    const data = z.subarray(from, from + size);
    assert.equal(z.readUInt32LE(at + 16), crc32(data), `${name}: checksum`);
    out[name] = data;
    at += 46 + len + z.readUInt16LE(at + 30) + z.readUInt16LE(at + 32);
  }
  return out;
}

test("the download opens and holds the same files", () => {
  const files = [{ name: "Bot.ex5", data: Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 256)) }, { name: "بوت/دليل.txt", data: Buffer.from("أهلاً") }, { name: "empty.set", data: Buffer.alloc(0) }];
  const got = unzip(zip(files));
  assert.deepEqual(Object.keys(got), files.map((f) => f.name));
  for (const f of files) assert.ok(got[f.name].equals(f.data), f.name);
  assert.deepEqual(unzip(zip([])), {});
});
