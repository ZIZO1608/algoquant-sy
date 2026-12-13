import { memo, useEffect, useRef } from "react";
import { useI18n } from "../lib/i18n";

/** Official TradingView embed widget. `widget` is the embed name, e.g. "ticker-tape". */
export const TradingView = memo(function TradingView({
  widget,
  config,
  height,
  className = "",
}: {
  widget: string;
  config: Record<string, unknown>;
  height?: number;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const { lang } = useI18n();
  const json = JSON.stringify(config);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.innerHTML = '<div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div>';
    const s = document.createElement("script");
    s.src = `https://s3.tradingview.com/external-embedding/embed-widget-${widget}.js`;
    s.async = true;
    s.type = "text/javascript";
    s.innerHTML = JSON.stringify({
      colorTheme: "dark",
      isTransparent: true,
      locale: lang === "ar" ? "ar_AE" : "en",
      ...JSON.parse(json),
    });
    el.appendChild(s);
    return () => {
      el.innerHTML = "";
    };
  }, [widget, json, lang]);

  // TradingView's script rewrites the container's style to height:100%, so the size lives on an outer box
  return (
    <div className={`w-full ${className}`} style={height ? { height } : undefined}>
      <div ref={box} className="tradingview-widget-container h-full w-full" dir="ltr" />
    </div>
  );
});
