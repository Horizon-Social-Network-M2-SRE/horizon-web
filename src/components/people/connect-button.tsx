import { CheckIcon, PlusIcon } from "@/components/brand/icons";

export type ConnectState = "idle" | "sending" | "pending" | "connected" | "error";

const base = "press inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold";

/**
 * The Connect button of a search result, in its situations: can connect, sending, request sent
 * (waiting for the other person), connected, and the request failed (try again).
 *
 * It is always the same button, so keyboard focus stays on it when it goes from "Connect" to
 * "Request sent": its name changes in place and a screen reader reads the new one. While it cannot
 * be pressed (sending, sent, connected) it uses `aria-disabled`, which keeps it focusable, instead
 * of `disabled`. The visible text is part of its accessible name, and the person's name is added
 * as screen-reader-only text.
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
  const failed = state === "error";
  const inactive = state === "sending" || state === "pending" || state === "connected";
  const look =
    state === "connected"
      ? "bg-navy text-white"
      : state === "pending"
        ? "bg-navy-100 text-navy"
        : failed
          ? "text-alert ring-1 ring-alert"
          : "bg-white text-navy ring-1 ring-navy-300 hover:bg-navy-50";

  return (
    <button
      type="button"
      onClick={inactive ? undefined : onConnect}
      aria-disabled={inactive}
      className={`${base} ${look} ${state === "sending" ? "opacity-60" : ""} aria-disabled:cursor-default`}
    >
      {state === "connected" ? <CheckIcon className="size-4 text-gold" /> : null}
      {state === "idle" ? <PlusIcon className="size-4" /> : null}
      <span>
        {state === "sending"
          ? "Sending…"
          : state === "pending"
            ? "Request sent"
            : state === "connected"
              ? "Connected"
              : failed
                ? "Retry"
                : "Connect"}
        {" "}
        <span className="sr-only">
          {state === "pending" ? "to" : failed ? "connecting with" : "with"} {name}
        </span>
      </span>
    </button>
  );
}
