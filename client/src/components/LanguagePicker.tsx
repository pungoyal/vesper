import { Check, Globe, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "../i18n";

interface LanguagePickerProps {
  compact?: boolean;
}

export function LanguagePicker({ compact = false }: LanguagePickerProps) {
  const { locale, meta, languages, setLocale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    if (window.matchMedia("(pointer: fine)").matches) {
      searchRef.current?.focus();
    }
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.englishName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q),
    );
  }, [languages, query]);

  const shortCode = meta.code.split("-")[0]?.toUpperCase() ?? "EN";

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={() => {
          setQuery("");
          setOpen((v) => !v);
        }}
        aria-label={t("languageAria")}
        aria-expanded={open}
        aria-haspopup="dialog"
        title={`${meta.name} (${meta.englishName})`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-hairline bg-linen-subtle/75 hover:border-hairline-strong hover:text-ink text-slate transition-colors duration-150 cursor-pointer active:scale-95 whitespace-nowrap"
      >
        <Globe className="w-3.5 h-3.5 text-twilight shrink-0" />
        <span className="font-mono text-[10.5px] sm:text-[11px] uppercase sm:hidden">
          {shortCode}
        </span>
        <span className="hidden sm:inline font-mono text-[11px] max-w-[100px] truncate">
          {compact ? shortCode : `${shortCode} · 50`}
        </span>
      </button>

      {open &&
        createPortal(
          <>
            <button
              type="button"
              aria-label={t("languageAria")}
              onClick={() => setOpen(false)}
              className="fixed inset-0 z-40 bg-night-inlay/40 md:bg-transparent backdrop-blur-[2px] md:backdrop-blur-none cursor-default"
            />

            <aside
              role="dialog"
              aria-label={t("languageAria")}
              className="fixed z-50 inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] md:inset-x-auto md:bottom-auto md:end-6 md:top-[76px] md:w-[320px] max-h-[min(75dvh,460px)] flex flex-col rounded-2xl vesper-modal overflow-hidden animate-panel-in"
            >
              <div className="flex items-center gap-2 px-3.5 py-3 border-b border-hairline">
                <Search className="w-4 h-4 text-muted shrink-0" />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t("languageSearchPlaceholder")}
                  aria-label={t("languageSearchPlaceholder")}
                  className="flex-1 min-w-0 bg-transparent border-none outline-none text-[16px] lg:text-[13px] text-ink placeholder:text-muted"
                />
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t("shortcutClose")}
                  className="flex items-center justify-center w-7 h-7 rounded-full text-slate hover:text-ink hover:bg-tint/60 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto vesper-scroll p-1.5">
                {filtered.length === 0 ? (
                  <p className="py-8 text-center text-[13px] text-muted">{t("languageNoMatch")}</p>
                ) : (
                  filtered.map((lang) => {
                    const selected = lang.code === locale;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => {
                          setLocale(lang.code);
                          setOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-start transition-colors cursor-pointer ${
                          selected
                            ? "bg-wax-soft text-wax font-medium"
                            : "text-ink/85 hover:bg-linen-subtle hover:text-ink"
                        }`}
                      >
                        <span className="flex flex-col min-w-0">
                          <span className="text-[14px] leading-snug truncate" dir={lang.dir}>
                            {lang.name}
                          </span>
                          {lang.englishName !== lang.name && (
                            <span className="text-[11px] text-muted truncate">
                              {lang.englishName}
                            </span>
                          )}
                        </span>

                        <span className="flex items-center gap-2 shrink-0">
                          <span className="font-mono text-[10px] text-muted uppercase">
                            {lang.code}
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-wax" />}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-3.5 py-2.5 border-t border-hairline bg-linen-subtle/70 font-mono text-[10.5px] text-slate text-center">
                {t("languageMatchHint")}
              </div>
            </aside>
          </>,
          document.body,
        )}
    </div>
  );
}
