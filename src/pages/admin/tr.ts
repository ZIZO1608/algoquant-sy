import { Fragment, createElement, type ReactNode } from "react";
import { readLang, type Lang } from "../../lib/i18n";
import { AR } from "./ar";

/**
 * The admin's words. The code keeps the English text; ar.ts holds the Arabic for each sentence.
 * The language is read once, when the admin loads, so lists written outside components are translated too.
 * Changing it reloads the page (see switchLang).
 */
export const adminLang: Lang = readLang();
export const isAr = adminLang === "ar";
export const dir = isAr ? "rtl" : "ltr";

const find = (en: string) => (isAr ? (AR[en] ?? AR[en.trim()]) : undefined);

/** The text in the admin's language. {0}, {1}… are replaced by the values. The Arabic may leave one out, such as an English plural "s". */
export function tr(en: string, ...values: unknown[]): string {
  const text = find(en) ?? en;
  return values.length ? text.replace(/\{(\d+)\}/g, (_, i) => String(values[Number(i)] ?? "")) : text;
}

/** The same, when a value may be an element (a bold number, a link). */
export function trx(en: string, ...values: ReactNode[]): ReactNode {
  const parts = (find(en) ?? en).split(/\{(\d+)\}/);
  return createElement(Fragment, null, ...parts.map((p, i) => (i % 2 ? values[Number(p)] : p)));
}

/** Text that comes from the server in English: known sentences are translated, anything else is shown as it came. */
export function trServer(text: string): string {
  if (!isAr || !text) return text;
  const whole = AR[text];
  if (whole) return whole;
  for (const [re, ar] of patterns()) {
    const m = re.exec(text);
    if (m) return ar.replace(/\{(\d+)\}/g, (_, i) => AR[m[Number(i) + 1]] ?? m[Number(i) + 1] ?? "");
  }
  return text;
}
let known: [RegExp, string][] | null = null;
const patterns = () =>
  (known ??= Object.entries(AR)
    .filter(([en]) => /\{0\}/.test(en) && en.replace(/\{\d+\}/g, "").trim().length > 5)
    .map(([en, ar]) => [new RegExp(`^${en.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\d+\}/g, "(.*?)")}$`, "s"), ar]));

export function switchLang() {
  try {
    localStorage.setItem("aq_lang", isAr ? "en" : "ar");
  } catch {
    /* storage blocked: the address below still carries the choice */
  }
  const url = new URL(window.location.href);
  url.searchParams.set("lang", isAr ? "en" : "ar");
  window.location.replace(url);
}
