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
};

const fallback: PublicConfig = {
  orbexReady: false,
  whatsapp: "+963 984 623 568",
  email: "info@algoquant-sy.com",
  instagram: "",
  practiceTrades: 4,
  bots: [],
  prices: {},
};

const Ctx = createContext<PublicConfig>(fallback);

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [cfg, setCfg] = useState(fallback);
  useEffect(() => {
    fetch("/api/public/config")
      .then((r) => (r.ok ? r.json() : fallback))
      .then(setCfg)
      .catch(() => setCfg(fallback));
  }, []);
  return <Ctx.Provider value={cfg}>{children}</Ctx.Provider>;
}

export const useConfig = () => useContext(Ctx);
