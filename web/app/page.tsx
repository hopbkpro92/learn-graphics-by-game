import { listLessonSlugs } from "@lgbg/content";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

// There is no Lesson list yet, so the site opens at the first Lesson.
export default async function Home() {
  const [first] = await listLessonSlugs();
  redirect(`/lessons/${first}`);
}
