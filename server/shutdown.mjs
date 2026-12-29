// Stops the server soon after Docker asks it to (SIGTERM). Node is the container's first process, and Linux ignores the
// signal there unless it is handled: every deploy then waited 30 s, with the old and the new version both answering.

/**
 * Finishes the requests that are open, then exits. New ones are still answered meanwhile: the proxy sends them until
 * the container is gone. Live price streams never end, so they don't count; browsers reconnect by themselves.
 */
export function stopOnSignal(server, { most = 20_000, exit = () => process.exit(0) } = {}) {
  const open = new Set();
  server.on("request", (req, res) => {
    // what a browser's EventSource asks for
    if (String(req.headers.accept).includes("text/event-stream")) return;
    open.add(res);
    res.once("close", () => open.delete(res));
  });
  let stopping = false;
  const stop = () => {
    if (stopping) return;
    stopping = true;
    const until = Date.now() + most;
    const look = () => (open.size && Date.now() < until ? setTimeout(look, 50) : exit());
    look();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
