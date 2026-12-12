import { CheckIcon } from "@/components/brand/icons";

export type ConnectState = "idle" | "sending" | "pending" | "connected" | "error";

const base = "press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold";

/**
 * The Connect button of a search result, in its situations: can connect, sending, request sent
 * (waiting for the other person), connected, and the request failed (try again).
 */
export function ConnectButton({
  state,
  name,
  onConnect,
}: {
  state: ConnectState;
  /** The person's name, so a screen reader hears who the button is about. */
  name: string;
  onConnect: () => void;
}) {
  if (state === "pending") {
    return (
      <span className={`${base} bg-navy-100 text-navy`} role="status">
        Request sent<span className="sr-only"> to {name}</span>
      </span>
    );
  }
  if (state === "connected") {
    return (
      <span className={`${base} bg-navy-100 text-navy`} role="status">
        <CheckIcon className="size-4" />
        Connected<span className="sr-only"> with {name}</span>
      </span>
    );
  }
  const failed = state === "error";
  return (
    <button
      type="button"
      onClick={onConnect}
      disabled={state === "sending"}
      aria-label={`${failed ? "Try again: connect with" : "Connect with"} ${name}`}
      className={`${base} ${failed ? "text-alert ring-1 ring-alert" : "bg-gold text-navy-950"} disabled:opacity-60`}
    >
      {state === "sending" ? "Sending…" : failed ? "Retry" : "Connect"}
    </button>
  );
}
