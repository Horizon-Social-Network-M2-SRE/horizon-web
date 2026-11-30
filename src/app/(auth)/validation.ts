// Client-side checks shared by the login and register forms.
// The server stays the source of truth once the API contract exists.

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MIN_PASSWORD_LENGTH = 8;

export function validateCredentials(email: string, password: string): string | null {
  if (!EMAIL_PATTERN.test(email.trim())) {
    return "Enter a valid email address.";
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  return null;
}

export const fieldInput =
  "w-full min-h-12 rounded-xl border border-line bg-white px-3.5 text-base text-ink placeholder:text-ink-muted/60 transition-[border-color,box-shadow] duration-150 focus:border-navy focus:outline-none focus:ring-2 focus:ring-gold/60 aria-invalid:border-alert";

export const fieldLabel = "mb-1.5 block text-sm font-semibold text-ink";

export const goldButton =
  "press inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gold px-7 text-base font-bold text-navy-950 shadow-[0_10px_24px_-12px_rgba(250,182,0,0.8)] hover:bg-gold-200 disabled:cursor-not-allowed disabled:opacity-60";

export const formPanel =
  "rounded-2xl bg-white p-6 shadow-[0_24px_60px_-28px_rgba(10,49,116,0.35)] ring-1 ring-line sm:p-8";
