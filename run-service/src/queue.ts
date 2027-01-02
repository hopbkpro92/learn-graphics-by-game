// Decides when a Run may start, so many Learners at once cannot overload the server and nobody can take all of it.

export type Limits = {
  /** Runs at the same time. */
  concurrent: number;
  /** Runs waiting for their turn. */
  waiting: number;
  perLearnerPerMinute: number;
};

export type Refusal =
  | { reason: "already_running" | "queue_full" }
  | { reason: "too_many_runs"; retryAfterSeconds: number };

type Entry = { start: () => void; moved: (place: number) => void };

export type Ticket = {
  /** Resolves when the Run may start. */
  turn: Promise<void>;
  /** The Learner gave up: they may Run again at once, even while the old containers are still being removed. */
  cancel: () => void;
  /** Everything the Run used is gone. Must be called exactly once, also after `cancel`. */
  finish: () => void;
};

const MINUTE_MS = 60_000;

export class RunQueue {
  readonly #limits: Limits;
  #running = 0;
  #waiting: Entry[] = [];
  #current = new Map<string, Entry>();
  #recent = new Map<string, number[]>();

  constructor(limits: Limits) {
    this.#limits = limits;
  }

  /** `moved` is told the place in the queue, 1 being next. It is not called for a Run that starts at once. */
  enter(learner: string, moved: (place: number) => void): Ticket | Refusal {
    const now = Date.now();
    for (const [id, times] of this.#recent) {
      const left = times.filter((time) => time > now - MINUTE_MS);
      if (left.length > 0) this.#recent.set(id, left);
      else this.#recent.delete(id);
    }
    const recent = this.#recent.get(learner) ?? [];
    if (this.#current.has(learner)) return { reason: "already_running" };
    if (recent.length >= this.#limits.perLearnerPerMinute) {
      return { reason: "too_many_runs", retryAfterSeconds: Math.ceil((recent[0] + MINUTE_MS - now) / 1000) };
    }
    const mustWait = this.#running >= this.#limits.concurrent;
    if (mustWait && this.#waiting.length >= this.#limits.waiting) return { reason: "queue_full" };

    const { promise: turn, resolve: start } = Promise.withResolvers<void>();
    const entry = { start, moved };
    this.#current.set(learner, entry);
    this.#recent.set(learner, [...recent, now]);
    if (mustWait) {
      this.#waiting.push(entry);
      moved(this.#waiting.length);
    } else {
      this.#running++;
      start();
    }

    const cancel = () => {
      if (this.#current.get(learner) === entry) this.#current.delete(learner);
    };
    return {
      turn,
      cancel,
      finish: () => {
        cancel();
        const place = this.#waiting.indexOf(entry);
        if (place >= 0) this.#waiting.splice(place, 1);
        else this.#running--;
        this.#advance();
      },
    };
  }

  #advance() {
    while (this.#running < this.#limits.concurrent && this.#waiting.length > 0) {
      this.#running++;
      this.#waiting.shift()!.start();
    }
    this.#waiting.forEach(({ moved }, index) => moved(index + 1));
  }
}
