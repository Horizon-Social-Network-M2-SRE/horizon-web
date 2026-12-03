/** The page title of a signed-in page. `id` is what the page's section points `aria-labelledby` at. */
export function PageHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h1 id={id} className="font-display text-[1.75rem] leading-tight text-navy sm:text-[2rem]">
      {children}
    </h1>
  );
}
