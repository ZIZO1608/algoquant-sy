import { AtSign, BarChart3, Bell, Bot, Code2, DollarSign, FlaskConical, History, Inbox, LineChart, Mail, MessageSquare, Microscope, Settings, Sparkles, Target, Users, type LucideIcon } from "lucide-react";
import { createContext, useContext } from "react";

export type TabId = "overview" | "leads" | "chats" | "instagram" | "submissions" | "opportunities" | "market" | "catalog" | "research" | "bots" | "customers" | "services" | "prices" | "email" | "notifications" | "settings" | "activity";

export const TABS: { id: TabId; label: string; sub: string; icon: LucideIcon; group: string }[] = [
  { id: "overview", label: "Overview", sub: "Traffic, leads and conversions across all sites", icon: BarChart3, group: "Insights" },
  { id: "leads", label: "Leads", sub: "Quote requests and contact messages", icon: Inbox, group: "Sales" },
  { id: "chats", label: "Algo chats", sub: "Every conversation with the Algo guide", icon: MessageSquare, group: "Sales" },
  { id: "instagram", label: "Instagram", sub: "The agent that answers Instagram messages through ManyChat", icon: AtSign, group: "Sales" },
  { id: "submissions", label: "Developers & ideas", sub: "Bots and ideas people send: review, offer, agreement and sales", icon: Code2, group: "Trading site" },
  { id: "bots", label: "Bots", sub: "Bot Vault on the trading site", icon: Bot, group: "Trading site" },
  { id: "customers", label: "Customers", sub: "Accounts on the trading site, and which bots each one has", icon: Users, group: "Trading site" },
  { id: "opportunities", label: "Opportunities", sub: "Setups shown on the trading site, with how they ended", icon: Target, group: "Trading site" },
  { id: "market", label: "Market view", sub: "The daily market text and the notes the AI learns from", icon: LineChart, group: "Trading site" },
  { id: "catalog", label: "Indicators", sub: "Extra indicators, from Orbex or your own", icon: FlaskConical, group: "Trading site" },
  { id: "research", label: "Research", sub: "Studied models: results, approvals and your rules", icon: Microscope, group: "Trading site" },
  { id: "services", label: "AI services", sub: "New services on the AI site", icon: Sparkles, group: "AI site" },
  { id: "prices", label: "Prices", sub: "Prices shown on the AI service cards", icon: DollarSign, group: "AI site" },
  { id: "email", label: "Email", sub: "Write and send branded emails to leads and clients", icon: Mail, group: "Engage" },
  { id: "notifications", label: "Notifications", sub: "Phone alerts for you and push messages for visitors", icon: Bell, group: "Engage" },
  { id: "settings", label: "Settings", sub: "Orbex link, contact details, AI model and backups", icon: Settings, group: "System" },
  { id: "activity", label: "Activity log", sub: "Sign-ins and changes made in the admin", icon: History, group: "System" },
];

/** Who is signed in: the owner sees everything, a site's admin only their site. The server checks it again on every request (server/admins.mjs). */
export type Role = "owner" | "trading" | "ai";
export const SITE_NAME: Record<"trading" | "ai", string> = { trading: "Trading site", ai: "AI site" };
const RoleCtx = createContext<Role>("owner");
export const RoleProvider = RoleCtx.Provider;
export const useRole = () => useContext(RoleCtx);

const OTHER_SITE: Record<Role, TabId[]> = {
  owner: [],
  trading: ["instagram", "services", "prices"],
  ai: ["submissions", "bots", "customers", "opportunities", "market", "catalog", "research"],
};
export const tabsFor = (role: Role) =>
  TABS.filter((t) => !OTHER_SITE[role].includes(t.id)).map((t) =>
    role === "owner"
      ? t
      : t.id === "overview"
        ? { ...t, sub: "Traffic, leads and conversions of your site" }
        : t.id === "settings"
          ? { ...t, sub: role === "trading" ? "Orbex link, sections, access codes and your password" : "AI key, model and limits, and your password" }
          : t,
  );

export const isTab = (v: string | null): v is TabId => TABS.some((t) => t.id === v);

/** Switch tab, optionally with params like { lead: "12" } (kept in the URL so links from notifications work). */
export type Go = (tab: TabId, params?: Record<string, string>) => void;
