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
      className="flex gap-2"
    >
      <label className="relative flex-1">
        <span className="sr-only">Search people by name</span>
        <SearchIcon className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-ink-muted" />
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Search by name"
          autoComplete="off"
          maxLength={50}
          className="min-h-12 w-full rounded-full bg-white pl-11 pr-4 text-ink ring-1 ring-line placeholder:text-ink-muted"
        />
      </label>
      <button
        type="submit"
        disabled={busy}
        className="press min-h-12 rounded-full bg-gold px-5 font-bold text-navy-950 disabled:opacity-60"
      >
        {busy ? "Searching…" : "Search"}
      </button>
    </form>
  );
}
