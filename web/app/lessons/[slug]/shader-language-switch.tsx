"use client";

import type { ShaderLanguage } from "@lgbg/content";
import { useRouter } from "next/navigation";
import { remember } from "../../remember";

const NAMES: [ShaderLanguage, string][] = [["slang", "Slang"], ["glsl", "GLSL"]];

/** Changes the code in the text, the Starter Code, the Hints and the Solution, in every Lesson. */
export function ShaderLanguageSwitch({ current, label, disabled = false }: { current: ShaderLanguage; label: string; disabled?: boolean }) {
  const router = useRouter();
  return (
    <div role="group" aria-label={label} className="shader-language">
      <span aria-hidden="true">{label}</span>
      {NAMES.map(([language, name]) => (
        <button
          key={language}
          type="button"
          aria-pressed={language === current}
          disabled={disabled}
          onClick={() => {
            remember("shader-language", language);
            router.refresh(); // Keeps the code the Learner is writing.
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
