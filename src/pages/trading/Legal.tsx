import { Link } from "react-router-dom";
import { PageHero } from "../../components/ui";
import { LEGAL_UPDATED, privacySections, termsSections } from "../../content/legal";
import { useConfig } from "../../lib/config";
import { l, useI18n } from "../../lib/i18n";

export default function LegalPage({ doc }: { doc: "terms" | "privacy" }) {
  const { t, lang } = useI18n();
  const { legal, email } = useConfig();
  const who = { entity: legal.entity, law: legal.law, email: email || "info@algoquant-sy.com" };
  const sections = doc === "terms" ? termsSections(who) : privacySections(who);
  const date = new Intl.DateTimeFormat(lang === "ar" ? "ar-u-nu-latn" : "en-GB", { dateStyle: "long" }).format(new Date(`${LEGAL_UPDATED}T12:00:00`));
  return (
    <>
      <PageHero
        title={doc === "terms" ? l("Terms and conditions", "الشروط والأحكام") : l("Privacy policy", "سياسة الخصوصية")}
        lead={l(`Last updated: ${date}`, `آخر تحديث: ${date}`)}
      />
      <div className="wrap grid gap-10 lg:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label={t(l("On this page", "بهالصفحة"))} className="hidden lg:block">
          <ul className="sticky top-24 space-y-0.5 text-sm">
            {sections.map((s, i) => <li key={i}><a href={`#s${i}`} className="block py-1.5 text-mute transition-colors hover:text-white">{t(s.h)}</a></li>)}
          </ul>
        </nav>
        <div className="max-w-[72ch]">
          {sections.map((s, i) => (
            <section key={i} id={`s${i}`} className="mb-9 scroll-mt-24">
              <h2 className="mb-3 text-xl font-bold">{t(s.h)}</h2>
              {s.p.map((p, j) => <p key={j} className="mb-3 leading-relaxed text-[#c4d4ea]">{t(p)}</p>)}
            </section>
          ))}
          <p className="border-t border-ink-line pt-5 text-sm">
            <Link to={doc === "terms" ? "/privacy" : "/terms"} className="font-semibold text-aq-light">{doc === "terms" ? t(l("Read the privacy policy", "اقرأ سياسة الخصوصية")) : t(l("Read the terms and conditions", "اقرأ الشروط والأحكام"))}</Link>
          </p>
        </div>
      </div>
    </>
  );
}
