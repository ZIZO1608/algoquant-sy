"use client"; // needed by Next.js, ignored elsewhere
import { useEffect, useRef } from "react";
import "./site-tour.js";
import type { TourConfig, TourDefinition } from "./site-tour";

type Props = Omit<TourConfig, "tours" | "lang" | "role" | "navigate"> & {
  tours: TourDefinition[];
  lang: string;
  role?: string | string[] | null;
  navigate: (path: string) => void;
};

/** Mount once, inside the router and the auth provider. Renders nothing itself. */
export function SiteTourProvider({ tours, lang, role, navigate, ...rest }: Props) {
  // The tour reads the latest values through this ref, so a language or role change never restarts it.
  const live = useRef({ lang, role, navigate });
  live.current = { lang, role, navigate };

  useEffect(() => {
    window.SiteTour.init({
      ...rest,
      tours,
      lang: () => live.current.lang,
      role: () => live.current.role ?? null,
      navigate: (p) => live.current.navigate(p),
    });
    return () => window.SiteTour.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tours]); // keep `tours` a module-level constant

  const roleKey = Array.isArray(role) ? role.join() : role;
  useEffect(() => window.SiteTour.refresh(), [lang, roleKey]);
  return null;
}
