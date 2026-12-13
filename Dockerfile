FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
# better-sqlite3 ships its Linux binary in prebuilds/, but npm still runs node-gyp for it because the package has a
# binding.gyp. --ignore-scripts skips that compile (no Python or g++ in this image); the next line fails the build
# if the bundled binary doesn't load, so a broken image never replaces the running one.
# npm's download cache stays on the server between builds, so a cache miss doesn't re-download every package.
RUN --mount=type=cache,target=/root/.npm npm ci --ignore-scripts --prefer-offline --no-audit --no-fund
RUN node -e "const D=require('better-sqlite3');new D(':memory:').prepare('select 1').get();console.log('better-sqlite3 ok')"
COPY . .
# after the build only the server's own packages stay (React, icons and fonts are already bundled into dist/);
# better-sqlite3's C source and its macOS/Windows binaries are dropped too, which keeps the image small and quick to ship
RUN --mount=type=cache,target=/root/.npm npm run build \
 && npm prune --omit=dev --ignore-scripts --no-audit --no-fund \
 && rm -rf node_modules/better-sqlite3/deps node_modules/better-sqlite3/src node_modules/better-sqlite3/prebuilds/darwin-* node_modules/better-sqlite3/prebuilds/win32-* \
 && node -e "const D=require('better-sqlite3');new D(':memory:').prepare('select 1').get()"

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-seo ./dist-seo
COPY --from=build /app/server ./server
COPY --from=build /app/scripts/start.sh ./scripts/start.sh
COPY package.json ./
# the image's own files belong to root and stay read-only for the server; only /data is written
RUN mkdir -p /data && chown node:node /data
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# starts the server as the "node" user (see scripts/start.sh)
CMD ["sh", "scripts/start.sh"]
