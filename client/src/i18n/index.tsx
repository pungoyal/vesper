import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { en, type TranslationKey, type Translations } from "./en";
import {
  getLanguageMeta,
  inferLocale,
  LANGUAGES,
  type LanguageMeta,
  type LocaleCode,
} from "./languages";

// Vite code-splits every non-English locale into its own tiny chunk served from the same origin.
const localeLoaders = import.meta.glob<{ default: Translations }>("./locales/*.ts");

const loadedCache = new Map<LocaleCode, Translations>([["en", en]]);

async function loadLocaleDictionary(code: LocaleCode): Promise<Translations> {
  const cached = loadedCache.get(code);
  if (cached) return cached;

  const loader = localeLoaders[`./locales/${code}.ts`];
  if (!loader) return en;

  const mod = await loader();
  const dict = mod.default ?? en;
  loadedCache.set(code, dict);
  return dict;
}

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in vars ? String(vars[key]) : match,
  );
}

export interface I18nContextValue {
  locale: LocaleCode;
  meta: LanguageMeta;
  languages: readonly LanguageMeta[];
  setLocale: (code: LocaleCode) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  meta: LANGUAGES[0]!,
  languages: LANGUAGES,
  setLocale: () => {},
  t: (key, vars) => interpolate(en[key], vars),
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleCode>(() => inferLocale());
  const [dict, setDict] = useState<Translations>(() => loadedCache.get(locale) ?? en);

  useEffect(() => {
    let cancelled = false;
    const meta = getLanguageMeta(locale);
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;

    const cached = loadedCache.get(locale);
    if (cached) {
      setDict(cached);
      return;
    }

    void loadLocaleDictionary(locale).then((loaded) => {
      if (!cancelled) {
        setDict(loaded);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [locale]);

  useEffect(() => {
    if (!document.hidden) {
      document.title = dict.docTitle;
    }
  }, [dict.docTitle]);

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next);
  }, []);

  const t = useCallback(
    (key: TranslationKey, vars?: Record<string, string | number>) => {
      const template = dict[key] ?? en[key];
      return interpolate(template, vars);
    },
    [dict],
  );

  const meta = useMemo(() => getLanguageMeta(locale), [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      meta,
      languages: LANGUAGES,
      setLocale,
      t,
    }),
    [locale, meta, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
