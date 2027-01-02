"use client";

import type { Locale } from "@lgbg/content";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { CodeLines, highlight } from "../../highlight";
import { useLogin } from "../../login";
import { MESSAGES } from "../../messages";

/** Only what the Learner has opened. The server leaves out the text of everything else. */
export type HelpContent = {
  /** The language of the Lesson. */
  locale: Locale;
  hints: string[];
  hintCount: number;
  solution: { note: string | null; parts: { file: string; region: string; code: string }[] } | null;
  runsUntilSolution: number;
  passed: boolean;
};

export function Help({ locale, challengeId, help }: { locale: Locale; challengeId: string; help: HelpContent }) {
  const t = MESSAGES[locale];
  const login = useLogin();
  const router = useRouter();
  const warning = useRef<HTMLDialogElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();
  const nextHint = help.hints.length + 1;

  // What was just opened may lie below the edge of its column.
  const opened = useRef<HTMLDivElement>(null);
  const openedCount = help.hints.length + (help.solution ? 1 : 0);
  const shownCount = useRef(openedCount);
  useEffect(() => {
    if (openedCount > shownCount.current) {
      const newest = help.solution ? ".solution h3" : ".hints li:last-child";
      opened.current!.querySelector(newest)?.scrollIntoView({ block: "nearest" });
    }
    shownCount.current = openedCount;
  }, [openedCount, help.solution]);

  const open = (what: number | "solution") =>
    startTransition(async () => {
      setProblem(null);
      const send = () =>
        fetch(`/api/challenges/${challengeId}/help`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ open: what }),
        }).then((response) => response.status, () => 0);
      if (login.name === null && !(await login.ask())) return;
      let status = await send();
      // The session ended since the page was loaded.
      if (status === 401 && (await login.ask())) status = await send();
      if (status !== 200 && status !== 401) setProblem(t.helpFailed);
      startTransition(() => router.refresh());
    });

  return (
    <section className="help" aria-label={t.help}>
      <h2>{t.help}</h2>
      <div ref={opened} aria-live="polite">
        {help.hints.length > 0 && (
          <ol className="hints" lang={help.locale}>
            {help.hints.map((hint) => <li key={hint}><WithCode text={hint} /></li>)}
          </ol>
        )}
        {help.solution && (
          <div className="solution">
            <h3>Solution</h3>
            {help.solution.note && <p lang={help.locale}><WithCode text={help.solution.note} /></p>}
            {help.solution.parts.map(({ file, region, code }) => (
              <figure key={region}>
                <figcaption>{t.solutionPart(file, region)}</figcaption>
                <pre><code><CodeLines lines={highlight(code.trimEnd())} /></code></pre>
              </figure>
            ))}
          </div>
        )}
      </div>
      <div className="actions">
        {nextHint <= help.hintCount && (
          <button type="button" className="quiet" disabled={busy} onClick={() => open(nextHint)}>{t.openHint(nextHint, help.hintCount)}</button>
        )}
        {!help.solution && help.runsUntilSolution === 0 && (
          <button type="button" className="quiet" disabled={busy} onClick={() => (help.passed ? open("solution") : warning.current!.showModal())}>
            {t.openSolution}
          </button>
        )}
      </div>
      {!help.solution && help.runsUntilSolution > 0 && <p className="later">{t.solutionLater(help.runsUntilSolution)}</p>}
      <p role="alert">{problem}</p>
      <dialog ref={warning} aria-label={t.openSolution}>
        <p>{t.solutionWarning}</p>
        <form method="dialog" className="actions">
          <button onClick={() => open("solution")}>{t.openSolution}</button>
          <button className="quiet" autoFocus>{t.keepTrying}</button>
        </form>
      </dialog>
    </section>
  );
}

/** Text with `code` in it, as in the content files. */
const WithCode = ({ text }: { text: string }) =>
  text.split("`").map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part));
