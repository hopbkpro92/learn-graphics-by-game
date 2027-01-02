"use client";

import type { Locale } from "@lgbg/content";
import { useRouter } from "next/navigation";

const NAMES: [Locale, string][] = [["en", "English"], ["vi", "Tiếng Việt"]];
const ONE_YEAR = 365 * 24 * 60 * 60;

export function LanguageSwitch({ current, label }: { current: Locale; label: string }) {
  const router = useRouter();
  return (
    <div role="group" aria-label={label} className="languages">
      {NAMES.map(([locale, name]) => (
        <button
          key={locale}
          type="button"
          lang={locale}
          aria-pressed={locale === current}
          onClick={() => {
            document.cookie = `locale=${locale}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
            router.refresh(); // Keeps the code the Learner is writing.
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
