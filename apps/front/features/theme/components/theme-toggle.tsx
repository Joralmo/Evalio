"use client";

import { MoonStar, SunMedium } from "lucide-react";
import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";

type ThemeToggleProps = {
  lightLabel?: string;
  darkLabel?: string;
};

export function ThemeToggle({
  lightLabel = "Modo claro",
  darkLabel = "Modo oscuro",
}: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  if (!mounted) {
    return (
      <span
        className="inline-flex min-h-10 min-w-10 rounded-full border"
        style={{
          borderColor: "var(--border)",
          backgroundColor: "var(--card)",
        }}
        aria-hidden="true"
      />
    );
  }

  const isDark = resolvedTheme !== "light";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition"
      style={{
        borderColor: "var(--border)",
        backgroundColor: "var(--card)",
        color: "var(--foreground)",
      }}
      aria-label={isDark ? lightLabel : darkLabel}
      title={isDark ? lightLabel : darkLabel}
    >
      {isDark ? <SunMedium className="h-4 w-4" /> : <MoonStar className="h-4 w-4" />}
      <span>{isDark ? lightLabel : darkLabel}</span>
    </button>
  );
}
