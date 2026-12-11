/** Plain label text. (Kept for the trading pages.) */
export function RollText({ text, className = "" }: { text: string; className?: string }) {
  return className ? <span className={className}>{text}</span> : <>{text}</>;
}
