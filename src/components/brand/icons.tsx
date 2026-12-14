// One icon set, drawn for this app: 24px grid, 1.8 stroke, round joins.
type IconProps = { className?: string; filled?: boolean };

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function HeartIcon({ className = "", filled = false }: IconProps) {
  return (
    <svg {...base} className={className} fill={filled ? "currentColor" : "none"}>
      <path d="M12 20s-7.5-4.6-7.5-10.1A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" />
    </svg>
  );
}

export function CommentIcon({ className = "" }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M5 17.5 4 21l4-1.6c1.2.5 2.6.8 4 .8 4.7 0 8.5-3.4 8.5-7.6S16.7 5 12 5 3.5 8.4 3.5 12.6c0 1.8.5 3.5 1.5 4.9Z" />
    </svg>
  );
}

export function ShareIcon({ className = "" }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M17 4l4 4-4 4" />
      <path d="M21 8h-7.5A6.5 6.5 0 0 0 7 14.5V20" />
    </svg>
  );
}

export function SearchIcon({ className = "" }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.4-4.4" />
    </svg>
  );
}

export function CheckIcon({ className = "" }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export function InboxIcon({ className = "" }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 13l2.5-7h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-5z" />
      <path d="M4 13h4.5a3.5 3.5 0 0 0 7 0H20" />
    </svg>
  );
}

export function PlusIcon({ className = "" }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function ProfileIcon({ className = "" }: IconProps) {
  return (
    <svg {...base} className={className}>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c.8-3.4 3.6-5.5 7-5.5s6.2 2.1 7 5.5" />
    </svg>
  );
}

export function FeedIcon({ className = "" }: IconProps) {
  return (
    <svg {...base} className={className}>
      <path d="M4 11.5 12 5l8 6.5" />
      <path d="M6 10.5V19h12v-8.5" />
      <path d="M10 19v-5h4v5" />
    </svg>
  );
}
