import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { SiteTourProvider } from "./SiteTourProvider";
import { useI18n } from "../lib/i18n";
import { tabsFor, type Role } from "../pages/admin/nav";
import { adminTours } from "./adminTours";
import type { TourDefinition, TourStep } from "./site-tour";
import { theme } from "./theme";

/** A site's admin gets only the steps about pages they can open; what isn't on their page is passed over quietly. */
function toursFor(role: Role): TourDefinition[] {
  const forRole = (s: TourStep) => !s.roles || s.roles.includes(role);
  if (role === "owner") return adminTours.map((t) => ({ ...t, steps: t.steps.filter(forRole) }));
  const mine = new Set<string>(tabsFor(role).map((t) => t.id));
  const open = (path = "") => mine.has(new URLSearchParams(path.split("?")[1]).get("tab") ?? "overview");
  return adminTours
    .filter((t) => open(t.path)) // a tour about a page of the other site isn't offered at all
    .map((t) => {
      const steps = t.steps.map((s) => ({ ...s, path: s.path ?? t.path, optional: true })).filter((s) => open(s.path) && forRole(s));
      return { ...t, steps };
    })
    .filter((t) => t.steps.length > 0);
}

/** Tours for the admin. Mounted only after sign-in, so this text never ships to visitors. The admin's screens are English;
    the tours also speak Arabic: they follow the site's language, and the button in the tour itself changes it.
    The first one opens by itself, once per browser, for the admin of one site: they are usually new here. */
export default function AdminTour({ role }: { role: Role }) {
  const navigate = useNavigate();
  const { lang } = useI18n();
  const tours = useMemo(() => toursFor(role), [role]);
  return <SiteTourProvider tours={tours} lang={lang} langs={{ en: "English", ar: "العربية" }} role={role} navigate={(p) => void navigate(p)} launcher={false} theme={theme} autoStart={role === "owner" ? undefined : "admin-start"} />;
}
