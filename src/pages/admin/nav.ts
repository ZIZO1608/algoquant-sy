import { AtSign, BarChart3, Bell, Bot, Code2, DollarSign, FlaskConical, History, Inbox, LineChart, Mail, MessageSquare, Microscope, Settings, Sparkles, Target, Users, type LucideIcon } from "lucide-react";
import { createContext, useContext } from "react";
import { tr } from "./tr";

export type TabId = "overview" | "leads" | "chats" | "instagram" | "submissions" | "opportunities" | "market" | "catalog" | "research" | "bots" | "customers" | "services" | "prices" | "email" | "notifications" | "settings" | "activity";

export const TABS: { id: TabId; label: string; sub: string; icon: LucideIcon; group: string }[] = [
  { id: "overview", label: tr("Overview"), sub: tr("Traffic, leads and conversions across all sites"), icon: BarChart3, group: tr("Insights") },
  { id: "leads", label: tr("Leads"), sub: tr("Quote requests and contact messages"), icon: Inbox, group: tr("Sales") },
  { id: "chats", label: tr("Algo chats"), sub: tr("Every conversation with the Algo guide"), icon: MessageSquare, group: tr("Sales") },
  { id: "instagram", label: tr("Instagram"), sub: tr("The agent that answers Instagram messages through ManyChat"), icon: AtSign, group: tr("Sales") },
  { id: "submissions", label: tr("Developers & ideas"), sub: tr("Bots and ideas people send: review, offer, agreement and sales"), icon: Code2, group: tr("Trading site") },
  { id: "bots", label: tr("Bots"), sub: tr("Bot Vault on the trading site"), icon: Bot, group: tr("Trading site") },
  { id: "customers", label: tr("Customers"), sub: tr("Accounts on the trading site, and which bots each one has"), icon: Users, group: tr("Trading site") },
  { id: "opportunities", label: tr("Opportunities"), sub: tr("Setups shown on the trading site, with how they ended"), icon: Target, group: tr("Trading site") },
  { id: "market", label: tr("Market view"), sub: tr("The daily market text and the notes the AI learns from"), icon: LineChart, group: tr("Trading site") },
  { id: "catalog", label: tr("Indicators"), sub: tr("Extra indicators, from Orbex or your own"), icon: FlaskConical, group: tr("Trading site") },
  { id: "research", label: tr("Research"), sub: tr("Studied models: results, approvals and your rules"), icon: Microscope, group: tr("Trading site") },
  { id: "services", label: tr("AI services"), sub: tr("New services on the AI site"), icon: Sparkles, group: tr("AI site") },
  { id: "prices", label: tr("Prices"), sub: tr("Prices shown on the AI service cards"), icon: DollarSign, group: tr("AI site") },
  { id: "email", label: tr("Email"), sub: tr("Write and send branded emails to leads and clients"), icon: Mail, group: tr("Engage") },
  { id: "notifications", label: tr("Notifications"), sub: tr("Phone alerts for you and push messages for visitors"), icon: Bell, group: tr("Engage") },
  { id: "settings", label: tr("Settings"), sub: tr("Orbex link, contact details, AI model and backups"), icon: Settings, group: tr("System") },
  { id: "activity", label: tr("Activity log"), sub: tr("Sign-ins and changes made in the admin"), icon: History, group: tr("System") },
];

/** Who is signed in: the owner sees everything, a site's admin only their site. The server checks it again on every request (server/admins.mjs). */
export type Role = "owner" | "trading" | "ai";
export const SITE_NAME: Record<"trading" | "ai", string> = { trading: tr("Trading site"), ai: tr("AI site") };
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
        ? { ...t, sub: tr("Traffic, leads and conversions of your site") }
        : t.id === "settings"
          ? { ...t, sub: role === "trading" ? tr("Orbex link, sections, access codes and your password") : tr("AI key, model and limits, and your password") }
          : t,
  );

export const isTab = (v: string | null): v is TabId => TABS.some((t) => t.id === v);

/** Switch tab, optionally with params like { lead: "12" } (kept in the URL so links from notifications work). */
export type Go = (tab: TabId, params?: Record<string, string>) => void;
