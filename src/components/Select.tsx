import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export type SelectOption = { value: string; label: string; desc?: string; icon?: LucideIcon };

/**
 * Branded dropdown that replaces a native <select>.
 * Submits through a hidden input named `name`, so plain FormData keeps working.
 * Keyboard: Enter/Space/↓ to open, ↑↓ Home End to move, Enter to pick, Esc to close, letters to jump.
 */
export function Select({
  name,
  options,
  placeholder,
  value: controlled,
  defaultValue = "",
  onChange,
  required = false,
  className = "",
}: {
  name?: string;
  options: SelectOption[];
  placeholder: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  required?: boolean;
  className?: string;
}) {
  const id = useId();
  const [inner, setInner] = useState(defaultValue);
  const value = controlled ?? inner;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [up, setUp] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const selected = options.find((o) => o.value === value);
  const SelectedIcon = selected?.icon;

  const choose = (v: string) => {
    if (controlled === undefined) setInner(v);
    onChange?.(v);
    setOpen(false);
    button.current?.focus();
  };

  const show = () => {
    const r = button.current!.getBoundingClientRect();
    setUp(window.innerHeight - r.bottom < 340 && r.top > window.innerHeight - r.bottom);
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  const onKey = (e: KeyboardEvent) => {
    const last = options.length - 1;
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === "ArrowDown") setActive((a) => Math.min(last, a + 1));
    else if (e.key === "ArrowUp") setActive((a) => Math.max(0, a - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(last);
    else if (e.key === "Enter" || e.key === " ") choose(options[active].value);
    else if (e.key === "Escape" || e.key === "Tab") {
      setOpen(false);
      if (e.key === "Tab") return;
    } else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.at > 700 ? "" : typed.current.text) + e.key.toLowerCase(), at: now };
      const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
      if (hit >= 0) setActive(hit);
      return;
    } else return;
    e.preventDefault();
  };

  return (
    <div ref={root} className={`relative ${className}`}>
      {name && <input type="hidden" name={name} value={value} />}
      {/* lets the browser's own "please fill in" check work for required dropdowns */}
      {required && <input tabIndex={-1} aria-hidden required value={value} onChange={() => {}} onFocus={() => button.current?.focus()} className="pointer-events-none absolute bottom-0 left-1/2 h-px w-px opacity-0" />}
      <button
        ref={button}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKey}
        className={`input group flex items-center gap-3 text-start transition duration-200 ${open ? "border-aq shadow-[0_0_0_4px_rgba(8,155,251,.15)]" : "hover:border-aq/50"}`}
      >
        {SelectedIcon && (
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-aq/15 text-aq-light">
            <SelectedIcon size={15} />
          </span>
        )}
        <span className={`flex-1 truncate ${selected ? "text-white" : "text-mute/60"}`}>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={17} className={`shrink-0 text-aq-light transition duration-300 ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={`${id}-list`}
            role="listbox"
            initial={{ opacity: 0, y: up ? 8 : -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: up ? 6 : -6, scale: 0.98 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: up ? "bottom" : "top" }}
            className={`absolute inset-x-0 z-50 max-h-[320px] overflow-auto rounded-2xl border border-ink-line bg-ink-2/95 p-1.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,.8),0_0_40px_-10px_rgba(8,155,251,.35)] backdrop-blur-xl ${up ? "bottom-full mb-2" : "top-full mt-2"}`}
          >
            {options.map((o, i) => {
              const Icon = o.icon;
              const isSel = o.value === value;
              return (
                <li
                  key={o.value}
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={isSel}
                  onPointerEnter={() => setActive(i)}
                  onClick={() => choose(o.value)}
                  className="relative flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5"
                >
                  {i === active && <motion.span layoutId={`${id}-hl`} transition={{ type: "spring", damping: 30, stiffness: 500 }} className="absolute inset-0 rounded-xl bg-aq/[0.12] ring-1 ring-aq/30" />}
                  {Icon && (
                    <span className={`relative grid h-9 w-9 shrink-0 place-items-center rounded-xl border transition duration-200 ${i === active || isSel ? "border-aq/50 bg-gradient-to-br from-aq/35 to-aq/5 text-white" : "border-ink-line bg-ink/60 text-aq-light"}`}>
                      <Icon size={17} />
                    </span>
                  )}
                  <span className="relative min-w-0 flex-1">
                    <span className={`block text-sm font-bold ${isSel ? "text-aq-light" : "text-white"}`}>{o.label}</span>
                    {o.desc && <span className="block truncate text-xs text-mute">{o.desc}</span>}
                  </span>
                  {isSel && <Check size={16} className="relative shrink-0 text-aq-light" />}
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
