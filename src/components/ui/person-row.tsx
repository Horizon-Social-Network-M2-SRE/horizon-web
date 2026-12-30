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
  actionBelow = false,
  flat = false,
}: {
  name: string;
  avatarUrl?: string | null;
  type: PersonType;
  detail?: string;
  action?: React.ReactNode;
  /** On a phone, put the action under the text instead of beside it (two buttons would crush the name). */
  actionBelow?: boolean;
  /** Inside a card that already has its own padding: no side padding, and a long name wraps (the card is narrow). */
  flat?: boolean;
}) {
  const padding = flat ? "" : " px-4 sm:px-6";
  const cut = flat ? "" : " sm:truncate";
  return (
    <li className={`flex items-center gap-3 border-b border-line py-3 last:border-b-0${padding}${actionBelow ? " flex-wrap sm:flex-nowrap" : ""}`}>
      <Avatar name={name} src={avatarUrl} className="size-11" />
      <div className="min-w-0 flex-1">
        <p className={`break-words font-bold text-ink${cut}`}>{name}</p>
        <p className={`break-words text-sm text-ink-muted${cut}`}>{detail ? `${TYPE_LABEL[type]}, ${detail}` : TYPE_LABEL[type]}</p>
      </div>
      {action ? <div className={actionBelow ? "w-full pl-14 sm:w-auto sm:shrink-0 sm:pl-0" : "shrink-0"}>{action}</div> : null}
    </li>
  );
}
