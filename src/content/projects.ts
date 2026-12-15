import { l, type L } from "../lib/i18n";

/**
 * "Our work" on the AI home page (and in its plain-HTML copy for search engines).
 * Show 3 to 6 projects. Entries marked placeholder are never shown (not on the page, not to search engines);
 * the section stays hidden until at least one real project is listed.
 * image: 16:10, put the file in public/work/. url: optional link to the live project.
 */
export type Project = { key: string; title: L; client: string; type: L; summary: L; image: string; url?: string; placeholder?: boolean };

export const projects: Project[] = [
  // PLACEHOLDER: replace with a real project
  {
    key: "placeholder-1",
    placeholder: true,
    title: l("Restaurant ordering agent", "وكيل طلبات لمطعم"),
    client: "Client name",
    type: l("AI agent", "وكيل ذكاء اصطناعي"),
    summary: l("One line on what we built and what changed for the business.", "سطر واحد عن شو بنينا وشو تغيّر بالشغل."),
    image: "/work/placeholder-1.jpg",
  },
  // PLACEHOLDER: replace with a real project
  {
    key: "placeholder-2",
    placeholder: true,
    title: l("Stock and invoicing system", "نظام مخزون وفواتير"),
    client: "Client name",
    type: l("Core ERP", "Core ERP"),
    summary: l("One line on what we built and what changed for the business.", "سطر واحد عن شو بنينا وشو تغيّر بالشغل."),
    image: "/work/placeholder-2.jpg",
  },
  // PLACEHOLDER: replace with a real project
  {
    key: "placeholder-3",
    placeholder: true,
    title: l("Company website", "موقع شركة"),
    client: "Client name",
    type: l("Website", "موقع"),
    summary: l("One line on what we built and what changed for the business.", "سطر واحد عن شو بنينا وشو تغيّر بالشغل."),
    image: "/work/placeholder-3.jpg",
  },
];

/** Projects that are real (no placeholders): what search engines may be told about. */
export const realProjects = projects.filter((p) => !p.placeholder);
