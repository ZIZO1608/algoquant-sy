import { useNavigate } from "react-router-dom";
import { SiteTourProvider } from "./SiteTourProvider";
import { adminTours } from "./adminTours";
import { theme } from "./theme";

/** Tours for the admin. Mounted only after sign-in, so this text never ships to visitors. The admin is English only. */
export default function AdminTour() {
  const navigate = useNavigate();
  return <SiteTourProvider tours={adminTours} lang="en" navigate={(p) => void navigate(p)} launcher={false} theme={theme} />;
}
