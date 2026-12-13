import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type ThemeMode = "light" | "dark";

/**
 * Automatic nocturnal schedule in the user's local timezone:
 * - 19:00..05:59 -> Celestial Indigo ("dark")
 * - 06:00..18:59 -> Twilight Paper ("light")
 */
export function isNocturnalHour(hour: number): boolean {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  return normalized >= 19 || normalized < 6;
}

export function resolveAutoTheme(now: Date = new Date()): ThemeMode {
  return isNocturnalHour(now.getHours()) ? "dark" : "light";
}

export function applyThemeToDocument(theme: ThemeMode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.dataset.theme = theme;

  const colorScheme = document.querySelector('meta[name="color-scheme"]');
  if (colorScheme) {
    colorScheme.setAttribute("content", theme === "dark" ? "dark" : "light");
  }
  const themeColor = document.querySelector('meta[name="theme-color"]');
  if (themeColor) {
    themeColor.setAttribute("content", theme === "dark" ? "#0E1426" : "#F5F0E6");
  }
}

export interface ThemeContextValue {
  theme: ThemeMode;
  isAuto: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  isAuto: true,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Strictly in-memory RAM state — zero localStorage/sessionStorage/cookies.
  const [theme, setTheme] = useState<ThemeMode>(() => resolveAutoTheme());
  const [isAuto, setIsAuto] = useState(true);

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  // Gently follow local sunset/sunrise while user hasn't manually toggled.
  useEffect(() => {
    if (!isAuto) return;
    const id = window.setInterval(() => {
      const next = resolveAutoTheme();
      setTheme((cur) => (cur === next ? cur : next));
    }, 60_000);
    return () => window.clearInterval(id);
  }, [isAuto]);

  const toggleTheme = useCallback(() => {
    setIsAuto(false);
    setTheme((cur) => (cur === "dark" ? "light" : "dark"));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, isAuto, toggleTheme }),
    [theme, isAuto, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
