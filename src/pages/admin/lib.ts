export type Json = Record<string, any>;

/** Fired when the session expires, so the shell can show the login again. */
export const UNAUTHORIZED = "aq:admin-unauthorized";

export async function api<T = any>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    credentials: "same-origin",
  });
  if (res.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED));
    throw new Error("Your session ended. Please sign in again.");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Error ${res.status}`);
  return res.json();
}

export const send = (method: string, body?: unknown): RequestInit => ({ method, body: body === undefined ? undefined : JSON.stringify(body) });

export const fmt = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
export const num = (n: unknown) => Number(n || 0).toLocaleString("en-US");

/** "3 min ago", "2 h ago", "Yesterday", then a date. */
export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return "yesterday";
  if (s < 604800) return `${Math.floor(s / 86400)} days ago`;
  return fmtDay(iso);
}

/** Percent change from `prev` to `cur`, or null when there is nothing to compare with. */
export const delta = (cur: number, prev: number) => (prev > 0 ? ((cur - prev) / prev) * 100 : cur > 0 ? null : 0);

/** Fills days with no data so charts don't skip dates. */
export function fillDays<T extends { day: string }>(rows: T[], days: number, empty: (day: string) => T): T[] {
  const byDay = new Map(rows.map((r) => [r.day, r]));
  const out: T[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    out.push(byDay.get(day) ?? empty(day));
  }
  return out;
}

export function downloadCsv(name: string, header: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // BOM so Excel opens Arabic text correctly
  const csv = "﻿" + [header, ...rows].map((r) => r.map(esc).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Link that opens a chat with the lead: WhatsApp for numbers, mail for emails. */
export function contactLinks(contact: string) {
  const c = contact.trim();
  const links: { label: string; href: string }[] = [];
  if (/@/.test(c) && !c.startsWith("@")) links.push({ label: "Email", href: `mailto:${c}` });
  const digits = c.replace(/[^\d]/g, "");
  if (digits.length >= 8 && !/@/.test(c)) {
    links.push({ label: "WhatsApp", href: `https://wa.me/${digits}` });
    links.push({ label: "Call", href: `tel:+${digits}` });
  }
  if (c.startsWith("@")) links.push({ label: "Instagram", href: `https://instagram.com/${c.slice(1)}` });
  return links;
}

export const LEAD_STATUSES = [
  { id: "new", label: "New", tone: "bg-aq/15 text-aq-light border-aq/40" },
  { id: "contacted", label: "Contacted", tone: "bg-violet-500/15 text-violet-300 border-violet-400/40" },
  { id: "qualified", label: "Qualified", tone: "bg-amber-500/15 text-amber-300 border-amber-400/40" },
  { id: "won", label: "Won", tone: "bg-emerald-500/15 text-emerald-300 border-emerald-400/40" },
  { id: "lost", label: "Lost", tone: "bg-white/5 text-mute border-ink-line" },
] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number]["id"];
export const statusOf = (id: string) => LEAD_STATUSES.find((s) => s.id === id) ?? LEAD_STATUSES[0];
