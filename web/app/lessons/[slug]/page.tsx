import { listMilestones, loadChallenge, loadLesson, loadSolution, localize, type Challenge, type Locale } from "@lgbg/content";
import { evaluate } from "@mdx-js/mdx";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import * as jsxRuntime from "react/jsx-runtime";
import remarkGfm from "remark-gfm";
import { DOWNLOAD_LESSON, mayDownload } from "../../../server/learner-renderer.ts";
import { runsUntilSolution, type Progress } from "../../../server/progress.ts";
import { CodeLines, highlight } from "../../highlight";
import { currentProgress } from "../../current-progress";
import { currentLocale } from "../../locale";
import { MESSAGES } from "../../messages";
import { SIMULATIONS } from "../../simulations";
import { currentShaderLanguage } from "../../shader-language";
import { BeforeAfter } from "./before-after";
import { ChallengePanel } from "./challenge-panel";
import { Help, type HelpContent } from "./help";
import { OpenGLComparison } from "./opengl-comparison";
import { Questions } from "./questions";
import { ShaderLanguageSwitch } from "./shader-language-switch";

export const dynamic = "force-dynamic";

/** A block of C++, Slang or GLSL is colored like the editor. Code inside a sentence has no language. */
function LessonCode({ className, children }: { className?: string; children?: unknown }) {
  const text = String(children);
  return <code>{className ? <CodeLines lines={highlight(text.trimEnd())} /> : text}</code>;
}

/** Whatever this returns reaches the browser, so nothing that is still closed may be in it. */
async function openedHelp(challenge: Challenge, locale: Locale, progress: Progress | undefined): Promise<HelpContent> {
  const textOf = (text: Challenge["hints"][number]) => localize(text, locale, challenge.id);
  return {
    locale,
    hints: challenge.hints.slice(0, progress?.hintsOpened ?? 0).map(textOf),
    hintCount: challenge.hints.length,
    solution: progress?.solutionOpened
      ? { note: challenge.solutionNote && textOf(challenge.solutionNote), parts: await loadSolution(challenge) }
      : null,
    runsUntilSolution: runsUntilSolution(progress),
    passed: progress?.status.startsWith("passed") ?? false,
  };
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const locale = await currentLocale();
  const lesson = await loadLesson((await params).slug, locale);
  return { title: lesson ? `${lesson.title} | Learn Graphics by Game` : MESSAGES[locale].notFound };
}

export default async function LessonPage({ params }: Props) {
  const { slug } = await params;
  const locale = await currentLocale();
  const shaderLanguage = await currentShaderLanguage();
  const t = MESSAGES[locale];
  const [lesson, challenge, milestones, progress] = await Promise.all([
    loadLesson(slug, locale), loadChallenge(slug, shaderLanguage), listMilestones(locale), currentProgress(),
  ]);
  const own = progress?.get(slug);
  if (!lesson || !challenge) notFound();
  const [Body, Task] = await Promise.all(
    [lesson.body, lesson.task].map(async (text) => (await evaluate(text, { ...jsxRuntime, remarkPlugins: [remarkGfm] })).default),
  );
  const sample = challenge.image && { src: `/api/challenges/${challenge.id}/sample`, width: challenge.image.width, height: challenge.image.height, frames: challenge.image.frames };
  const components = {
    OpenGLComparison,
    BeforeAfter: () => <BeforeAfter t={t} sample={sample!.src} />,
    code: LessonCode,
    // What a Lesson says only about one of the languages.
    Slang: ({ children }: { children: ReactNode }) => (shaderLanguage === "slang" ? children : null),
    Glsl: ({ children }: { children: ReactNode }) => (shaderLanguage === "glsl" ? children : null),
    ShaderLanguage: () => <ShaderLanguageSwitch current={shaderLanguage} label={t.shaderLanguage} />,
    Questions: () => <Questions locale={locale} questions={lesson.questions} />,
    ...Object.fromEntries(Object.entries(SIMULATIONS).map(([name, Simulation]) => [name, () => <Simulation locale={locale} />])),
  };
  const lessons = milestones.flatMap((milestone) => milestone.lessons);
  const milestone = milestones.find(({ id }) => id === lesson.milestone)!;
  const inMilestone = milestone.lessons.findIndex((other) => other.slug === slug);
  const position = lessons.findIndex((other) => other.slug === slug);
  const previous = lessons[position - 1];
  const next = lessons[position + 1];
  return (
    <main>
      {lesson.locale !== locale && <p className="note">{t.notTranslated}</p>}
      <article id="lesson" lang={lesson.locale}>
        <h1>{lesson.title}</h1>
        <p className="lesson-number" lang={locale}>{t.position(position + 1, inMilestone + 1, milestone.lessons.length, milestone.name)}{own && `. ${t.progress[own.status]}.`}</p>
        <Body components={components} />
      </article>
      <div className="workbench" id="challenge">
        <div className="brief">
          {lesson.task && (
            <div className="task">
              <div lang={lesson.locale}><Task components={components} /></div>
              <p><a href="#lesson">{t.backToText}</a></p>
            </div>
          )}
          <Help key={`help-${slug}`} locale={locale} challengeId={challenge.id} help={await openedHelp(challenge, lesson.locale, own)} />
        </div>
        <ChallengePanel
          key={slug}
          locale={locale}
          challengeId={challenge.id}
          files={challenge.files}
          shaderLanguage={shaderLanguage}
          canChooseShaderLanguage={challenge.shaderLanguages.length > 1}
          sampleImage={sample}
          passedNote={challenge.passedNote && localize(challenge.passedNote, lesson.locale, slug)}
          checkTitles={Object.fromEntries(challenge.checks.map((check) => [check.id, localize(check.title, lesson.locale, slug)]))}
        />
      </div>
      {slug === DOWNLOAD_LESSON && (
        <section className="download" aria-labelledby="download">
          <h2 id="download">{t.download.title}</h2>
          <p>{t.download.what}</p>
          {mayDownload(progress)
            ? <><p>{t.download.needs}</p><a className="button" href="/api/learner-renderer" download>{t.download.link}</a></>
            : <p>{t.download.closed}</p>}
        </section>
      )}
      <nav className="lesson-nav" aria-label="Lesson">
        {previous && <Link href={`/lessons/${previous.slug}`}>{t.previousLesson}<span lang={previous.locale}>{previous.title}</span></Link>}
        <Link href="/">{t.lessonList}</Link>
        {next && <Link href={`/lessons/${next.slug}`}>{t.nextLesson}<span lang={next.locale}>{next.title}</span></Link>}
      </nav>
    </main>
  );
}
