import { lazy, Suspense } from "react";
import { BrowserRouter } from "react-router-dom";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { PageTransition, usePageLocation } from "./components/PageTransition";
import { ConfigProvider } from "./lib/config";
import { I18nProvider } from "./lib/i18n";
import { detectSite } from "./lib/site";

const AiSite = lazy(() => import("./pages/ai/AiSite"));
const TradingSite = lazy(() => import("./pages/trading/TradingSite"));
const Admin = lazy(() => import("./pages/admin/Admin"));

function Router() {
  const { pathname } = usePageLocation();
  if (pathname.startsWith("/admin")) return <Admin />;
  return detectSite() === "trading" ? <TradingSite /> : <AiSite />;
}

export default function App() {
  return (
    <I18nProvider>
      <ConfigProvider>
        <BrowserRouter>
          <ErrorBoundary>
            <PageTransition>
              <Suspense fallback={<div className="min-h-dvh bg-ink" />}>
                <Router />
              </Suspense>
            </PageTransition>
          </ErrorBoundary>
        </BrowserRouter>
      </ConfigProvider>
    </I18nProvider>
  );
}
