import { loadChallenge, loadLesson } from "@lgbg/content";
import { evaluate } from "@mdx-js/mdx";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import * as jsxRuntime from "react/jsx-runtime";
import { ChallengePanel } from "./challenge-panel";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lesson = await loadLesson((await params).slug, "vi");
  return { title: lesson ? `${lesson.title} | Learn Graphics by Game` : "Không tìm thấy Lesson" };
}

export default async function LessonPage({ params }: Props) {
  const { slug } = await params;
  const [lesson, challenge] = await Promise.all([loadLesson(slug, "vi"), loadChallenge(slug)]);
  if (!lesson || !challenge) notFound();
  const { default: Body } = await evaluate(lesson.body, jsxRuntime);
  return (
    <main>
      <article>
        <p className="lesson-number">Lesson {lesson.number}</p>
        <h1>{lesson.title}</h1>
        <Body />
      </article>
      <ChallengePanel
        challengeId={challenge.id}
        files={challenge.files}
        sampleImage={challenge.image && { src: `/api/challenges/${challenge.id}/sample`, width: challenge.image.width, height: challenge.image.height }}
        checkTitles={Object.fromEntries(challenge.checks.map((check) => [check.id, check.title.vi]))}
      />
    </main>
  );
}
