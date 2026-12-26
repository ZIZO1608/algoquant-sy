import { Component, type ReactNode } from "react";
import { endIntro } from "../lib/intro";

declare global {
  interface Window {
    /** Loads the page again after a short wait, a few times at most (index.html). false: tried enough. */
    __aqReload?: () => boolean;
  }
}

/** The browser couldn't get a part of the site: usually a new version went live after this page was opened. */
const missingPart = (e: unknown) => /dynamically imported module|importing a module script|module script failed|unable to preload|failed to fetch/i.test(String((e as Error)?.message ?? e));

type Props = { children: ReactNode; /** for an extra such as the tour: when it breaks, leave it out and keep the page */ quiet?: boolean };

/** Without this, any error leaves an empty dark page. */
export class ErrorBoundary extends Component<Props, { state: "" | "updating" | "broken" }> {
  state = { state: "" as "" | "updating" | "broken" };
  static getDerivedStateFromError() {
    return { state: "broken" as const };
  }
  componentDidCatch(error: unknown) {
    if (!this.props.quiet) endIntro(true);
    if (!this.props.quiet && missingPart(error) && window.__aqReload?.()) this.setState({ state: "updating" });
  }
  render() {
    const { state } = this.state;
    if (!state) return this.props.children;
    if (this.props.quiet) return null;
    // outside the language provider's reach on purpose: it must work whatever broke
    const ar = document.documentElement.lang === "ar";
    return (
      <div role="alert" className="grid min-h-dvh place-items-center bg-ink p-6 text-center text-white" dir={ar ? "rtl" : "ltr"}>
        {state === "updating" ? (
          <p className="text-lg font-bold">{ar ? "عم نحدّث الموقع، ثواني…" : "The site is being updated, a few seconds…"}</p>
        ) : (
          <div>
            <p className="text-lg font-bold">{ar ? "ما قدرنا نفتح الصفحة" : "This page couldn't open"}</p>
            <p className="mt-2 text-sm text-mute">{ar ? "حدّثها، وإذا ضلّت هيك جرّب بعد شوي." : "Load it again. If it stays like this, try a little later."}</p>
            <button type="button" className="btn-primary mt-5" onClick={() => window.location.reload()}>{ar ? "حدّث الصفحة" : "Load again"}</button>
          </div>
        )}
      </div>
    );
  }
}
