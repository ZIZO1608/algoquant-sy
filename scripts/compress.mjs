// After `vite build`: write .br and .gz copies of text files in dist/ so the server can send
// them compressed (about 3x smaller JS/CSS on slow connections) without compressing per request.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";

const TEXT = /\.(js|css|html|svg|json|txt|xml|map)$/;
let saved = 0;
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (TEXT.test(name)) {
      const raw = readFileSync(path);
      if (raw.length < 1024) continue;
      const br = brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
      writeFileSync(path + ".br", br);
      writeFileSync(path + ".gz", gzipSync(raw, { level: 9 }));
      saved += raw.length - br.length;
    }
  }
};
walk("dist");
console.log(`compressed dist/: ${(saved / 1024).toFixed(0)} KB smaller with brotli`);
