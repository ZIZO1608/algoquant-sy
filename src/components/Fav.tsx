import { Star } from "lucide-react";
import { useState } from "react";
import { l, useI18n } from "../lib/i18n";
import { toggleFavorite, useDesk, type FavKind } from "../lib/my";

/** Star that saves something to the visitor's desk (/my). */
export function Fav({ kind, id, name, className = "" }: { kind: FavKind; id: string | number; name: string; className?: string }) {
  const { t } = useI18n();
  const on = useDesk().favorites.includes(`${kind}:${id}`);
  const [pop, setPop] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? t(l("Remove from favourites:", "شيل من المفضلة:")) : t(l("Add to favourites:", "ضيف للمفضلة:"))} ${name}`}
      title={on ? t(l("In your favourites", "بالمفضلة عندك")) : t(l("Add to favourites", "ضيف للمفضلة"))}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setPop(!on);
        void toggleFavorite(kind, id);
      }}
      onAnimationEnd={() => setPop(false)}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-lg transition-colors hover:bg-white/5 ${on ? "text-amber-300" : "text-mute hover:text-white"} ${pop ? "star-pop" : ""} ${className}`}
    >
      <Star size={18} fill={on ? "currentColor" : "none"} />
    </button>
  );
}
