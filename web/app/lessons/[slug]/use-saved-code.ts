import { useEffect, useState } from "react";

/** The Learner's regions of one Challenge, kept in this browser so a reload loses nothing.
 * `starter` has those of the chosen shader language. What was written in the other one is kept too. */
export function useSavedCode(challengeId: string, starter: Record<string, string>) {
  const key = `code:${challengeId}`;
  // Only what the Learner changed, so that corrections to the Starter Code still reach everyone else.
  const [changed, setChanged] = useState<Record<string, string>>({});
  const [isReady, setIsReady] = useState(false);

  // After the first render, because the server cannot know what this browser has saved.
  useEffect(() => {
    try {
      const saved = Object.entries(JSON.parse(localStorage.getItem(key) ?? "{}"));
      setChanged(Object.fromEntries(saved.filter((entry): entry is [string, string] => typeof entry[1] === "string")));
    } catch {
      // Storage is blocked or damaged. The Learner can still work, just without saving.
    }
    setIsReady(true);
  }, [key]);

  function change(next: Record<string, string>) {
    setChanged(next);
    try {
      if (Object.keys(next).length > 0) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    } catch {
      // As above.
    }
  }

  const without = (ids: string[]) => Object.fromEntries(Object.entries(changed).filter(([id]) => !ids.includes(id)));
  return {
    /** False until the page can keep what is typed: React overwrites anything typed before it starts. */
    isReady,
    // The Challenge may have changed since: a region it no longer has is ignored.
    regions: Object.fromEntries(Object.entries(starter).map(([id, code]) => [id, changed[id] ?? code])),
    isChanged: Object.keys(starter).some((id) => id in changed),
    edit: (id: string, code: string) => change(code === starter[id] ? without([id]) : { ...changed, [id]: code }),
    reset: () => change(without(Object.keys(starter))),
  };
}
