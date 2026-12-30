import type { Wait } from "@/lib/use-wait";

const duration = (seconds: number) => `${seconds} ${seconds === 1 ? "second" : "seconds"}`;

/**
 * Why a form has to wait, with the seconds counting down, then that it can be sent again (useWait).
 * A screen reader hears the message twice only: when the wait starts and when it is over. The
 * countdown is hidden from it, or it would speak every second.
 */
export function WaitNotice({ wait }: { wait: Wait }) {
  const { reason, next = "Try again", done = "You can try again now.", seconds, left } = wait;
  const waiting = left > 0;
  return (
    <div
      className={`rounded-xl px-4 py-3 text-sm font-semibold ring-1 ${
        waiting ? "bg-alert/8 text-alert ring-alert/25" : "bg-navy-50 text-ink ring-line"
      }`}
    >
      <p role="alert" className={waiting ? "sr-only" : undefined}>
        {waiting ? `${reason} ${next} in ${duration(seconds)}.` : done}
      </p>
      {waiting && (
        <p aria-hidden="true" className="tabular-nums">
          {reason} {next} in {duration(left)}.
        </p>
      )}
    </div>
  );
}
