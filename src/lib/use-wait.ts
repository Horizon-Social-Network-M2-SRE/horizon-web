"use client";

import { useEffect, useState } from "react";

/** What to say during a wait: why, then `next` ("Try again") with the time left, then `done`. */
export type WaitText = { reason: string; next?: string; done?: string };

export type Wait = WaitText & { seconds: number; left: number };

/**
 * A wait that ends by itself, for a form the API answered 429 to. `wait` is null until `start`, and
 * keeps `left: 0` once it is over, until `clear`. Show it with WaitNotice, and disable the submit
 * button while `waiting`.
 */
export function useWait() {
  const [started, setStarted] = useState<(WaitText & { seconds: number; until: number }) | null>(null);
  const [left, setLeft] = useState(0);

  // In an effect, so nothing keeps ticking (or starts) after the form is gone.
  useEffect(() => {
    if (!started) return;
    const timer = setInterval(() => {
      // From the clock, not by counting ticks: a tab in the background gets fewer of them.
      const rest = Math.max(0, Math.ceil((started.until - Date.now()) / 1000));
      setLeft(rest);
      if (rest === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [started]);

  return {
    wait: started && ({ ...started, left } satisfies Wait),
    waiting: started !== null && left > 0,
    start(seconds: number, text: WaitText) {
      setStarted({ ...text, seconds, until: Date.now() + seconds * 1000 });
      setLeft(seconds);
    },
    clear: () => setStarted(null),
  };
}
