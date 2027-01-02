"use client";

import type { Locale } from "@lgbg/content";
import { useRouter } from "next/navigation";
import { remember } from "./remember";

const NAMES: [Locale, string][] = [["en", "English"], ["vi", "Tiếng Việt"]];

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
            remember("locale", locale);
            router.refresh(); // Keeps the code the Learner is writing.
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
