/** Requires a server-verified administrator role before shared persona changes. */
export async function requireCharacterAdministrator(
  userId: string,
  hasAdminRole: (userId: string) => Promise<boolean>,
): Promise<void> {
  if (!userId || !(await hasAdminRole(userId))) {
    throw new Error("Forbidden: author access only.");
  }
}
