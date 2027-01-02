"use client";

import { useState } from "react";
import { remember } from "./remember";
import type { Theme } from "./theme";

export function ThemeSwitch({ current, label, names }: { current: Theme; label: string; names: Record<Theme, string> }) {
  const [theme, setTheme] = useState(current);
  return (
    <div className="theme">
      <select
        aria-label={label}
        value={theme}
        onChange={(event) => {
          const chosen = event.target.value as Theme;
          setTheme(chosen);
          document.documentElement.dataset.theme = chosen; // At once, without asking the server for the page again.
          remember("theme", chosen);
        }}
      >
        {Object.entries(names).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
    </div>
  );
}
