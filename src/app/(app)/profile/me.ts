// The signed-in user's own account: read (GET /users/me) and edit (PATCH /users/me).
import { ROLE_FIELD } from "@/components/brand/roles";
import { api } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { getAccessToken } from "@/lib/auth";
import { ProfileError } from "./retry";

/** One cache entry for the account, shared by /profile and /profile/edit. */
export const ME_KEY = ["users", "me"] as const;

function authHeader(): Record<string, string> {
  const token = getAccessToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** GET /users/me with the session's access token. Throws on any answer but 200. */
export async function fetchMe() {
  const { data, response } = await api.GET("/users/me", { headers: authHeader() });
  if (!data) throw new ProfileError(response.status);
  return data;
}

export type Me = Awaited<ReturnType<typeof fetchMe>>;
export type ProfileUpdate = components["schemas"]["ProfileUpdate"];

/** The one field that depends on the user type, narrowed on `userType` (StudentMe, StaffMe, TeacherMe). */
export function typeField(me: Me): string {
  switch (me.userType) {
    case "student":
      return me.major;
    case "staff":
      return me.adminRole;
    case "teacher":
      return me.speciality;
  }
}

/**
 * The edit was refused. `field` and `detail` come from a 422 (FastAPI's format:
 * {"detail": [{"loc": ["body", "avatarUrl"], "msg": "..."}]}), when the API gave them.
 */
export class SaveError extends ProfileError {
  constructor(
    status: number,
    readonly detail?: string,
    readonly field?: string,
  ) {
    super(status);
    this.name = "SaveError";
  }
}

// The contract gives no body for the 422 of PATCH /users/me: read it as unknown.
function validationError(error: unknown): { detail?: string; field?: string } {
  const detail = (error as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return { detail };
  if (!Array.isArray(detail)) return {};
  const first: { loc?: unknown; msg?: unknown } = detail[0] ?? {};
  // ["body", "avatarUrl"]: the field is the last part; ["body"] alone is the whole body.
  const loc: unknown[] = Array.isArray(first.loc) ? first.loc : [];
  const last = loc.length > 1 ? loc[loc.length - 1] : undefined;
  return {
    // Pydantic prefixes the messages of custom checks with "Value error, ".
    detail: typeof first.msg === "string" ? first.msg.replace(/^Value error, /, "") : undefined,
    field: typeof last === "string" ? last : undefined,
  };
}

/** PATCH /users/me with only the changed fields. Returns the updated account. */
export async function updateMe(body: ProfileUpdate): Promise<Me> {
  const { data, error, response } = await api.PATCH("/users/me", { headers: authHeader(), body });
  if (!data) {
    const { detail, field } = response.status === 422 ? validationError(error) : {};
    throw new SaveError(response.status, detail, field);
  }
  return data;
}

// Same limits as the API (app/users/schemas.py ProfileUpdate): values are trimmed first.
export const LIMITS = { name: 100, bio: 500, avatarUrl: 2048 } as const;

/** The form's values, all as typed by the user. `own` is the field of the user's type. */
export type ProfileForm = { firstName: string; lastName: string; own: string; bio: string; avatarUrl: string };
export type FormErrors = Partial<Record<keyof ProfileForm, string>>;

export function initialForm(me: Me): ProfileForm {
  return {
    firstName: me.firstName,
    lastName: me.lastName,
    own: typeField(me),
    bio: me.bio ?? "",
    avatarUrl: me.avatarUrl ?? "",
  };
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname !== "";
  } catch {
    return false;
  }
}

/** The client-side checks, matching the API's: empty when the form can be sent. */
export function validate(form: ProfileForm, ownLabel: string): FormErrors {
  const errors: FormErrors = {};
  const required = [
    ["firstName", "First name"],
    ["lastName", "Last name"],
    ["own", ownLabel],
  ] as const;
  for (const [key, label] of required) {
    const value = form[key].trim();
    if (value === "") errors[key] = `${label} cannot be empty.`;
    else if (value.length > LIMITS.name) errors[key] = `${label} can be at most ${LIMITS.name} characters.`;
  }
  if (form.bio.trim().length > LIMITS.bio) errors.bio = `Bio can be at most ${LIMITS.bio} characters.`;
  const avatarUrl = form.avatarUrl.trim();
  if (avatarUrl.length > LIMITS.avatarUrl) {
    errors.avatarUrl = `Avatar URL can be at most ${LIMITS.avatarUrl} characters.`;
  } else if (avatarUrl !== "" && !isHttpUrl(avatarUrl)) {
    errors.avatarUrl = "Avatar URL must start with http:// or https://.";
  }
  return errors;
}

/**
 * Only what changed, trimmed. A bio or avatar URL that is emptied is sent as null (the API
 * removes it); the other fields cannot be empty (checked by `validate`).
 */
export function changes(me: Me, form: ProfileForm): ProfileUpdate {
  const body: ProfileUpdate = {};
  const firstName = form.firstName.trim();
  const lastName = form.lastName.trim();
  const own = form.own.trim();
  const bio = form.bio.trim();
  const avatarUrl = form.avatarUrl.trim();
  if (firstName !== me.firstName) body.firstName = firstName;
  if (lastName !== me.lastName) body.lastName = lastName;
  if (own !== typeField(me)) body[ROLE_FIELD[me.userType].name] = own;
  if (bio !== (me.bio ?? "")) body.bio = bio === "" ? null : bio;
  if (avatarUrl !== (me.avatarUrl ?? "")) body.avatarUrl = avatarUrl === "" ? null : avatarUrl;
  return body;
}
