import { Check, Moon, Sun, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { THEMES, useTheme } from "../theme";

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const { theme, meta, isDark, isAuto, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const activeOptionRef = useRef<HTMLButtonElement | null>(null);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    activeOptionRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [close, open]);

  const title = isAuto
    ? `Theme: ${meta.label} (auto from local time) — click to switch`
    : `Theme: ${meta.label} — click to switch`;

  return (
    <div className={`relative shrink-0 ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Choose theme"
        aria-expanded={open}
        aria-haspopup="dialog"
        title={title}
        className="flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-slate hover:text-ink hover:bg-tint/70 border border-transparent hover:border-hairline transition-colors duration-150 cursor-pointer active:scale-95 shrink-0"
      >
        {isDark ? (
          <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-wax" />
        ) : (
          <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-wax" />
        )}
      </button>

      {open &&
        createPortal(
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Close theme picker"
              onClick={close}
              className="fixed inset-0 z-40 bg-black/45 md:bg-transparent backdrop-blur-[2px] md:backdrop-blur-none cursor-default"
            />

            <aside
              role="dialog"
              aria-label="Choose theme"
              className="fixed z-50 inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-auto md:end-6 md:top-[76px] md:w-[248px] rounded-2xl vesper-modal p-2.5 flex flex-col gap-1.5 animate-panel-in"
            >
              <div className="flex items-center justify-between px-2 py-1">
                <span className="font-mono text-[10.5px] uppercase tracking-[0.09em] text-muted">
                  Theme {isAuto ? "· Auto" : ""}
                </span>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close theme picker"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-slate hover:text-ink hover:bg-linen-subtle cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {THEMES.map((opt) => {
                const selected = opt.id === theme;
                return (
                  <button
                    key={opt.id}
                    ref={selected ? activeOptionRef : undefined}
                    type="button"
                    onClick={() => {
                      setTheme(opt.id);
                      close();
                    }}
                    aria-pressed={selected}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-start transition-colors cursor-pointer ${
                      selected
                        ? "bg-wax-soft text-ink font-medium"
                        : "text-slate hover:bg-linen-subtle hover:text-ink"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-5 h-5 rounded-full border border-hairline-strong flex items-center justify-center shrink-0"
                        style={{ backgroundColor: opt.bgHex }}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: opt.accentHex }}
                        />
                      </span>
                      <span className="text-[13px] truncate">{opt.label}</span>
                    </span>
                    {selected && <Check className="w-3.5 h-3.5 text-wax shrink-0" />}
                  </button>
                );
              })}
            </aside>
          </>,
          document.body,
        )}
    </div>
  );
}
