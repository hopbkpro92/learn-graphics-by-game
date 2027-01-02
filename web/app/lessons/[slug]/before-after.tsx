// How a Lesson can open: what its Starter Code draws now, next to what the Learner will make of it.
import type { Messages } from "../../messages";

/** Only for Starter Code that draws nothing, which leaves the image black. */
export function BeforeAfter({ t, sample }: { t: Messages; sample: string }) {
  return (
    <div className="before-after">
      <figure>
        <div className="black" role="img" aria-label={t.imageNow} />
        <figcaption aria-hidden="true">{t.imageNow}</figcaption>
      </figure>
      <figure>
        <img src={sample} alt={t.imageWanted} />
        <figcaption aria-hidden="true">{t.imageWanted}</figcaption>
      </figure>
    </div>
  );
}
