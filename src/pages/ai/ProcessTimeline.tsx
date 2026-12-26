import { useRef, type CSSProperties } from "react";
import { SectionHead } from "../../components/ui";
import { steps } from "../../content/ai";
import { useScrollProgress } from "../../lib/scrollProgress";
import { l, useI18n } from "../../lib/i18n";

/** "How we work": the five steps in a row on wide screens, a list on phones. */
export function ProcessTimeline() {
  const { t } = useI18n();
  const list = useRef<HTMLOListElement>(null);
  useScrollProgress(list);
  return (
    <section className="wrap mt-24">
      <SectionHead
        kicker={l("How we work", "كيف منشتغل")}
        title={l("From first call to launch", "من أول اتصال للإطلاق")}
        lead={l("Five clear steps. You always know what happens next.", "خمس خطوات واضحة. دايماً بتعرف شو الخطوة الجاية.")}
      />
      <ol ref={list} data-tour="ai-process" className="grid gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-6">
        {steps.map((s, i) => (
          <li key={s.name.en} className="step border-t border-ink-line pt-4" style={{ "--i": i } as CSSProperties}>
            <span className="num text-sm text-mute" dir="ltr">
              {String(i + 1).padStart(2, "0")}
            </span>
            <h3 className="mt-2 text-lg font-semibold">{t(s.name)}</h3>
            <p className="mt-1 text-sm leading-relaxed text-mute">{t(s.desc)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
