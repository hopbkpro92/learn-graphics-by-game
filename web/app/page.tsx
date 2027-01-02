import { listLessons } from "@lgbg/content";
import { currentProgress } from "./current-progress";
import { LessonPath } from "./lesson-path";
import { currentLocale } from "./locale";
import { MESSAGES } from "./messages";

export const dynamic = "force-dynamic";

export default async function Home() {
  const locale = await currentLocale();
  const t = MESSAGES[locale];
  return (
    <main className="home">
      <h1>{t.milestone}</h1>
      <p>{t.milestoneIntro}</p>
      <LessonPath locale={locale} lessons={await listLessons(locale)} progress={await currentProgress()} />
    </main>
  );
}
