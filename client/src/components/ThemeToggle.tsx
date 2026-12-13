import { Moon, Sun } from "lucide-react";
import { useTheme } from "../theme";

interface ThemeToggleProps {
  className?: string;
}

export function ThemeToggle({ className = "" }: ThemeToggleProps) {
  const { theme, isAuto, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const label = isDark
    ? "Switch to Twilight Paper (day mode)"
    : "Switch to Celestial Indigo (night mode)";
  const title = isAuto
    ? `${isDark ? "Night mode (auto from local time)" : "Day mode (auto from local time)"} — click to switch`
    : label;

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={title}
      className={`flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-full text-slate hover:text-ink hover:bg-tint/70 border border-transparent hover:border-hairline transition-colors duration-150 cursor-pointer active:scale-95 shrink-0 ${className}`}
    >
      {isDark ? (
        <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-wax" />
      ) : (
        <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-twilight" />
      )}
    </button>
  );
}
