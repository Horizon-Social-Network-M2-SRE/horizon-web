/** A white panel on the ground: 16px radius, a `line` ring, a long soft navy shadow (DESIGN.md). */
export function Panel({
  as: Tag = "div",
  className = "",
  children,
}: {
  as?: "div" | "section" | "ul";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Tag className={`rounded-2xl bg-white shadow-[0_24px_60px_-28px_rgba(10,49,116,0.35)] ring-1 ring-line ${className}`}>
      {children}
    </Tag>
  );
}
