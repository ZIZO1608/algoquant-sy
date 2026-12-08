import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Bot = {
  id: number;
  name: string;
  platform: "MQL4" | "MQL5";
  market: string;
  desc_en: string;
  desc_ar: string;
  file_url: string;
  image_url: string;
  profit_pct: number | null;
  win_rate: number | null;
  max_dd: number | null;
  results_period: string;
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
export type PublicConfig = {
  orbexReady: boolean;
  whatsapp: string;
  email: string;
  instagram: string;
  practiceTrades: number;
  bots: Bot[];
  prices: Record<string, Price>;
  services: Service[];
};

const fallback: PublicConfig = {
  orbexReady: false,
  whatsapp: "+963 984 623 568",
  email: "info@algoquant-sy.com",
  instagram: "",
  practiceTrades: 4,
  bots: [],
  prices: {},
  services: [],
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
