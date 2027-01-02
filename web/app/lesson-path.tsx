// The Lessons as a path. Every Lesson is a vertex, and consecutive vertices form a triangle strip, the way a GPU
// draws one: a new vertex closes a new triangle. The path ends at the triangle the Learner will have drawn.
import type { LessonSummary, Locale } from "@lgbg/content";
import Link from "next/link";
import type { Progress } from "../server/progress.ts";
import { MESSAGES } from "./messages";

/** `progress` is by slug, and null when nobody is logged in. */
type PathProps = { locale: Locale; lessons: LessonSummary[]; progress: Map<string, Progress> | null };

export function LessonPath({ locale, lessons, progress }: PathProps) {
  const t = MESSAGES[locale];
  const last = lessons.length; // The goal comes after the last Lesson.
  const statusOf = ({ slug }: LessonSummary) => progress?.get(slug)?.status;
  const isPassed = (lesson: LessonSummary) => statusOf(lesson)?.startsWith("passed") ?? false;
  const next = progress && lessons.find((lesson) => !isPassed(lesson));
  const noteOn = (lesson: LessonSummary) => {
    const status = statusOf(lesson);
    return status ? t.progress[status] : lesson === next ? t.next : null;
  };
  return (
    <ol className="path">
      {lessons.map((lesson, index) => (
        <li key={lesson.slug} className={`${sideOf(index)}${!progress || isPassed(lesson) ? "" : " open"}${lesson === next ? " next" : ""}`} style={{ "--hue": hueAt(index, last) } as React.CSSProperties}>
          <Strip index={index} last={last} />
          <Link href={`/lessons/${lesson.slug}`}>
            <span className="vertex">
              {index + 1}
              {isPassed(lesson) && <PassedMark withSolution={statusOf(lesson) === "passed_with_solution"} />}
            </span>
            <span className="label">
              <span lang={lesson.locale}>{lesson.title}</span>
              {noteOn(lesson) && <small>{noteOn(lesson)}</small>}
              {lesson.locale !== locale && <small>{t.vietnameseOnly}</small>}
            </span>
          </Link>
        </li>
      ))}
      <li className={`goal ${sideOf(last)}`}>
        <FirstTriangle />
        <span className="label">{t.goal}</span>
      </li>
    </ol>
  );
}

const sideOf = (index: number) => (index % 2 ? "right" : "left");

/** From the red vertex of the first triangle, past the green one, to the blue one. */
const hueAt = (index: number, last: number) => Math.round(27 + (index / Math.max(last - 1, 1)) * 235);

/** A filled check for the Learner's own Solution, an outlined one after opening ours. The note says it in words. */
function PassedMark({ withSolution }: { withSolution: boolean }) {
  return (
    <svg className={`passed-mark${withSolution ? " with-solution" : ""}`} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" />
      <path d="M7 12.5l3.5 3.5L17 9" />
    </svg>
  );
}

/** What this vertex adds: the edge to the next one, and the triangle it forms with the next two. */
function Strip({ index, last }: { index: number; last: number }) {
  const [here, there] = index % 2 ? [100, 0] : [0, 100];
  return (
    <svg className="strip" viewBox="0 0 100 200" preserveAspectRatio="none" aria-hidden="true">
      {index + 2 <= last && <polygon points={`${here},0 ${there},100 ${here},200`} />}
      <line x1={here} y1="0" x2={there} y2="100" />
    </svg>
  );
}

/** Each corner's color fades out towards the opposite edge, and the three add up: what a rasterizer does. */
function FirstTriangle() {
  const corners: [string, string, number, number, number, number][] = [
    ["red", "#f00", 50, 6, 50, 94],
    ["green", "#0f0", 96, 94, 27, 50],
    ["blue", "#00f", 4, 94, 73, 50],
  ];
  return (
    <svg className="first-triangle" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        {corners.map(([id, color, x1, y1, x2, y2]) => (
          <linearGradient key={id} id={`corner-${id}`} gradientUnits="userSpaceOnUse" {...{ x1, y1, x2, y2 }}>
            <stop offset="0" stopColor={color} />
            <stop offset="1" stopColor="#000" />
          </linearGradient>
        ))}
      </defs>
      {corners.map(([id]) => <polygon key={id} points="50,6 96,94 4,94" fill={`url(#corner-${id})`} />)}
    </svg>
  );
}
