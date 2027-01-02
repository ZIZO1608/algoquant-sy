import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Style } from "./style";

export type Bot = {
  id: number;
  name: string;
  platform: "MQL4" | "MQL5";
  market: string;
  /** which trading style it is for: "both" shows with either */
  style: Style | "both";
  desc_en: string;
  desc_ar: string;
  file_url: string;
  image_url: string;
  profit_pct: number | null;
  win_rate: number | null;
  max_dd: number | null;
  results_period: string;
  /** who made it, when it came from an outside developer */
  developer: string;
  price: string;
  /** sold by message; its file link is never public */
  paid: boolean;
  /** its files are here: it is got with an account */
  hosted: boolean;
  /** it only runs on Orbex, for the person who got it */
  locked: boolean;
  created_at: string;
};
/** A service added from the admin. Its price is in `prices` under svc_<id>. */
export type Service = {
  id: number;
  category: "agents" | "systems" | "websites" | "automations";
  title_en: string;
  title_ar: string;
  tag_en: string;
  tag_ar: string;
  desc_en: string;
  desc_ar: string;
  created_at: string;
};
export type Price = { key: string; value_en: string; value_ar: string };
/** An indicator the team added from the admin. */
export type CatalogIndicator = { id: number; name_en: string; name_ar: string; desc_en: string; desc_ar: string; source: string; market: string; platform: string; link_url: string; image_url: string };
export type PublicConfig = {
  whatsapp: string;
  email: string;
  instagram: string;
  practiceTrades: number;
  bots: Bot[];
  prices: Record<string, Price>;
  services: Service[];
  indicators: CatalogIndicator[];
  features: { opportunities: boolean; insights: boolean; submissions: boolean; mt5: boolean; quant: boolean; /** Tested models is on and has at least one to show */ models: boolean };
  legal: { entity: string; law: string };
  /** the sentence under the title of the opportunities page; empty: the site's own */
  oppsLine: { en: string; ar: string };
};

const fallback: PublicConfig = {
  whatsapp: "+963 984 623 568",
  email: "info@algoquant-sy.com",
  instagram: "",
  practiceTrades: 4,
  bots: [],
  prices: {},
  services: [],
  indicators: [],
  features: { opportunities: true, insights: true, submissions: true, mt5: false, quant: false, models: false },
  legal: { entity: "", law: "" },
  oppsLine: { en: "", ar: "" },
};

const Ctx = createContext<PublicConfig>(fallback);

/** The server puts the config in the page (window.__AQ_CONFIG__), so prices and bots show without a second request. */
const inlined = (): PublicConfig | null => {
  const c = (window as { __AQ_CONFIG__?: Partial<PublicConfig> }).__AQ_CONFIG__;
  return c ? { ...fallback, ...c } : null;
};

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [cfg, setCfg] = useState(() => inlined() ?? fallback);
  useEffect(() => {
    if (inlined()) return;
    fetch("/api/public/config")
      .then((r) => (r.ok ? r.json() : fallback))
      .then((c) => setCfg({ ...fallback, ...c }))
      .catch(() => setCfg(fallback));
  }, []);
  return <Ctx.Provider value={cfg}>{children}</Ctx.Provider>;
}

export const useConfig = () => useContext(Ctx);
