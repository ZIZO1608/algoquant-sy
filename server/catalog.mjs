// Indicators the team adds by hand (Orbex's, TradingView scripts, its own), shown on the Indicators page.
import { db } from "./db.mjs";

db.exec(`
CREATE TABLE IF NOT EXISTS custom_indicators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name_en TEXT NOT NULL DEFAULT '', name_ar TEXT NOT NULL DEFAULT '',
  desc_en TEXT NOT NULL DEFAULT '', desc_ar TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '', market TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'MT5' CHECK (platform IN ('MT4', 'MT5', 'TradingView')),
  link_url TEXT NOT NULL DEFAULT '', image_url TEXT NOT NULL DEFAULT '',
  visible INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
`);

export const publicIndicators = () =>
  db.prepare("SELECT id, name_en, name_ar, desc_en, desc_ar, source, market, platform, link_url, image_url FROM custom_indicators WHERE visible = 1 ORDER BY sort, id").all();

export function addCatalogAdminRoutes(admin, { audit, clean, isHttpsUrl, isSitePath }) {
  const fields = (b) => ({
    name_en: clean(b.name_en, 80), name_ar: clean(b.name_ar, 80), desc_en: clean(b.desc_en, 800), desc_ar: clean(b.desc_ar, 800), source: clean(b.source, 60), market: clean(b.market, 80),
    platform: ["MT4", "MT5", "TradingView"].includes(b.platform) ? b.platform : "MT5", link_url: clean(b.link_url, 500), image_url: clean(b.image_url, 500),
    visible: b.visible ? 1 : 0, sort: Number.isFinite(Number(b.sort)) ? Number(b.sort) : 0,
  });
  const problem = (f) =>
    !f.name_en && !f.name_ar ? "Write a name in English or Arabic."
    : f.link_url && !isHttpsUrl(f.link_url) ? "The link must start with https://"
    : f.image_url && !isHttpsUrl(f.image_url) && !isSitePath(f.image_url) ? "The image link must start with https://" : "";
  admin.get("/indicator-catalog", (c) => c.json(db.prepare("SELECT * FROM custom_indicators ORDER BY sort, id").all()));
  admin.post("/indicator-catalog", async (c) => {
    const f = fields(await c.req.json().catch(() => ({})));
    if (problem(f)) return c.json({ error: problem(f) }, 400);
    const keys = Object.keys(f);
    const id = db.prepare(`INSERT INTO custom_indicators (${keys.join(", ")}, created_at) VALUES (${keys.map((k) => `@${k}`).join(", ")}, @created_at)`).run({ ...f, created_at: new Date().toISOString() }).lastInsertRowid;
    audit(c, "indicator.create", f.name_en || f.name_ar);
    return c.json({ id });
  });
  admin.put("/indicator-catalog/:id", async (c) => {
    const f = fields(await c.req.json().catch(() => ({})));
    if (problem(f)) return c.json({ error: problem(f) }, 400);
    const n = db.prepare(`UPDATE custom_indicators SET ${Object.keys(f).map((k) => `${k} = @${k}`).join(", ")} WHERE id = @id`).run({ ...f, id: Number(c.req.param("id")) }).changes;
    if (!n) return c.json({ error: "not found" }, 404);
    audit(c, "indicator.update", f.name_en || f.name_ar);
    return c.json({ ok: true });
  });
  admin.delete("/indicator-catalog/:id", (c) => {
    db.prepare("DELETE FROM custom_indicators WHERE id = ?").run(Number(c.req.param("id")));
    audit(c, "indicator.delete", `#${c.req.param("id")}`);
    return c.json({ ok: true });
  });
}
