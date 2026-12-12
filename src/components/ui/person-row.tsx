import { Avatar } from "@/components/brand/brand";

const TYPE_LABEL = { student: "Student", teacher: "Teacher", staff: "Staff" } as const;

export type PersonType = keyof typeof TYPE_LABEL;

/**
 * One person in a list: avatar, name, type and detail (major, speciality or role), and an action
 * slot on the right (Connect, Accept, Reject). Used by search and by connection requests.
 */
export function PersonRow({
  name,
  avatarUrl,
  type,
  detail,
  action,
}: {
  name: string;
  avatarUrl?: string | null;
  type: PersonType;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0 sm:px-6">
      <Avatar name={name} src={avatarUrl} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold text-ink">{name}</p>
        <p className="truncate text-sm text-ink-muted">{detail ? `${TYPE_LABEL[type]}, ${detail}` : TYPE_LABEL[type]}</p>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </li>
  );
}
