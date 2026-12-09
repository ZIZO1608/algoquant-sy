// Send pages to IndexNow (Bing, Yandex, Seznam, Naver) by hand, from any computer with Node 20+.
// The live server already sends changed pages by itself after each deploy and admin edit; use this only
// when you want to push something now. Don't run it on every deploy: re-sending unchanged pages again and
// again is what Bing flags as "batch mode".
//
//   node scripts/indexnow.mjs                       every URL in https://ai.algoquant-sy.com/sitemap.xml
//   node scripts/indexnow.mjs trading               every URL of the trading site
//   node scripts/indexnow.mjs ai /agents /agents?lang=ar   only these pages
//   add --dry to print what would be sent without sending
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const rest = args.filter((a) => a !== "--dry");
const site = rest[0] === "trading" || rest[0] === "ai" ? rest.shift() : "ai";
const origin = `https://${site}.algoquant-sy.com`;

const key = (await (await fetch(`${origin}/indexnow.txt`)).text()).trim();
if (!/^[0-9a-f]{32}$/.test(key)) throw new Error(`no IndexNow key at ${origin}/indexnow.txt`);
const keyFile = await fetch(`${origin}/${key}.txt`);
if (!keyFile.ok || (await keyFile.text()).trim() !== key) throw new Error(`${origin}/${key}.txt doesn't serve the key`);

let urls;
if (rest.length) urls = rest.map((p) => (p.startsWith("http") ? p : origin + (p.startsWith("/") ? p : "/" + p)));
else {
  const xml = await (await fetch(`${origin}/sitemap.xml`)).text();
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
}
console.log(`${dry ? "Would send" : "Sending"} ${urls.length} URLs for ${new URL(origin).host} (key ${key}):`);
for (const u of urls) console.log("  " + u);
if (dry) process.exit(0);

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(origin).host, key, keyLocation: `${origin}/${key}.txt`, urlList: urls }),
});
// 200 / 202 = accepted; 422 = a URL isn't on this host or the key doesn't match; 429 = too many requests
console.log(`IndexNow answered HTTP ${res.status}${res.ok ? " (accepted)" : ": " + (await res.text()).slice(0, 200)}`);
process.exit(res.ok ? 0 : 1);
