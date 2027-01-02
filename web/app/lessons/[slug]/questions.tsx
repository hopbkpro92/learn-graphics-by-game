"use client";

import type { Locale, Question } from "@lgbg/content";
import { useId, useState } from "react";
import { MESSAGES } from "../../messages";

/** Questions are for self-checking: nothing is stored, and any choice can be tried. */
export function Questions({ locale, questions }: { locale: Locale; questions: Question[] }) {
  return questions.map((question, index) => <OneQuestion key={index} locale={locale} question={question} />);
}

function OneQuestion({ locale, question }: { locale: Locale; question: Question }) {
  const t = MESSAGES[locale];
  const textId = useId();
  const [chosen, setChosen] = useState<number | null>(null);
  const answer = chosen === null ? null : question.choices[chosen];
  return (
    <div role="group" aria-labelledby={textId} className="question">
      <p id={textId}><WithCode text={question.text} /></p>
      {question.choices.map((choice, index) => (
        <button
          key={index}
          type="button"
          aria-pressed={chosen === index}
          className={chosen === index ? (choice.correct ? "passed" : "not-passed") : undefined}
          onClick={() => setChosen(index)}
        >
          <WithCode text={choice.text} />
        </button>
      ))}
      <p role="status">
        {answer && (
          <>
            <strong>{answer.correct ? t.correct : t.incorrect}</strong> <WithCode text={answer.explanation} />
          </>
        )}
      </p>
    </div>
  );
}

/** Text between backticks is code, as in the Lesson itself. */
function WithCode({ text }: { text: string }) {
  return text.split("`").map((part, index) => (index % 2 ? <code key={index}>{part}</code> : part));
}
