import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { after, test } from "node:test";
import { stopOnSignal } from "./shutdown.mjs";

const servers = [];
after(() => servers.forEach((s) => (s.closeAllConnections(), s.close())));

/** A server with a slow page (300 ms), a page that never ends and a live stream. The signal is emitted, so it also runs on Windows. */
async function start(most) {
  process.removeAllListeners("SIGTERM");
  process.removeAllListeners("SIGINT");
  const server = createServer((req, res) => {
    if (req.url === "/slow") return setTimeout(() => res.end("whole answer"), 300);
    if (req.url === "/stuck") return;
    res.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8" });
    res.write("data: 1\n\n");
  }).listen(0, "127.0.0.1");
  servers.push(server);
  await once(server, "listening");
  const at = {};
  const exited = new Promise((r) => stopOnSignal(server, { most, exit: () => r((at.exit = Date.now())) }));
  return { url: `http://127.0.0.1:${server.address().port}`, server, at, exited };
}

test("a live stream doesn't hold the server back", async () => {
  const s = await start(5000);
  const stream = await fetch(`${s.url}/stream`, { headers: { Accept: "text/event-stream" } });
  const t = Date.now();
  process.emit("SIGTERM");
  assert.ok((await s.exited) - t < 200);
  await stream.body.cancel();
});

test("an open request is finished first", async () => {
  const s = await start(5000);
  const arrived = once(s.server, "request");
  const answer = fetch(`${s.url}/slow`).then((r) => r.text());
  await arrived;
  process.emit("SIGTERM");
  assert.equal(s.at.exit, undefined);
  assert.equal(await answer, "whole answer");
  await s.exited;
});

test("a request that never ends is given up after the limit", async () => {
  const s = await start(250);
  const arrived = once(s.server, "request");
  fetch(`${s.url}/stuck`).catch(() => {});
  await arrived;
  const t = Date.now();
  process.emit("SIGTERM");
  const took = (await s.exited) - t;
  assert.ok(took >= 240 && took < 1500, `${took} ms`);
});
