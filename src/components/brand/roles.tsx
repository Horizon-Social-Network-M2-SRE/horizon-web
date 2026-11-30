"use client";

export type UserType = "student" | "teacher" | "staff";

export const USER_TYPES: UserType[] = ["student", "teacher", "staff"];

export const ROLE_LABEL: Record<UserType, string> = {
  student: "Student",
  teacher: "Teacher",
  staff: "Staff",
};

/** The one field that depends on the user type: its form name, its label, and an example. */
export const ROLE_FIELD: Record<UserType, { name: "major" | "speciality" | "adminRole"; label: string; example: string }> = {
  student: { name: "major", label: "Major", example: "Software Engineering" },
  teacher: { name: "speciality", label: "Speciality", example: "Machine Learning" },
  staff: { name: "adminRole", label: "Admin role", example: "Admissions office" },
};

/** "Join as" / "I am a": a native radio group (arrow keys move it) drawn as three pills. */
export function RoleSwitch({
  value,
  onChange,
  idPrefix,
  legend,
  tone = "light",
}: {
  value: UserType;
  onChange: (type: UserType) => void;
  idPrefix: string;
  legend: string;
  tone?: "light" | "sky";
}) {
  const pill =
    tone === "sky"
      ? "text-navy-100 ring-navy-300/40 hover:ring-navy-300 peer-checked:bg-gold peer-checked:text-navy-950 peer-checked:ring-gold"
      : "bg-white text-ink ring-line hover:ring-navy-300 peer-checked:bg-navy peer-checked:text-white peer-checked:ring-navy";
  return (
    <fieldset className="min-w-0">
      <legend className={`mb-2 text-sm font-semibold ${tone === "sky" ? "text-navy-100" : "text-ink"}`}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {USER_TYPES.map((type) => (
          <span key={type}>
            <input
              id={`${idPrefix}-${type}`}
              type="radio"
              name="userType"
              value={type}
              checked={value === type}
              onChange={() => onChange(type)}
              className="peer sr-only"
            />
            <label
              htmlFor={`${idPrefix}-${type}`}
              className={`press inline-flex min-h-11 cursor-pointer items-center rounded-full px-5 text-sm font-semibold ring-1 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-gold ${pill}`}
            >
              {ROLE_LABEL[type]}
            </label>
          </span>
        ))}
      </div>
    </fieldset>
  );
}
