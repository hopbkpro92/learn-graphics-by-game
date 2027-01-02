import { listMilestones } from "@lgbg/content";
import { currentProgress } from "./current-progress";
import { firstOpen, LessonPath } from "./lesson-path";
import { currentLocale } from "./locale";
import { MESSAGES } from "./messages";

export const dynamic = "force-dynamic";

export default async function Home() {
  const locale = await currentLocale();
  const [milestones, progress] = await Promise.all([listMilestones(locale), currentProgress()]);
  const next = progress && firstOpen(milestones.flatMap(({ lessons }) => lessons), progress);
  let before = 0; // Lessons are numbered through all Milestones.
  return (
    <main className="home">
      <h1>{MESSAGES[locale].home}</h1>
      {milestones.map((milestone) => {
        const first = before + 1;
        before += milestone.lessons.length;
        return (
          <section key={milestone.id} aria-labelledby={`milestone-${milestone.id}`}>
            <h2 id={`milestone-${milestone.id}`}>{milestone.name}: {milestone.title}</h2>
            <p>{milestone.intro}</p>
            <LessonPath locale={locale} milestone={milestone} first={first} progress={progress} next={next} />
          </section>
        );
      })}
    </main>
  );
}
