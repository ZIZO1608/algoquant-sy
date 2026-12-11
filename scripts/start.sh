#!/bin/sh
# Container start: run the server as the unprivileged "node" user instead of root.
# /data may be a volume from an older deploy that root owns, so hand it to "node" first.
# If that can't be done (or setpriv is missing), start as root like before rather than fail.
DIR="${DATA_DIR:-/data}"
if [ "$(id -u)" = "0" ] && command -v setpriv >/dev/null 2>&1; then
  mkdir -p "$DIR" && chown -R node:node "$DIR" 2>/dev/null
  if setpriv --reuid=node --regid=node --init-groups test -w "$DIR"; then
    exec setpriv --reuid=node --regid=node --init-groups node server/index.mjs
  fi
  echo "[start] $DIR is not writable for the node user; running as root" >&2
fi
exec node server/index.mjs
