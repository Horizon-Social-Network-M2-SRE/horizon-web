"use client";

import { useMemo, useState } from "react";
import { Avatar } from "@/components/brand/brand";
import { CheckIcon, PlusIcon, SearchIcon } from "@/components/brand/icons";
import { ROLE_LABEL } from "@/components/brand/roles";
import { PEOPLE } from "./examples";

/** Example people search: filter by name, major, speciality, office or school, and connect. */
export function PeopleSearch() {
  const [query, setQuery] = useState("");
  const [connected, setConnected] = useState<Set<string>>(() => new Set(["Karim Ben Amor"]));

  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return PEOPLE.filter((person) => {
      const haystack = `${person.name} ${person.field} ${person.school} ${ROLE_LABEL[person.type]}`.toLowerCase();
      return words.every((word) => haystack.includes(word));
    }).slice(0, 5);
  }, [query]);

  const toggle = (name: string) =>
    setConnected((current) => {
      const next = new Set(current);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  return (
    <section aria-labelledby="people-title" className="rounded-2xl bg-white p-5 shadow-[0_24px_60px_-28px_rgba(10,49,116,0.35)] ring-1 ring-line sm:p-6">
      <h2 id="people-title" className="font-bold text-ink">
        Find people
      </h2>
      <label className="mt-4 flex items-center gap-2.5 rounded-xl bg-navy-50 px-3.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-navy">
        <SearchIcon className="h-5 w-5 shrink-0 text-ink-muted" />
        <span className="sr-only">Search people</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Name, major, speciality, office"
          className="min-h-12 w-full bg-transparent text-[15px] text-ink placeholder:text-ink-muted/70 focus:outline-none"
        />
      </label>

      <ul className="mt-3 divide-y divide-line" aria-live="polite">
        {results.map((person) => {
          const isConnected = connected.has(person.name);
          return (
            <li key={person.name} className="flex items-center gap-3 py-3">
              <Avatar name={person.name} className="h-10 w-10" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{person.name}</p>
                <p className="truncate text-sm text-ink-muted">
                  {ROLE_LABEL[person.type]}, {person.field}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={isConnected}
                onClick={() => toggle(person.name)}
                className={`press inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold ring-1 ${
                  isConnected ? "bg-navy text-white ring-navy" : "bg-white text-navy ring-navy-300 hover:bg-navy-50"
                }`}
              >
                {isConnected ? <CheckIcon className="h-4 w-4 text-gold" /> : <PlusIcon className="h-4 w-4" />}
                {isConnected ? "Connected" : "Connect"}
                <span className="sr-only"> with {person.name}</span>
              </button>
            </li>
          );
        })}
        {results.length === 0 && (
          <li className="py-6 text-sm text-ink-muted">No one matches &ldquo;{query}&rdquo; in the examples. Try a major, like Cybersecurity.</li>
        )}
      </ul>
      <p className="mt-2 text-xs text-ink-muted">Example people: illustrative profiles.</p>
    </section>
  );
}
