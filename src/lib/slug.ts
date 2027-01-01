export const SANCTUARY_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Normalizes any title or user-entered slug into a URL-safe lowercase hyphenated slug. */
export function normalizeSanctuarySlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Returns true if `value` already conforms to the strict sanctuary slug format. */
export function isValidSanctuarySlug(value: string, minLength = 2, maxLength = 80): boolean {
  return (
    value.length >= minLength &&
    value.length <= maxLength &&
    SANCTUARY_SLUG_REGEX.test(value)
  );
}
