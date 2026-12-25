import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { SiteTourProvider } from "./SiteTourProvider";
import { tabsFor, type Role } from "../pages/admin/nav";
import { adminTours } from "./adminTours";
import type { TourDefinition } from "./site-tour";
import { theme } from "./theme";

/** A site's admin gets only the steps about pages they can open; what isn't on their page is passed over quietly. */
function toursFor(role: Role): TourDefinition[] {
  if (role === "owner") return adminTours;
  const mine = new Set<string>(tabsFor(role).map((t) => t.id));
  const open = (path = "") => mine.has(new URLSearchParams(path.split("?")[1]).get("tab") ?? "overview");
  return adminTours
    .map((t) => {
      const steps = t.steps.map((s) => ({ ...s, path: s.path ?? t.path, optional: true })).filter((s) => open(s.path) && !(s.roles && !s.roles.includes(role)));
      return { ...t, path: steps[0]?.path, steps };
    })
    .filter((t) => t.steps.length > 0);
}

/** Tours for the admin. Mounted only after sign-in, so this text never ships to visitors. The admin is English only. */
export default function AdminTour({ role }: { role: Role }) {
  const navigate = useNavigate();
  const tours = useMemo(() => toursFor(role), [role]);
  return <SiteTourProvider tours={tours} lang="en" navigate={(p) => void navigate(p)} launcher={false} theme={theme} />;
}
