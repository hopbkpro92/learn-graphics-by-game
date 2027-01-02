"use client";

// What every Simulation shares: a title, the note that it is not a Run, and steps to go forward and back through.
import type { Locale } from "@lgbg/content";
import { useId, useState, type ReactNode } from "react";

const TEXT = {
  vi: { note: "Simulation này chạy ngay trong trình duyệt và không chạy code Vulkan.", steps: "Các bước", back: "Bước trước", forward: "Bước sau" },
  en: { note: "This Simulation runs in your browser and does not run any Vulkan code.", steps: "Steps", back: "Previous step", forward: "Next step" },
};

export type Step = { name: string; explanation: string };

type Props = { locale: Locale; title: string; steps: Step[]; children: (step: number) => ReactNode };

export function SteppedSimulation({ locale, title, steps, children }: Props) {
  const t = TEXT[locale];
  const titleId = useId();
  const [current, setCurrent] = useState(0);
  return (
    <section className="simulation" lang={locale} aria-labelledby={titleId}>
      <h3 id={titleId}>{title}</h3>
      <p className="not-a-run">{t.note}</p>
      <ol aria-label={t.steps}>
        {steps.map(({ name }, index) => (
          <li key={name}>
            <button type="button" aria-current={index === current ? "step" : undefined} onClick={() => setCurrent(index)}>
              {name}
            </button>
          </li>
        ))}
      </ol>
      <p className="explanation" aria-live="polite">{steps[current].explanation}</p>
      <div className="stage">{children(current)}</div>
      <div className="step-buttons">
        {/* Not `disabled`: that would drop the keyboard focus at either end. */}
        <button type="button" aria-disabled={current === 0} onClick={() => setCurrent(Math.max(current - 1, 0))}>{t.back}</button>
        <button type="button" aria-disabled={current === steps.length - 1} onClick={() => setCurrent(Math.min(current + 1, steps.length - 1))}>{t.forward}</button>
      </div>
    </section>
  );
}
