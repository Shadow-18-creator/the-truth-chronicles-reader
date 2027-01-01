export const MIN_PASSWORD_LENGTH = 6;

export type PasswordValidationResult =
  | { valid: true }
  | { valid: false; message: string };

/**
 * Friendly client-side password check: accepts medium-level passwords
 * (any combination of letters/numbers, 6+ characters — no mandatory symbols or uppercase).
 * Note: Supabase Auth server-side policies (Dashboard → Authentication) also apply.
 */
export function validatePassword(password: string): PasswordValidationResult {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }
  return { valid: true };
}
