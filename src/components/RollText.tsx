/**
 * Hover text effect: the label rolls up and a brand-blue copy rolls in from below.
 * Latin text rolls letter by letter; Arabic rolls as one piece so the letters stay joined.
 * Triggers when any parent link or button is hovered.
 */
export function RollText({ text, className = "" }: { text: string; className?: string }) {
  const arabic = /[؀-ۿ]/.test(text);
  const units = arabic ? [text] : Array.from(text);
  const row = (copy: boolean) => (
    <span className={copy ? "roll-b" : "roll-a"} aria-hidden={copy || undefined}>
      {units.map((u, i) => (
        <span key={i} className="roll-u" style={{ transitionDelay: `${i * 18}ms` }}>
          {u === " " ? " " : u}
        </span>
      ))}
    </span>
  );
  return (
    <span className={`roll ${className}`}>
      {row(false)}
      {row(true)}
    </span>
  );
}
