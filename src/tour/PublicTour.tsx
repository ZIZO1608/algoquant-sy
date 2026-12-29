import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { INSTANT } from "../components/PageTransition";
import { useConfig } from "../lib/config";
import { useI18n } from "../lib/i18n";
import { SiteTourProvider } from "./SiteTourProvider";
import { publicTours } from "./publicTours";
import { theme } from "./theme";

/** Tours for the AI and trading sites. Opened from the "Tour" button in the header (or the phone menu). */
export default function PublicTour() {
  const navigate = useNavigate();
  const { lang } = useI18n();
  const { quant } = useConfig().features;
  // a switched-off page has nothing to explain
  const tours = useMemo(() => (quant ? publicTours : publicTours.filter((x) => x.id !== "trading-research")), [quant]);
  return <SiteTourProvider tours={tours} lang={lang} navigate={(p) => void navigate(p, { state: INSTANT })} launcher={false} theme={theme} />;
}
