import { useEffect, useState } from "react";

/** The Learner's regions of one Challenge, kept in this browser so a reload loses nothing. */
export function useSavedCode(challengeId: string, starter: Record<string, string>) {
  const key = `code:${challengeId}`;
  const [regions, setRegions] = useState(starter);

  // After the first render, because the server cannot know what this browser has saved.
  useEffect(() => {
    try {
      const saved: Record<string, string> = JSON.parse(localStorage.getItem(key) ?? "{}");
      // The Challenge may have changed since: a region it no longer has is ignored.
      const known = Object.entries(saved).filter(([id, code]) => id in starter && typeof code === "string");
      if (known.length > 0) setRegions({ ...starter, ...Object.fromEntries(known) });
    } catch {
      // Storage is blocked or damaged. The Learner can still work, just without saving.
    }
  }, [key]);

  function change(next: Record<string, string>) {
    setRegions(next);
    // Only what the Learner changed, so that corrections to the Starter Code still reach everyone else.
    const changed = Object.entries(next).filter(([id, code]) => code !== starter[id]);
    try {
      if (changed.length > 0) localStorage.setItem(key, JSON.stringify(Object.fromEntries(changed)));
      else localStorage.removeItem(key);
    } catch {
      // As above.
    }
  }

  return {
    regions,
    isChanged: Object.entries(regions).some(([id, code]) => code !== starter[id]),
    edit: (id: string, code: string) => change({ ...regions, [id]: code }),
    reset: () => change(starter),
  };
}
