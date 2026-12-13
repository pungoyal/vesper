import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type ThemeId = "obsidian" | "paper" | "indigo" | "moss";

export interface ThemeMeta {
  id: ThemeId;
  label: string;
  isDark: boolean;
  bgHex: string;
  accentHex: string;
}

export const THEMES: readonly ThemeMeta[] = [
  { id: "obsidian", label: "Obsidian Ember", isDark: true, bgHex: "#090A0D", accentHex: "#E6A960" },
  { id: "paper", label: "Twilight Paper", isDark: false, bgHex: "#F5F0E6", accentHex: "#B94027" },
  { id: "indigo", label: "Celestial Indigo", isDark: true, bgHex: "#0E1426", accentHex: "#E67358" },
  { id: "moss", label: "Midnight Moss", isDark: true, bgHex: "#0A110E", accentHex: "#DFB062" },
] as const;

export function getThemeMeta(id: ThemeId): ThemeMeta {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]!;
}

/**
 * Automatic nocturnal schedule in the user's local timezone:
 * - 19:00..05:59 -> Obsidian Ember (warm nocturnal dark)
 * - 06:00..18:59 -> Twilight Paper (warm cotton light)
 */
export function isNocturnalHour(hour: number): boolean {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  return normalized >= 19 || normalized < 6;
}

export function resolveAutoTheme(now: Date = new Date()): ThemeId {
  return isNocturnalHour(now.getHours()) ? "obsidian" : "paper";
}

export function applyThemeToDocument(theme: ThemeId): void {
  if (typeof document === "undefined") return;
  const meta = getThemeMeta(theme);
  const root = document.documentElement;
  root.classList.toggle("dark", meta.isDark);
  root.dataset.theme = theme;

  const colorScheme = document.querySelector('meta[name="color-scheme"]');
  if (colorScheme) {
    colorScheme.setAttribute("content", meta.isDark ? "dark" : "light");
  }
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute("content", meta.bgHex);
  }
}

export interface ThemeContextValue {
  theme: ThemeId;
  meta: ThemeMeta;
  isDark: boolean;
  isAuto: boolean;
  setTheme: (next: ThemeId) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "obsidian",
  meta: THEMES[0]!,
  isDark: true,
  isAuto: true,
  setTheme: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Strictly in-memory RAM state — zero localStorage/sessionStorage/cookies.
  const [theme, setThemeState] = useState<ThemeId>(() => resolveAutoTheme());
  const [isAuto, setIsAuto] = useState(true);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  useEffect(() => {
    if (!isAuto) return;
    const id = window.setInterval(() => {
      const next = resolveAutoTheme();
      setThemeState((cur) => (cur === next ? cur : next));
    }, 60_000);
    return () => window.clearInterval(id);
  }, [isAuto]);

  const setTheme = useCallback((next: ThemeId) => {
    setIsAuto(false);
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setIsAuto(false);
    setThemeState((cur) => (getThemeMeta(cur).isDark ? "paper" : "obsidian"));
  }, []);

  const meta = useMemo(() => getThemeMeta(theme), [theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, meta, isDark: meta.isDark, isAuto, setTheme, toggleTheme }),
    [theme, meta, isAuto, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
