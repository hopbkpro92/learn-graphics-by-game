// The Lessons as a path. Every Lesson is a vertex, and consecutive vertices form a triangle strip, the way a GPU
// draws one: a new vertex closes a new triangle. Each Milestone is one strip, ending at what the Learner will have drawn.
import type { LessonSummary, Locale, Milestone } from "@lgbg/content";
import Link from "next/link";
import type { Progress } from "../server/progress.ts";
import { MESSAGES } from "./messages";

type ProgressBySlug = Map<string, Progress>;
const passedIn = (progress: ProgressBySlug | null, { slug }: LessonSummary) => progress?.get(slug)?.status.startsWith("passed") ?? false;

/** Where the Learner continues. */
export const firstOpen = (lessons: LessonSummary[], progress: ProgressBySlug) =>
  lessons.find((lesson) => !passedIn(progress, lesson)) ?? null;

type PathProps = {
  locale: Locale;
  milestone: Milestone;
  /** The number of its first Lesson. */
  first: number;
  /** null when nobody is logged in. */
  progress: ProgressBySlug | null;
  /** May be in another Milestone. */
  next: LessonSummary | null;
};

export function LessonPath({ locale, milestone, first, progress, next }: PathProps) {
  const { lessons } = milestone;
  const t = MESSAGES[locale];
  const last = lessons.length; // The goal comes after the last Lesson.
  const statusOf = ({ slug }: LessonSummary) => progress?.get(slug)?.status;
  const isPassed = (lesson: LessonSummary) => passedIn(progress, lesson);
  const isNext = (lesson: LessonSummary) => lesson.slug === next?.slug;
  const noteOn = (lesson: LessonSummary) => {
    const status = statusOf(lesson);
    return status ? t.progress[status] : isNext(lesson) ? t.next : null;
  };
  return (
    <ol className="path">
      {lessons.map((lesson, index) => (
        <li key={lesson.slug} className={`${sideOf(index)}${!progress || isPassed(lesson) ? "" : " open"}${isNext(lesson) ? " next" : ""}`} style={{ "--hue": hueAt(index, last) } as React.CSSProperties}>
          <Strip index={index} last={last} />
          <Link href={`/lessons/${lesson.slug}`}>
            <span className="vertex">
              {first + index}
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
        {GOALS[milestone.picture]}
        <span className="label">{milestone.goal}</span>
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
    <svg className="goal-picture first-triangle" viewBox="0 0 100 100" aria-hidden="true">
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

/** The same face three times, each turned into place by its own matrix. 100 wide and high. */
function Crate() {
  const faces: [string, string, string][] = [
    ["top", "matrix(0.46 0.23 -0.46 0.23 50 4)", "#e0a867"],
    ["left", "matrix(0.46 0.23 0 0.46 4 27)", "#b97f45"],
    ["right", "matrix(0.46 -0.23 0 0.46 50 50)", "#8f5d30"],
  ];
  return faces.map(([name, transform, wood]) => (
    <g key={name} transform={transform} fill={wood} stroke="#4f3017" strokeWidth="3">
      <rect width="100" height="100" />
      <path d="M16 16 84 84M84 16 16 84" strokeWidth="11" />
      <path d="M16 16 84 84M84 16 16 84" stroke={wood} strokeWidth="6" />
      <path d="M0 0H100V100H0ZM16 16V84H84V16Z" fillRule="evenodd" />
    </g>
  ));
}

/** Two crates and a steel drum under a lamp, with their shadows. */
function Warehouse() {
  return (
    <svg className="goal-picture" viewBox="0 0 100 100" aria-hidden="true">
      <path d="M50 46 98 70 50 94 2 70Z" fill="#8d8a84" />
      <path d="M50 0V46L2 70V24Z" fill="#4d5058" />
      <path d="M50 0V46L98 70V24Z" fill="#62656d" />
      <path d="M50 12 92 67 50 88 8 67Z" fill="#ffe9b0" opacity="0.3" />
      <path d="M22 70 40 79 23 84 8 75ZM66 74 80 81 72 86 57 80Z" opacity="0.45" />
      <g transform="translate(20 42) scale(0.36)"><Crate /></g>
      <g transform="translate(36 26) scale(0.3)"><Crate /></g>
      <path d="M59 53v22a9 4.5 0 0 0 18 0V53Z" fill="#265c8c" />
      <path d="M59 61v5a9 4.5 0 0 0 18 0V61a9 4.5 0 0 1-18 0Z" fill="#d6a834" />
      <ellipse cx="68" cy="53" rx="9" ry="4.5" fill="#4b86b8" />
      <path d="M50 0V7" stroke="#22242a" strokeWidth="1.5" />
      <path d="M43 13 47 7H53L57 13Z" fill="#22242a" />
      <ellipse cx="50" cy="13" rx="6" ry="2" fill="#fff3cf" />
    </svg>
  );
}

/** The same corner at night. A drum without a lid burns and smokes, and its fire lights the crates. */
function Fire() {
  return (
    <svg className="goal-picture" viewBox="0 0 100 100" aria-hidden="true">
      <path d="M50 46 98 70 50 94 2 70Z" fill="#4a3c35" />
      <path d="M50 0V46L2 70V24Z" fill="#2b2a33" />
      <path d="M50 0V46L98 70V24Z" fill="#37343b" />
      <path d="M50 52 86 70 50 88 14 70Z" fill="#ff9a3c" opacity="0.35" />
      <g transform="translate(13 42) scale(0.34)"><Crate /></g>
      <g transform="translate(57 42) scale(0.3)"><Crate /></g>
      <g fill="#8b8790">
        <circle cx="55" cy="9" r="8" opacity="0.35" /><circle cx="47" cy="17" r="7" opacity="0.45" /><circle cx="53" cy="26" r="6" opacity="0.55" />
      </g>
      <path d="M41 62v19a9 4.5 0 0 0 18 0V62Z" fill="#265c8c" />
      <path d="M41 69v5a9 4.5 0 0 0 18 0v-5a9 4.5 0 0 1-18 0Z" fill="#d6a834" />
      <ellipse cx="50" cy="62" rx="9" ry="4.5" fill="#ffd27a" />
      <path d="M42 62C38 50 46 47 45 36c6 4 6 8 6 12 2-2 3-4 3-7 5 7 6 14 4 21a9 4.5 0 0 1-16 0Z" fill="#f26a1b" />
      <path d="M45 62c-2-7 3-9 4-16 4 5 7 10 5 16a6 3 0 0 1-9 0Z" fill="#ffd75e" />
    </svg>
  );
}

const GOALS = {
  triangle: <FirstTriangle />,
  cube: <svg className="goal-picture" viewBox="0 0 100 100" aria-hidden="true"><Crate /></svg>,
  warehouse: <Warehouse />,
  fire: <Fire />,
};
