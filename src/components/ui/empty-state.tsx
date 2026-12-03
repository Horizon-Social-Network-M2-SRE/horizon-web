import { Panel } from "./panel";

/** What a list shows when there is nothing to list yet: a title and one line saying what will appear. */
export function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Panel className="p-6 text-center sm:p-8">
      <p className="text-lg font-bold text-ink">{title}</p>
      <p className="mx-auto mt-2 max-w-[44ch] leading-relaxed text-ink-muted">{children}</p>
    </Panel>
  );
}
