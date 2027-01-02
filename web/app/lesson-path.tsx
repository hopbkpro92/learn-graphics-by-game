// The Lessons as a path. Every Lesson is a vertex, and consecutive vertices form a triangle strip, the way a GPU
// draws one: a new vertex closes a new triangle. The path ends at the triangle the Learner will have drawn.
import type { LessonSummary, Locale } from "@lgbg/content";
import Link from "next/link";
import { MESSAGES } from "./messages";

type PathProps = { locale: Locale; lessons: LessonSummary[] };

export function LessonPath({ locale, lessons }: PathProps) {
  const t = MESSAGES[locale];
  const last = lessons.length; // The goal comes after the last Lesson.
  return (
    <ol className="path">
      {lessons.map((lesson, index) => (
        <li key={lesson.slug} className={sideOf(index)} style={{ "--hue": hueAt(index, last) } as React.CSSProperties}>
          <Strip index={index} last={last} />
          <Link href={`/lessons/${lesson.slug}`}>
            <span className="vertex">{index + 1}</span>
            <span className="label">
              <span lang={lesson.locale}>{lesson.title}</span>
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
