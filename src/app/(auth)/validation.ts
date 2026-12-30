// Client-side checks shared by the login and register forms.
// The server stays the source of truth once the API contract exists.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MIN_PASSWORD_LENGTH = 8;
// The API's maximum (it bounds the hashing work of a request).
export const MAX_PASSWORD_LENGTH = 128;

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email.trim());
}

export type PasswordRule = { label: string; met: boolean };

/**
 * The register form's password rules, as the API checks them. The maximum is listed only once it
 * is passed: nobody needs to read it before.
 */
export function passwordRules(password: string): PasswordRule[] {
  const rules = [{ label: `At least ${MIN_PASSWORD_LENGTH} characters`, met: password.length >= MIN_PASSWORD_LENGTH }];
  if (password.length > MAX_PASSWORD_LENGTH) {
    rules.push({ label: `At most ${MAX_PASSWORD_LENGTH} characters`, met: false });
  }
  return rules;
}

export function validateCredentials(email: string, password: string): string | null {
  if (!isValidEmail(email)) {
    return "Enter a valid email address.";
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

/**
 * A 429 on sign-in or register. The API counts attempts per IP address, and a campus shares one: the
 * person reading this may have tried only once.
 */
export const TOO_MANY_ATTEMPTS = "Too many attempts from this network, which may include other people's.";

export const fieldInput =
  "w-full min-h-12 rounded-xl border border-line bg-white px-3.5 text-base text-ink placeholder:text-ink-muted/60 transition-[border-color,box-shadow] duration-150 focus:border-navy focus:outline-none focus:ring-2 focus:ring-gold/60 aria-invalid:border-alert";

export const fieldLabel = "mb-1.5 block text-sm font-semibold text-ink";

export const goldButton =
  "press inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold px-7 text-base font-bold text-navy-950 shadow-[0_10px_24px_-12px_rgba(250,182,0,0.8)] hover:bg-gold-200 disabled:cursor-not-allowed disabled:opacity-60";

export const formPanel =
  "rounded-2xl bg-white p-6 shadow-[0_24px_60px_-28px_rgba(10,49,116,0.35)] ring-1 ring-line sm:p-8";
