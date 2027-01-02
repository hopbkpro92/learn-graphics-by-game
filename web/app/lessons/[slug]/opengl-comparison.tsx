import type { ReactNode } from "react";

/** What OpenGL used to do for the Learner. The Lesson writes the comparison itself between the tags. */
export function OpenGLComparison({ children }: { children: ReactNode }) {
  return (
    <aside className="opengl" aria-label="OpenGL Comparison">
      <h2>OpenGL Comparison</h2>
      {children}
    </aside>
  );
}
