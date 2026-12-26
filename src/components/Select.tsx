import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type Option<T extends string> = { value: T; label: string; icon?: ReactNode; disabled?: boolean };
type Props<T extends string> = { value: T; onChange: (v: T) => void; options: Option<T>[]; className?: string; disabled?: boolean; /** sends the value along with a form */ name?: string; /** the chosen option's icon on the button too; for short names */ withIcon?: boolean; "aria-label"?: string };

const GAP = 6;
const MAX_H = 372; // eight options without scrolling

/** A dropdown in the site's own look. The focus stays on the button; the list floats above everything, windows included. */
export function Select<T extends string>({ value, onChange, options, className = "input", disabled, name, withIcon, "aria-label": label }: Props<T>) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [place, setPlace] = useState<CSSProperties>({});
  const chosen = options.findIndex((o) => o.value === value);

  const show = () => {
    button.current?.focus(); // Safari doesn't focus a pressed button
    setAt(Math.max(chosen, 0));
    setOpen(true);
  };
  const pick = (o?: Option<T>) => {
    if (o?.disabled) return;
    setOpen(false);
    if (o && o.value !== value) onChange(o.value);
  };

  // under the button, or above it when there is more room there
  useLayoutEffect(() => {
    if (!open) return;
    const put = () => {
      const r = button.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom - GAP * 2;
      const above = r.top - GAP * 2;
      const up = below < Math.min(MAX_H, list.current?.scrollHeight ?? MAX_H) && above > below;
      setPlace({ left: r.left, width: r.width, maxHeight: Math.min(MAX_H, up ? above : below), ...(up ? { bottom: window.innerHeight - r.top + GAP } : { top: r.bottom + GAP }) });
    };
    put();
    window.addEventListener("resize", put);
    window.addEventListener("scroll", put, true);
    return () => {
      window.removeEventListener("resize", put);
      window.removeEventListener("scroll", put, true);
    };
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: "nearest" });
  }, [open, at, id]);

  const key = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey) return;
    // the nearest option that can be chosen, looking one way from `from`
    const next = (from: number, step: 1 | -1) => {
      let i = from;
      while (options[i]?.disabled) i += step;
      return options[i] ? i : at;
    };
    const move: Record<string, number> = { ArrowDown: next(at + 1, 1), ArrowUp: next(at - 1, -1), Home: next(0, 1), End: next(options.length - 1, -1) };
    if (e.key === "Escape" && open) {
      e.stopPropagation(); // closes the list, not the window behind it
      setOpen(false);
    } else if (e.key in move) {
      e.preventDefault();
      if (open) setAt(move[e.key]);
      else show();
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) pick(options[at]);
      else show();
    } else if (e.key.length === 1 && !e.altKey) {
      // typing jumps to the option that starts with it
      const now = Date.now();
      typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(typed.current.text));
      if (hit < 0) return;
      if (!open) show();
      setAt(hit);
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${at}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={key}
        onBlur={() => setOpen(false)}
        className={`${className} flex items-center gap-2 text-start transition-colors enabled:hover:border-aq/60 ${open ? "!border-aq" : ""}`}
      >
        {withIcon && options[chosen]?.icon && <span className="-my-1.5 shrink-0">{options[chosen].icon}</span>}
        <span className="min-w-0 flex-1 truncate">{options[chosen]?.label ?? "\u00a0"}</span>
        <ChevronDown size={16} aria-hidden className={`shrink-0 transition-transform duration-200 ${open ? "rotate-180 text-aq-light" : "text-mute"}`} />
      </button>
      {name && <input type="hidden" name={name} value={value} disabled={disabled} />}
      {open &&
        createPortal(
          <ul ref={list} id={id} role="listbox" aria-label={label} style={place} onMouseDown={(e) => e.preventDefault()} className="animate-fade-in fixed z-[90] overflow-y-auto overscroll-contain rounded-xl border border-ink-line bg-ink-3 p-1.5 shadow-2xl shadow-black/60 [scrollbar-color:rgb(var(--ink-line))_transparent] [scrollbar-width:thin]">
            {options.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === chosen}
                aria-disabled={o.disabled || undefined}
                onMouseMove={() => i !== at && !o.disabled && setAt(i)}
                onClick={() => pick(o)}
                className={`flex min-h-[44px] ${o.disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"} select-none items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm ${i === at ? "bg-aq/15 text-white" : "text-[#c4d4ea]"} ${i === chosen ? "font-semibold !text-white" : ""}`}
              >
                {o.icon}
                <span className="min-w-0 flex-1">{o.label}</span>
                {i === chosen && <Check size={16} className="shrink-0 text-aq-light" aria-hidden />}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
