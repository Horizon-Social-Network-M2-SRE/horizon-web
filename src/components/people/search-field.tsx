import { SearchIcon } from "@/components/brand/icons";

/** The people search box: one labelled field, submitted with Enter or the button. */
export function SearchField({
  value,
  onChange,
  onSubmit,
  busy = false,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  busy?: boolean;
}) {
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="flex items-center gap-1 rounded-xl bg-navy-50 p-1 ring-1 ring-line has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-navy"
    >
      <label className="relative min-w-0 flex-1">
        <span className="sr-only">Search people by name</span>
        <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-5 -translate-y-1/2 text-ink-muted" />
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search by name"
          autoComplete="off"
          maxLength={50}
          className="min-h-11 w-full bg-transparent pl-10 pr-1 text-ink outline-none placeholder:text-ink-muted"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="press min-h-11 shrink-0 rounded-lg px-3 text-sm font-bold text-navy hover:bg-navy-100 disabled:opacity-60"
      >
        {busy ? "Searching…" : "Search"}
      </button>
    </form>
  );
}
